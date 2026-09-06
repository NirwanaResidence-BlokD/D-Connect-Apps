import { describe, expect, it, vi } from 'vitest'
import {
  handleEdgeRequest,
  injectMeta,
  normalizePublicMediaId,
  parseOgMediaPath,
  resolveMeta,
  sanitizeStoragePath,
  type EdgeRuntime,
} from '../edge-functions/social-meta'

const MEDIA_ID = '11111111-1111-4111-8111-111111111111'
const SECOND_MEDIA_ID = '22222222-2222-4222-8222-222222222222'
const ALBUM_ID = '33333333-3333-4333-8333-333333333333'
const AGENDA_ID = '44444444-4444-4444-8444-444444444444'

function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function edgeRuntime(handler: (url: URL, init?: RequestInit) => Promise<Response> | Response) {
  const fetcher = vi.fn((input: RequestInfo | URL, init?: RequestInit) => handler(new URL(String(input)), init))
  return {
    runtime: {
      supabaseUrl: 'https://project.supabase.co',
      anonKey: 'anon-public-key',
      fetcher: fetcher as unknown as typeof fetch,
    } satisfies EdgeRuntime,
    fetcher,
  }
}

describe('OG media input contracts', () => {
  it('accepts only one canonical UUID path segment', () => {
    expect(normalizePublicMediaId(MEDIA_ID.toUpperCase())).toBe(MEDIA_ID)
    expect(normalizePublicMediaId('not-a-uuid')).toBeNull()
    expect(parseOgMediaPath(`/og-media/${MEDIA_ID}`)).toBe(MEDIA_ID)
    expect(parseOgMediaPath(`/og-media/${MEDIA_ID}/large.webp`)).toBeNull()
    expect(parseOgMediaPath('/og-media/../../private')).toBeNull()
  })

  it('rejects traversal, encoded traversal, backslashes, and empty path segments', () => {
    expect(sanitizeStoragePath('owner/gallery/asset/large.webp')).toBe('owner/gallery/asset/large.webp')
    expect(sanitizeStoragePath('../private/large.webp')).toBeNull()
    expect(sanitizeStoragePath('%2e%2e/private/large.webp')).toBeNull()
    expect(sanitizeStoragePath('owner\\private\\large.webp')).toBeNull()
    expect(sanitizeStoragePath('/owner/gallery/large.webp')).toBeNull()
    expect(sanitizeStoragePath('owner//large.webp')).toBeNull()
  })
})

