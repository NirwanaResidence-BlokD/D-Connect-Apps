import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import { mediaService, createMediaService } from '../media/mediaService'
import type { MediaAsset, MediaService, MediaVariantPaths, MediaVariantUrls } from '../media/types'
import type {
  GalleryAlbum,
  GalleryAlbumInput,
  GalleryAgendaOption,
  GalleryItem,
  GalleryService,
  PublicGalleryAlbum,
  PublicGalleryItem,
  PublicGalleryService,
} from './types'

type AlbumRow = {
  id: string
  agenda_id: string | null
  title: string
  slug: string
  description: string
  cover_media_id: string | null
  visibility?: 'draft' | 'public'
  max_photos: number | null
  published_at: string | null
  created_at: string
  updated_at: string
  photo_count?: number
}
type ItemRow = { id: string; album_id: string; media_id: string; caption: string | null; alt_text?: string | null; sort_order: number; created_at: string }
type MediaRow = {
  id: string
  storage_bucket: string
  storage_path: string
  variant_paths: unknown
  mime_type: string
  width: number | null
  height: number | null
  file_size: number
  source_file_size?: number | null
  original_filename?: string | null
  caption: string | null
  alt_text: string | null
  source_module: string
  is_public?: boolean
  uploaded_by?: string | null
  uploaded_at: string
  updated_at: string
  reference_count?: number
}
type AgendaOptionRow = { id: string; title: string; start_at: string }

function requireClient(client: SupabaseClient | null, publicFacing = false) {
  if (!client) {
    throw new Error(publicFacing ? 'Galeri belum dapat dimuat. Silakan coba kembali beberapa saat lagi.' : 'Supabase belum dikonfigurasi untuk Galeri.')
  }
  return client
}

function paths(value: unknown): MediaVariantPaths {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Variant media Galeri tidak valid.')
  const row = value as Record<string, unknown>
  if (typeof row.thumbnail !== 'string' || typeof row.medium !== 'string' || typeof row.large !== 'string') {
    throw new Error('Variant media Galeri belum lengkap.')
  }
  return { thumbnail: row.thumbnail, medium: row.medium, large: row.large }
}

async function mediaAsset(row: MediaRow, service = mediaService, resolvedUrls?: MediaVariantUrls): Promise<MediaAsset> {
  const variantPaths = paths(row.variant_paths)
  return {
    id: row.id,
    storageBucket: row.storage_bucket,
    storagePath: row.storage_path,
    variantPaths,
    urls: resolvedUrls ?? await service.resolveUrls(row.storage_bucket, variantPaths),
    mimeType: row.mime_type,
    width: Number(row.width ?? 0),
    height: Number(row.height ?? 0),
    fileSize: Number(row.file_size),
    sourceFileSize: row.source_file_size === null || row.source_file_size === undefined ? null : Number(row.source_file_size),
    originalFilename: row.original_filename ?? null,
    caption: row.caption,
    altText: row.alt_text,
    sourceModule: row.source_module,
    isPublic: Boolean(row.is_public),
    uploadedBy: row.uploaded_by ?? null,
    uploadedAt: row.uploaded_at,
    updatedAt: row.updated_at,
    referenceCount: Number(row.reference_count ?? 0),
  }
}

function emptyUrls(): MediaVariantUrls {
  return { thumbnail: '', medium: '', large: '' }
}

async function hydrateMedia(rows: MediaRow[], service: MediaService, tolerateUrlFailure = false) {
  const urlMap = new Map<string, MediaVariantUrls>()
  for (const bucket of [...new Set(rows.map((row) => row.storage_bucket))]) {
    const bucketRows = rows.filter((row) => row.storage_bucket === bucket)
    const urls = await service.resolveManyUrls(bucket, bucketRows.map((row) => paths(row.variant_paths))).catch((error: unknown) => {
      if (!tolerateUrlFailure) throw error
      return bucketRows.map(() => emptyUrls())
    })
    bucketRows.forEach((row, index) => urlMap.set(row.id, urls[index]))
  }
  return Promise.all(rows.map((row) => mediaAsset(row, service, urlMap.get(row.id))))
}

function mapAlbum(row: AlbumRow, items: GalleryItem[]): GalleryAlbum {
  return {
    id: row.id,
    agendaId: row.agenda_id,
    title: row.title,
    slug: row.slug,
    description: row.description,
    coverMediaId: row.cover_media_id,
    visibility: row.visibility ?? 'draft',
    maxPhotos: row.max_photos,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: items.filter((item) => item.albumId === row.id).sort((a, b) => a.sortOrder - b.sortOrder),
  }
}

