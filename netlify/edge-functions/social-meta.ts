declare const Deno: { env: { get: (name: string) => string | undefined } }

export type EdgeContext = {
  next: () => Promise<Response>
}

export type EdgeRuntime = {
  supabaseUrl: string
  anonKey: string
  fetcher: typeof fetch
}

export type Meta = {
  title: string
  description: string
  imageMediaId?: string
  keywords?: string
  noindex?: boolean
  type?: 'website' | 'article'
}

type PublicMediaDescriptor = {
  bucket: 'dconnect-public'
  path: string
  mimeType: string
}

const OG_MEDIA_PREFIX = '/og-media/'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const IMAGE_CONTENT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const DEFAULT_META: Meta = {
  title: 'D-Connect | Blok D Nirwana Residence',
  description: 'Pusat informasi, transparansi, agenda, aspirasi, dan dokumentasi warga Blok D.',
  keywords: 'D-Connect, Blok D, Nirwana Residence, warga Blok D, informasi warga, agenda warga, transparansi dana, aspirasi warga',
}

function runtimeFromEnvironment(): EdgeRuntime | null {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') || Deno.env.get('VITE_SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('VITE_SUPABASE_ANON_KEY')
  return supabaseUrl && anonKey ? { supabaseUrl, anonKey, fetcher: fetch } : null
}

function cleanText(value: unknown, limit = 180) {
  const normalized = String(value ?? '').replace(/\s+/g, ' ').trim()
  return normalized.length > limit ? `${normalized.slice(0, limit).trimEnd()}...` : normalized
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character)
}

function decodePathSegment(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return null
  }
}

export function normalizePublicMediaId(value: unknown) {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) return null
  return value.toLowerCase()
}

export function parseOgMediaPath(pathname: string) {
  if (!pathname.startsWith(OG_MEDIA_PREFIX)) return null
  const candidate = pathname.slice(OG_MEDIA_PREFIX.length)
  return candidate.includes('/') ? null : normalizePublicMediaId(candidate)
}

export function sanitizeStoragePath(value: unknown) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512 || value.includes('\\')) return null
  const segments = value.split('/')
  if (segments.some((segment) => !segment || segment === '.' || segment === '..' || !/^[A-Za-z0-9._-]+$/.test(segment))) return null
  return segments.join('/')
}

function encodedStoragePath(path: string) {
  return path.split('/').map((segment) => encodeURIComponent(segment)).join('/')
}

function agendaSchedule(startAt: unknown, endAt: unknown) {
  const start = new Date(String(startAt ?? ''))
  const end = new Date(String(endAt ?? ''))
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return ''
  const date = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta',
  }).format(start)
  const time = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta',
  })
  return `${date} \u00b7 ${time.format(start)}-${time.format(end)} WIB`
}

async function publicViewRow(
  runtime: EdgeRuntime | null,
  view: string,
  filters: Record<string, string>,
  select: string,
  order?: string,
) {
  if (!runtime) return null
  const query = new URLSearchParams({ select, limit: '1', ...filters })
  if (order) query.set('order', order)
  const response = await runtime.fetcher(`${runtime.supabaseUrl.replace(/\/$/, '')}/rest/v1/${view}?${query}`, {
    headers: {
      Accept: 'application/json',
      apikey: runtime.anonKey,
      Authorization: `Bearer ${runtime.anonKey}`,
    },
    redirect: 'error',
  })
  if (!response.ok) return null
  const rows = await response.json().catch(() => null)
  return Array.isArray(rows) && rows[0] && typeof rows[0] === 'object' ? rows[0] as Record<string, unknown> : null
}

async function galleryImageMediaId(runtime: EdgeRuntime | null, album: Record<string, unknown> | null) {
  if (!album) return undefined
  const coverMediaId = normalizePublicMediaId(album.cover_media_id)
  if (coverMediaId) return coverMediaId
  const albumId = normalizePublicMediaId(album.id)
  if (!albumId) return undefined
  const item = await publicViewRow(
    runtime,
    'public_gallery_album_items',
    { album_id: `eq.${albumId}` },
    'media_id',
    'sort_order.asc',
  )
  return normalizePublicMediaId(item?.media_id) ?? undefined
}