describe('same-origin OG media proxy', () => {
  it('resolves public_media and streams the private bucket object with stable safe headers', async () => {
    const { runtime, fetcher } = edgeRuntime((url, init) => {
      if (url.pathname === '/rest/v1/public_media') {
        expect(url.searchParams.get('id')).toBe(`eq.${MEDIA_ID}`)
        expect(init?.headers).toMatchObject({
          apikey: runtime.anonKey,
          Authorization: `Bearer ${runtime.anonKey}`,
        })
        return jsonResponse([{
          id: MEDIA_ID,
          storage_bucket: 'dconnect-public',
          variant_paths: { large: 'owner/gallery/asset/large.webp' },
          mime_type: 'image/webp',
        }])
      }
      expect(url.pathname).toBe('/storage/v1/object/dconnect-public/owner/gallery/asset/large.webp')
      expect(url.pathname).not.toContain('/object/public/')
      expect(url.pathname).not.toContain('/sign/')
      expect(init?.method).toBe('GET')
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: {
          'Content-Type': 'image/webp',
          ETag: '"media-etag"',
        },
      })
    })
    const next = vi.fn(async () => new Response('SPA'))

    const response = await handleEdgeRequest(
      new Request(`https://d-connect.test/og-media/${MEDIA_ID}`),
      { next },
      runtime,
    )

    expect(next).not.toHaveBeenCalled()
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/webp')
    expect(response.headers.get('cache-control')).toContain('s-maxage=3600')
    expect(response.headers.get('netlify-cdn-cache-control')).toContain('durable')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('etag')).toBe('"media-etag"')
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3])
  })

  it('does not fetch storage when public metadata has an unsafe path or bucket', async () => {
    const { runtime, fetcher } = edgeRuntime((url) => {
      expect(url.pathname).toBe('/rest/v1/public_media')
      return jsonResponse([{
        id: MEDIA_ID,
        storage_bucket: 'dconnect-private',
        variant_paths: { large: '../../private/large.webp' },
        mime_type: 'image/webp',
      }])
    })

    const response = await handleEdgeRequest(
      new Request(`https://d-connect.test/og-media/${MEDIA_ID}`),
      { next: vi.fn(async () => new Response('SPA')) },
      runtime,
    )

    expect(response.status).toBe(404)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('rejects an upstream body whose content type does not match public media metadata', async () => {
    const { runtime } = edgeRuntime((url) => {
      if (url.pathname === '/rest/v1/public_media') {
        return jsonResponse([{
          id: MEDIA_ID,
          storage_bucket: 'dconnect-public',
          variant_paths: { large: 'owner/gallery/asset/large.webp' },
          mime_type: 'image/webp',
        }])
      }
      return new Response('<html>not an image</html>', { headers: { 'Content-Type': 'text/html' } })
    })

    const response = await handleEdgeRequest(
      new Request(`https://d-connect.test/og-media/${MEDIA_ID}`),
      { next: vi.fn(async () => new Response('SPA')) },
      runtime,
    )

    expect(response.status).toBe(502)
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8')
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})

describe('content-aware social metadata', () => {
  it('uses a public announcement attachment as its OG media ID', async () => {
    const { runtime } = edgeRuntime((url) => {
      expect(url.pathname).toBe('/rest/v1/public_announcements')
      return jsonResponse([{
        title: 'Kerja Bakti',
        content: 'Mari membersihkan lingkungan.',
        attachment_media_id: MEDIA_ID,
      }])
    })

    const meta = await resolveMeta('/pengumuman/kerja-bakti', runtime)

    expect(meta.imageMediaId).toBe(MEDIA_ID)
    expect(meta.title).toContain('Kerja Bakti')
  })

  it('uses a gallery cover and falls back to its first public item when needed', async () => {
    const withCover = edgeRuntime((url) => {
      expect(url.pathname).toBe('/rest/v1/public_gallery_albums')
      return jsonResponse([{
        id: ALBUM_ID,
        title: 'Album Warga',
        description: 'Dokumentasi warga.',
        cover_media_id: MEDIA_ID,
      }])
    })
    await expect(resolveMeta('/galeri/album-warga', withCover.runtime)).resolves.toMatchObject({ imageMediaId: MEDIA_ID })

    const withoutCover = edgeRuntime((url) => {
      if (url.pathname === '/rest/v1/public_gallery_albums') {
        return jsonResponse([{
          id: ALBUM_ID,
          title: 'Album Warga',
          description: 'Dokumentasi warga.',
          cover_media_id: null,
        }])
      }
      expect(url.pathname).toBe('/rest/v1/public_gallery_album_items')
      expect(url.searchParams.get('album_id')).toBe(`eq.${ALBUM_ID}`)
      expect(url.searchParams.get('order')).toBe('sort_order.asc')
      return jsonResponse([{ media_id: SECOND_MEDIA_ID }])
    })
    await expect(resolveMeta('/galeri/album-warga', withoutCover.runtime)).resolves.toMatchObject({ imageMediaId: SECOND_MEDIA_ID })
  })

  it('uses the latest related public album for agenda OG media and emits a correct middle dot', async () => {
    const { runtime } = edgeRuntime((url) => {
      if (url.pathname === '/rest/v1/public_agendas') {
        return jsonResponse([{
          id: AGENDA_ID,
          title: 'Rapat Warga',
          description: 'Pembahasan program lingkungan.',
          location: 'Pos Warga',
          start_at: '2026-08-16T00:00:00.000Z',
          end_at: '2026-08-16T02:00:00.000Z',
        }])
      }
      expect(url.pathname).toBe('/rest/v1/public_gallery_albums')
      expect(url.searchParams.get('agenda_id')).toBe(`eq.${AGENDA_ID}`)
      expect(url.searchParams.get('order')).toBe('published_at.desc.nullslast')
      return jsonResponse([{ id: ALBUM_ID, cover_media_id: MEDIA_ID }])
    })

    const meta = await resolveMeta('/agenda/rapat-warga', runtime)

    expect(meta.imageMediaId).toBe(MEDIA_ID)
    expect(meta.description).toContain('·')
    expect(meta.description).not.toContain('Â')
  })

  it('injects one escaped metadata set with a stable same-origin image URL and icon fallback', () => {
    const html = '<html><head><title>Old</title><meta name="description" content="Old"><meta property="og:image" content="old.png"></head><body></body></html>'
    const url = new URL('https://d-connect.test/galeri/album-warga?tracking=ignored')
    const injected = injectMeta(html, {
      title: 'Album <Warga>',
      description: 'Dokumentasi "bersama".',
      imageMediaId: MEDIA_ID,
    }, url)

    expect(injected).toContain('<title>Album &lt;Warga&gt;</title>')
    expect(injected).toContain(`property="og:image" content="https://d-connect.test/og-media/${MEDIA_ID}"`)
    expect(injected).toContain(`name="twitter:image" content="https://d-connect.test/og-media/${MEDIA_ID}"`)
    expect(injected).toContain('rel="canonical" href="https://d-connect.test/galeri/album-warga"')
    expect(injected.match(/property="og:image"/g)).toHaveLength(1)

    const fallback = injectMeta('<html><head></head></html>', { title: 'D-Connect', description: 'Blok D' }, url)
    expect(fallback).toContain('property="og:image" content="https://d-connect.test/icons/pwa-512.png"')
  })
})