export function createGalleryService(
  client: SupabaseClient | null = supabase as unknown as SupabaseClient | null,
  attachedMediaService = createMediaService(client as unknown as Parameters<typeof createMediaService>[0]),
): GalleryService {
  return {
    async loadSnapshot() {
      const database = requireClient(client)
      const [albumResult, itemResult, mediaResult, agendaResult] = await Promise.all([
        database.from('gallery_albums').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
        database.from('gallery_album_items').select('*').is('deleted_at', null).order('sort_order', { ascending: true }),
        database.from('media').select('*').is('deleted_at', null),
        database.rpc('list_gallery_agenda_options'),
      ])
      if (albumResult.error) throw new Error(friendlyDatabaseError(albumResult.error.message, 'Album Galeri gagal dimuat.'))
      if (itemResult.error) throw new Error(friendlyDatabaseError(itemResult.error.message, 'Foto album gagal dimuat.'))
      if (mediaResult.error) throw new Error(friendlyDatabaseError(mediaResult.error.message, 'Media Galeri gagal dimuat.'))
      if (agendaResult.error) throw new Error(friendlyDatabaseError(agendaResult.error.message, 'Pilihan Agenda gagal dimuat.'))

      const mappedMedia = await hydrateMedia((mediaResult.data ?? []) as unknown as MediaRow[], attachedMediaService)
      const mediaMap = new Map(mappedMedia.map((asset) => [asset.id, asset]))
      const items: GalleryItem[] = ((itemResult.data ?? []) as unknown as ItemRow[]).flatMap((row) => {
        const media = mediaMap.get(row.media_id)
        return media ? [{ id: row.id, albumId: row.album_id, mediaId: row.media_id, caption: row.caption ?? '', sortOrder: Number(row.sort_order), media }] : []
      })
      return {
        albums: ((albumResult.data ?? []) as unknown as AlbumRow[]).map((row) => mapAlbum(row, items)),
        agendas: ((agendaResult.data ?? []) as AgendaOptionRow[]).map((row): GalleryAgendaOption => ({ id: row.id, title: row.title, startAt: row.start_at })),
      }
    },

    async saveAlbum(albumId, input: GalleryAlbumInput) {
      const database = requireClient(client)
      const { error } = await database.rpc('save_gallery_album', {
        p_album_id: albumId,
        p_agenda_id: input.agendaId,
        p_title: input.title.trim(),
        p_slug: input.slug.trim(),
        p_description: input.description.trim(),
        p_visibility: input.visibility,
        p_max_photos: input.maxPhotos,
        p_cover_media_id: input.coverMediaId,
        p_items: input.items.map((item) => ({ media_id: item.mediaId, caption: item.caption.trim() || null })),
      })
      if (error) throw new Error(friendlyDatabaseError(error.message, 'Album Galeri gagal disimpan.'))
    },

    async softDeleteAlbum(albumId) {
      const { error } = await requireClient(client).rpc('soft_delete_gallery_album', { p_album_id: albumId })
      if (error) throw new Error(friendlyDatabaseError(error.message, 'Album gagal dipindahkan ke Trash.'))
    },

    async setVisibilityBulk(albumIds, visibility) {
      if (albumIds.length === 0) throw new Error('Pilih setidaknya satu album.')
      const { error } = await requireClient(client).rpc('set_gallery_albums_visibility_bulk', {
        p_album_ids: albumIds,
        p_visibility: visibility,
      })
      if (error) throw new Error(friendlyDatabaseError(error.message, 'Status album gagal diperbarui.'))
    },

    uploadPhotos(files, onProgress) {
      return attachedMediaService.uploadFiles(files, { sourceModule: 'gallery', bucket: 'dconnect-public' }, onProgress)
    },

    discardUploadedAsset(mediaId) {
      return attachedMediaService.softDelete(mediaId)
    },
  }
}

async function loadPublicMedia(client: SupabaseClient, mediaIds: string[], attachedMediaService: MediaService) {
  const ids = [...new Set(mediaIds)]
  if (ids.length === 0) return new Map<string, MediaAsset>()

  const mediaResult = await client.from('public_media').select('*').in('id', ids)
  if (mediaResult.error) {
    throw new Error(friendlyDatabaseError(mediaResult.error.message, 'Media publik gagal dimuat.', { audience: 'public' }))
  }
  const mappedMedia = await hydrateMedia(
    (mediaResult.data ?? []) as unknown as MediaRow[],
    attachedMediaService,
    true,
  ).catch((error: unknown) => {
    throw new Error(friendlyDatabaseError(
      error instanceof Error ? error.message : null,
      'Media publik gagal dimuat.',
      { audience: 'public' },
    ))
  })
  return new Map(mappedMedia.map((asset) => [asset.id, asset]))
}