export async function resolveMeta(pathname: string, runtime: EdgeRuntime | null): Promise<Meta> {
  const announcement = pathname.match(/^\/pengumuman\/([^/]+)$/)
  if (announcement && announcement[1] !== 'arsip') {
    const slug = decodePathSegment(announcement[1])
    const row = slug
      ? await publicViewRow(runtime, 'public_announcements', { slug: `eq.${slug}` }, 'title,content,attachment_media_id')
      : null
    if (row) {
      return {
        title: `${cleanText(row.title, 80)} | Info Warga D-Connect`,
        description: cleanText(row.content),
        imageMediaId: normalizePublicMediaId(row.attachment_media_id) ?? undefined,
        keywords: 'pengumuman warga Blok D, info Nirwana Residence, berita warga',
        type: 'article',
      }
    }
  }

  const agenda = pathname.match(/^\/agenda\/([^/]+)$/)
  if (agenda && agenda[1] !== 'arsip') {
    const slug = decodePathSegment(agenda[1])
    const row = slug
      ? await publicViewRow(runtime, 'public_agendas', { slug: `eq.${slug}` }, 'id,title,description,location,start_at,end_at')
      : null
    if (row) {
      const agendaId = normalizePublicMediaId(row.id)
      const album = agendaId
        ? await publicViewRow(
            runtime,
            'public_gallery_albums',
            { agenda_id: `eq.${agendaId}` },
            'id,cover_media_id',
            'published_at.desc.nullslast',
          )
        : null
      const schedule = agendaSchedule(row.start_at, row.end_at)
      return {
        title: `${cleanText(row.title, 80)} | Agenda D-Connect`,
        description: cleanText(`${schedule} \u00b7 ${row.location ?? ''}. ${row.description ?? ''}`),
        imageMediaId: await galleryImageMediaId(runtime, album),
        keywords: 'agenda warga Blok D, kegiatan Nirwana Residence, jadwal warga',
        type: 'article',
      }
    }
  }

  const funds = pathname.match(/^\/transparansi-dana\/([^/]+)$/)
  if (funds) {
    const slug = decodePathSegment(funds[1])
    const row = slug
      ? await publicViewRow(runtime, 'public_fund_activities', { slug: `eq.${slug}` }, 'title,description')
      : null
    if (row) return { title: `${cleanText(row.title, 80)} | Transparansi Dana`, description: cleanText(row.description), keywords: 'transparansi dana Blok D, laporan kas warga, dana kegiatan, iuran warga', type: 'article' }
  }

  const gallery = pathname.match(/^\/galeri\/([^/]+)$/)
  if (gallery) {
    const slug = decodePathSegment(gallery[1])
    const row = slug
      ? await publicViewRow(runtime, 'public_gallery_albums', { slug: `eq.${slug}` }, 'id,title,description,cover_media_id')
      : null
    if (row) {
      return {
        title: `${cleanText(row.title, 80)} | Galeri D-Connect`,
        description: cleanText(row.description),
        imageMediaId: await galleryImageMediaId(runtime, row),
        keywords: 'galeri warga Blok D, foto kegiatan warga, dokumentasi Nirwana Residence',
        type: 'article',
      }
    }
  }

  const staticMeta: Array<[RegExp, Meta]> = [
    [/^\/$/, { title: 'D-Connect | Warga Blok D Nirwana Residence', description: 'Pusat informasi, transparansi dana, agenda, aspirasi, dan dokumentasi warga Blok D Nirwana Residence.', keywords: 'D-Connect, Blok D Nirwana Residence, informasi warga, agenda warga, transparansi dana, aspirasi warga' }],
    [/^\/data-warga/, { title: 'Data Warga | D-Connect', description: 'Lihat rekap pembayaran kas dan iuran sampah warga Blok D berdasarkan periode yang dipilih.', keywords: 'data warga Blok D, pembayaran kas warga, iuran sampah, Nirwana Residence' }],
    [/^\/transparansi-dana/, { title: 'Transparansi Dana | D-Connect', description: 'Pantau pemasukan, pengeluaran, dan saldo dana kegiatan Blok D secara transparan.', keywords: 'transparansi dana Blok D, laporan kas warga, dana kegiatan, iuran warga' }],
    [/^\/agenda/, { title: 'Agenda Warga | D-Connect', description: 'Lihat agenda mendatang, notulen publik, dan arsip kegiatan warga Blok D.', keywords: 'agenda warga Blok D, kegiatan Nirwana Residence, jadwal warga' }],
    [/^\/aspirasi/, { title: 'Aspirasi Warga | D-Connect', description: 'Sampaikan aspirasi lingkungan dan bantu pengurus memahami kebutuhan warga Blok D.', keywords: 'aspirasi warga Blok D, laporan lingkungan, saran warga, pengaduan warga' }],
    [/^\/pengumuman/, { title: 'Info Warga | D-Connect', description: 'Pengumuman dan informasi resmi terbaru dari pengurus Blok D.', keywords: 'pengumuman warga Blok D, info Nirwana Residence, berita warga' }],
    [/^\/galeri/, { title: 'Galeri Warga | D-Connect', description: 'Dokumentasi kegiatan dan kebersamaan warga Blok D.', keywords: 'galeri warga Blok D, foto kegiatan warga, dokumentasi Nirwana Residence' }],
    [/^\/tentang/, { title: 'Tentang Blok D | D-Connect', description: 'Visi, identitas, dan perjalanan komunitas Blok D Nirwana Residence.', keywords: 'tentang Blok D, Nirwana Residence, komunitas warga' }],
    [/^\/system-information/, { title: 'System Information | D-Connect', description: 'Informasi versi dan pembaruan platform D-Connect.', keywords: 'informasi sistem D-Connect, pembaruan platform warga' }],
    [/^\/kebijakan-privasi/, { title: 'Kebijakan Privasi | D-Connect', description: 'Penjelasan perlindungan dan pemisahan data warga pada D-Connect.', keywords: 'kebijakan privasi D-Connect, perlindungan data warga' }],
    [/^\/ketentuan-penggunaan/, { title: 'Ketentuan Penggunaan | D-Connect', description: 'Ketentuan penggunaan layanan komunitas D-Connect.', keywords: 'ketentuan penggunaan D-Connect, aturan layanan warga' }],
  ]
  if (pathname === '/login' || pathname === '/masuk') return { title: 'Masuk Pengurus | D-Connect', description: 'Halaman masuk aman untuk pengurus D-Connect.', keywords: 'login pengurus D-Connect', noindex: true }
  return staticMeta.find(([pattern]) => pattern.test(pathname))?.[1] ?? { title: 'Halaman Tidak Ditemukan | D-Connect', description: 'Halaman yang Anda cari tidak tersedia di D-Connect.', keywords: 'halaman tidak ditemukan, D-Connect, Blok D', noindex: true }
}

