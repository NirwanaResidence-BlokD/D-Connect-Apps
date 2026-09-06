import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { MediaService, MediaVariantPaths } from '../media/types'
import { createPublicGalleryService } from './galleryService'

function query(data: unknown) {
  const result = { data, error: null }
  type QueryMock = Promise<typeof result> & {
    select: ReturnType<typeof vi.fn>
    eq: ReturnType<typeof vi.fn>
    in: ReturnType<typeof vi.fn>
    order: ReturnType<typeof vi.fn>
    limit: ReturnType<typeof vi.fn>
    maybeSingle: ReturnType<typeof vi.fn>
  }
  const builder = Promise.resolve(result) as QueryMock
  builder.select = vi.fn(() => builder)
  builder.eq = vi.fn(() => builder)
  builder.in = vi.fn(() => builder)
  builder.order = vi.fn(() => builder)
  builder.limit = vi.fn(() => builder)
  builder.maybeSingle = vi.fn(async () => result)
  return builder
}

function albumRow(id: string, coverMediaId: string | null = `${id}-cover`) {
  return {
    id,
    agenda_id: null,
    title: `Album ${id}`,
    slug: `album-${id}`,
    description: `Dokumentasi ${id}`,
    cover_media_id: coverMediaId,
    max_photos: null,
    published_at: '2026-08-15T03:00:00.000Z',
    created_at: '2026-08-15T02:00:00.000Z',
    updated_at: '2026-08-15T03:00:00.000Z',
    photo_count: 12,
  }
}

function itemRow(albumId: string, index: number) {
  return {
    id: `${albumId}-item-${index}`,
    album_id: albumId,
    media_id: `${albumId}-media-${index}`,
    caption: `Foto ${index}`,
    sort_order: index,
    created_at: '2026-08-15T03:00:00.000Z',
  }
}

function mediaRow(id: string) {
  return {
    id,
    storage_bucket: 'dconnect-public',
    storage_path: `${id}/large.webp`,
    variant_paths: {
      thumbnail: `${id}/thumbnail.webp`,
      medium: `${id}/medium.webp`,
      large: `${id}/large.webp`,
    },
    mime_type: 'image/webp',
    width: 1600,
    height: 1000,
    file_size: 120_000,
    caption: null,
    alt_text: `Media ${id}`,
    source_module: 'gallery',
    uploaded_at: '2026-08-15T03:00:00.000Z',
    updated_at: '2026-08-15T03:00:00.000Z',
  }
}

function mediaService() {
  return {
    resolveManyUrls: vi.fn(async (_bucket: string, sets: MediaVariantPaths[]) => sets.map((paths) => ({
      thumbnail: `https://media.test/${paths.thumbnail}`,
      medium: `https://media.test/${paths.medium}`,
      large: `https://media.test/${paths.large}`,
    }))),
  } as unknown as MediaService
}

describe('public gallery service query scope', () => {
  it('loads only the newest album and four homepage items', async () => {
    const row = albumRow('latest')
    const items = [0, 1, 2, 3].map((index) => itemRow(row.id, index))
    const albumQuery = query(row)
    const itemQuery = query(items)
    const mediaQuery = query([
      mediaRow(row.cover_media_id!),
      ...items.map((item) => mediaRow(item.media_id)),
    ])
    const from = vi.fn((table: string) => ({
      public_gallery_albums: albumQuery,
      public_gallery_album_items: itemQuery,
      public_media: mediaQuery,
    })[table])
    const service = createPublicGalleryService({ from } as unknown as SupabaseClient, mediaService())

    const album = await service.getLatest()

    expect(albumQuery.limit).toHaveBeenCalledWith(1)
    expect(itemQuery.eq).toHaveBeenCalledWith('album_id', row.id)
    expect(itemQuery.limit).toHaveBeenCalledWith(4)
    expect(mediaQuery.in).toHaveBeenCalledWith('id', [row.cover_media_id, ...items.map((item) => item.media_id)])
    expect(album?.items).toHaveLength(4)
    expect(album?.photoCount).toBe(12)
  })

  it('queries a detail album by slug and hydrates only that album items', async () => {
    const row = albumRow('detail')
    const items = [0, 1].map((index) => itemRow(row.id, index))
    const albumQuery = query(row)
    const itemQuery = query(items)
    const mediaQuery = query([mediaRow(row.cover_media_id!), ...items.map((item) => mediaRow(item.media_id))])
    const from = vi.fn((table: string) => ({
      public_gallery_albums: albumQuery,
      public_gallery_album_items: itemQuery,
      public_media: mediaQuery,
    })[table])
    const service = createPublicGalleryService({ from } as unknown as SupabaseClient, mediaService())

    const album = await service.getBySlug(row.slug)

    expect(albumQuery.eq).toHaveBeenCalledWith('slug', row.slug)
    expect(itemQuery.eq).toHaveBeenCalledWith('album_id', row.id)
    expect(itemQuery.limit).not.toHaveBeenCalled()
    expect(album?.items.map((item) => item.id)).toEqual(items.map((item) => item.id))
  })

  it('lists album summaries without loading every gallery item', async () => {
    const rows = [albumRow('one'), albumRow('two')]
    const albumQuery = query(rows)
    const mediaQuery = query(rows.map((row) => mediaRow(row.cover_media_id!)))
    const from = vi.fn((table: string) => ({ public_gallery_albums: albumQuery, public_media: mediaQuery })[table])
    const service = createPublicGalleryService({ from } as unknown as SupabaseClient, mediaService())

    const albums = await service.list()

    expect(from.mock.calls.map(([table]) => table)).toEqual(['public_gallery_albums', 'public_media'])
    expect(albums.every((album) => album.items.length === 0)).toBe(true)
    expect(albums.every((album) => album.cover !== null)).toBe(true)
  })

  it('fetches one fallback item when an album has no explicit cover', async () => {
    const row = albumRow('fallback', null)
    const fallback = itemRow(row.id, 0)
    const albumQuery = query([row])
    const fallbackQuery = query({ media_id: fallback.media_id })
    const mediaQuery = query([mediaRow(fallback.media_id)])
    const from = vi.fn((table: string) => ({
      public_gallery_albums: albumQuery,
      public_gallery_album_items: fallbackQuery,
      public_media: mediaQuery,
    })[table])
    const service = createPublicGalleryService({ from } as unknown as SupabaseClient, mediaService())

    const [album] = await service.list()

    expect(fallbackQuery.eq).toHaveBeenCalledWith('album_id', row.id)
    expect(fallbackQuery.limit).toHaveBeenCalledWith(1)
    expect(album.cover?.id).toBe(fallback.media_id)
    expect(album.items).toEqual([])
  })
})