function mapPublicAlbum(row: AlbumRow, itemRows: ItemRow[], mediaMap: Map<string, MediaAsset>): PublicGalleryAlbum {
  const items = itemRows.flatMap((item): PublicGalleryItem[] => {
    const media = mediaMap.get(item.media_id)
    return media
      ? [{ id: item.id, mediaId: item.media_id, caption: item.caption ?? media.caption ?? '', sortOrder: Number(item.sort_order), media }]
      : []
  }).sort((a, b) => a.sortOrder - b.sortOrder)
  return {
    id: row.id,
    agendaId: row.agenda_id,
    title: row.title,
    slug: row.slug,
    description: row.description,
    coverMediaId: row.cover_media_id,
    photoCount: Number(row.photo_count ?? items.length),
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    cover: (row.cover_media_id ? mediaMap.get(row.cover_media_id) : null) ?? items[0]?.media ?? null,
    items,
  }
}

async function loadPublicAlbumWithItems(
  client: SupabaseClient,
  row: AlbumRow,
  attachedMediaService: MediaService,
  itemLimit?: number,
) {
  let itemQuery = client
    .from('public_gallery_album_items')
    .select('*')
    .eq('album_id', row.id)
    .order('sort_order', { ascending: true })
  if (itemLimit !== undefined) itemQuery = itemQuery.limit(itemLimit)

  const itemResult = await itemQuery
  if (itemResult.error) {
    throw new Error(friendlyDatabaseError(itemResult.error.message, 'Foto Galeri publik gagal dimuat.', { audience: 'public' }))
  }
  const itemRows = (itemResult.data ?? []) as unknown as ItemRow[]
  const mediaMap = await loadPublicMedia(client, [
    ...(row.cover_media_id ? [row.cover_media_id] : []),
    ...itemRows.map((item) => item.media_id),
  ], attachedMediaService)
  return mapPublicAlbum(row, itemRows, mediaMap)
}

async function loadPublicAlbumSummaries(client: SupabaseClient, attachedMediaService: MediaService) {
  const albumResult = await client
    .from('public_gallery_albums')
    .select('*')
    .order('published_at', { ascending: false, nullsFirst: false })
  if (albumResult.error) {
    throw new Error(friendlyDatabaseError(albumResult.error.message, 'Galeri publik gagal dimuat.', { audience: 'public' }))
  }
  const rows = (albumResult.data ?? []) as unknown as AlbumRow[]

  // Albums without an explicit cover only fetch their first item, never the full album.
  const fallbackCovers = await Promise.all(rows.filter((row) => !row.cover_media_id).map(async (row) => {
    const result = await client
      .from('public_gallery_album_items')
      .select('media_id')
      .eq('album_id', row.id)
      .order('sort_order', { ascending: true })
      .limit(1)
      .maybeSingle()
    if (result.error) {
      throw new Error(friendlyDatabaseError(result.error.message, 'Sampul Galeri publik gagal dimuat.', { audience: 'public' }))
    }
    return [row.id, (result.data as { media_id?: string } | null)?.media_id ?? null] as const
  }))
  const fallbackCoverMap = new Map(fallbackCovers)
  const mediaMap = await loadPublicMedia(client, rows.flatMap((row) => {
    const mediaId = row.cover_media_id ?? fallbackCoverMap.get(row.id)
    return mediaId ? [mediaId] : []
  }), attachedMediaService)

  return rows.map((row) => {
    const fallbackMediaId = fallbackCoverMap.get(row.id)
    const cover = mediaMap.get(row.cover_media_id ?? fallbackMediaId ?? '') ?? null
    return { ...mapPublicAlbum(row, [], mediaMap), cover }
  })
}

export function createPublicGalleryService(
  client: SupabaseClient | null = supabase as unknown as SupabaseClient | null,
  attachedMediaService = createMediaService(client as unknown as Parameters<typeof createMediaService>[0]),
): PublicGalleryService {
  return {
    async list() {
      return loadPublicAlbumSummaries(requireClient(client, true), attachedMediaService)
    },
    async getLatest() {
      const database = requireClient(client, true)
      const result = await database
        .from('public_gallery_albums')
        .select('*')
        .order('published_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle()
      if (result.error) {
        throw new Error(friendlyDatabaseError(result.error.message, 'Galeri terbaru gagal dimuat.', { audience: 'public' }))
      }
      const row = result.data as unknown as AlbumRow | null
      return row ? loadPublicAlbumWithItems(database, row, attachedMediaService, 4) : null
    },
    async getBySlug(slug) {
      const database = requireClient(client, true)
      const result = await database
        .from('public_gallery_albums')
        .select('*')
        .eq('slug', slug)
        .maybeSingle()
      if (result.error) {
        throw new Error(friendlyDatabaseError(result.error.message, 'Detail Galeri publik gagal dimuat.', { audience: 'public' }))
      }
      const row = result.data as unknown as AlbumRow | null
      return row ? loadPublicAlbumWithItems(database, row, attachedMediaService) : null
    },
  }
}

export const galleryService = createGalleryService()
export const publicGalleryService = createPublicGalleryService()