export function injectMeta(html: string, meta: Meta, requestUrl: URL) {
  const canonical = `${requestUrl.origin}${requestUrl.pathname}`
  const mediaId = normalizePublicMediaId(meta.imageMediaId)
  const image = mediaId ? `${requestUrl.origin}${OG_MEDIA_PREFIX}${mediaId}` : `${requestUrl.origin}/icons/pwa-512.png`
  const imageType = /\.(?:png|jpe?g)(?:[?#]|$)/i.test(image)
    ? image.toLowerCase().includes('.png') ? 'image/png' : 'image/jpeg'
    : 'image/webp'
  const robots = meta.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
  const structuredData = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${requestUrl.origin}/#organization`, name: 'D-Connect', url: requestUrl.origin, logo: `${requestUrl.origin}/brand/d-connect-icon.webp`, description: 'Platform komunitas digital resmi warga Blok D Nirwana Residence.', areaServed: { '@type': 'Place', name: 'Blok D Nirwana Residence' } },
      { '@type': 'WebSite', '@id': `${requestUrl.origin}/#website`, name: 'D-Connect', url: requestUrl.origin, inLanguage: 'id-ID', publisher: { '@id': `${requestUrl.origin}/#organization` } },
      { '@type': 'WebPage', '@id': `${canonical}#webpage`, name: meta.title, description: meta.description, url: canonical, isPartOf: { '@id': `${requestUrl.origin}/#website` }, inLanguage: 'id-ID', primaryImageOfPage: { '@type': 'ImageObject', url: image } },
    ],
  }).replace(/</g, '\\u003c')
  const tags = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="keywords" content="${escapeHtml(meta.keywords || DEFAULT_META.keywords || '')}" />`,
    '<meta name="author" content="D-Connect - Warga Blok D Nirwana Residence" />',
    `<meta name="robots" content="${robots}" />`,
    `<meta name="googlebot" content="${robots}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    '<meta property="og:site_name" content="D-Connect" />',
    '<meta property="og:locale" content="id_ID" />',
    `<meta property="og:type" content="${meta.type || 'website'}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:image:type" content="${imageType}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(meta.title)}" />`,
    `<script id="dconnect-structured-data" type="application/ld+json">${structuredData}</script>`,
  ].join('\n    ')
  return html
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\s+name=["']description["'][^>]*>/gi, '')
    .replace(/<meta\s+name=["'](?:keywords|author|robots|googlebot)["'][^>]*>/gi, '')
    .replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '')
    .replace(/<meta\s+(?:property|name)=["'](?:og:[^"']+|twitter:[^"']+)["'][^>]*>/gi, '')
    .replace(/<script\s+id=["']dconnect-structured-data["'][^>]*>[\s\S]*?<\/script>/gi, '')
    .replace('</head>', `    ${tags}\n  </head>`)
}

function errorResponse(status: number, message: string) {
  return new Response(message, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

function publicMediaDescriptor(row: Record<string, unknown> | null, requestedId: string): PublicMediaDescriptor | null {
  if (!row || normalizePublicMediaId(row.id) !== requestedId || row.storage_bucket !== 'dconnect-public') return null
  const mimeType = typeof row.mime_type === 'string' ? row.mime_type.toLowerCase().split(';')[0].trim() : ''
  if (!IMAGE_CONTENT_TYPES.has(mimeType)) return null
  const variants = row.variant_paths
  if (!variants || typeof variants !== 'object' || Array.isArray(variants)) return null
  const path = sanitizeStoragePath((variants as Record<string, unknown>).large)
  return path ? { bucket: 'dconnect-public', path, mimeType } : null
}

export async function proxyOgMedia(request: Request, runtime: EdgeRuntime | null) {
  const mediaId = parseOgMediaPath(new URL(request.url).pathname)
  if (!mediaId) return errorResponse(404, 'OG media tidak ditemukan.')
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const response = errorResponse(405, 'Metode tidak diizinkan.')
    response.headers.set('Allow', 'GET, HEAD')
    return response
  }
  if (!runtime) return errorResponse(503, 'OG media belum tersedia.')

  try {
    const row = await publicViewRow(
      runtime,
      'public_media',
      { id: `eq.${mediaId}` },
      'id,storage_bucket,variant_paths,mime_type',
    )
    const media = publicMediaDescriptor(row, mediaId)
    if (!media) return errorResponse(404, 'OG media tidak ditemukan.')

    // This is the same RLS-aware download route used by supabase-js for private buckets.
    const storageUrl = `${runtime.supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${media.bucket}/${encodedStoragePath(media.path)}`
    const upstream = await runtime.fetcher(storageUrl, {
      method: request.method,
      headers: {
        apikey: runtime.anonKey,
        Authorization: `Bearer ${runtime.anonKey}`,
      },
      redirect: 'error',
    })
    if (!upstream.ok) return errorResponse(upstream.status === 404 ? 404 : 502, 'OG media gagal dimuat.')

    const contentType = upstream.headers.get('content-type')?.toLowerCase().split(';')[0].trim() ?? ''
    if (!IMAGE_CONTENT_TYPES.has(contentType) || contentType !== media.mimeType) {
      return errorResponse(502, 'Format OG media tidak valid.')
    }
    const headers = new Headers({
      'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
      'Content-Type': contentType,
      'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=3600, stale-while-revalidate=86400',
      'X-Content-Type-Options': 'nosniff',
    })
    const etag = upstream.headers.get('etag')
    const lastModified = upstream.headers.get('last-modified')
    if (etag) headers.set('ETag', etag)
    if (lastModified) headers.set('Last-Modified', lastModified)
    return new Response(request.method === 'HEAD' ? null : upstream.body, { status: 200, headers })
  } catch {
    return errorResponse(502, 'OG media gagal dimuat.')
  }
}

export async function handleEdgeRequest(request: Request, context: EdgeContext, runtime: EdgeRuntime | null) {
  const url = new URL(request.url)
  if (url.pathname.startsWith(OG_MEDIA_PREFIX)) return proxyOgMedia(request, runtime)

  const response = await context.next()
  if (request.method !== 'GET' || url.pathname.startsWith('/dashboard') || url.pathname === '/login') return response
  if (!response.headers.get('content-type')?.includes('text/html')) return response

  try {
    const meta = await resolveMeta(url.pathname, runtime)
    const headers = new Headers(response.headers)
    headers.delete('content-length')
    return new Response(injectMeta(await response.text(), meta, url), {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  } catch {
    return response
  }
}

export default (request: Request, context: EdgeContext) => handleEdgeRequest(request, context, runtimeFromEnvironment())
