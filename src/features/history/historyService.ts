import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import { createMediaService, mediaService } from '../media/mediaService'
import type { MediaAsset, MediaService, MediaVariantPaths, MediaVariantUrls } from '../media/types'
import type { HistoryItemInput, HistoryService, HistoryTimelineItem, PublicCommunityStory, PublicHistoryService } from './types'

type HistoryRow = {
  id: string
  month: number
  year: number
  title: string
  description: string
  media_id: string | null
  sort_order: number
  is_public?: boolean
  created_at: string
  updated_at: string
}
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
}
type ProfileRow = { vision: string; missions: unknown; updated_at: string }

function requireClient(client: SupabaseClient | null, publicFacing = false) {
  if (!client) {
    throw new Error(publicFacing ? 'Sejarah Blok D belum dapat dimuat. Silakan coba kembali beberapa saat lagi.' : 'Supabase belum dikonfigurasi untuk Sejarah.')
  }
  return client
}

function variantPaths(value: unknown): MediaVariantPaths {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Variant media Sejarah tidak valid.')
  const row = value as Record<string, unknown>
  if (typeof row.thumbnail !== 'string' || typeof row.medium !== 'string' || typeof row.large !== 'string') throw new Error('Variant media Sejarah belum lengkap.')
  return { thumbnail: row.thumbnail, medium: row.medium, large: row.large }
}

async function mapMedia(row: MediaRow, service = mediaService, resolvedUrls?: MediaVariantUrls): Promise<MediaAsset> {
  const paths = variantPaths(row.variant_paths)
  return {
    id: row.id,
    storageBucket: row.storage_bucket,
    storagePath: row.storage_path,
    variantPaths: paths,
    urls: resolvedUrls ?? await service.resolveUrls(row.storage_bucket, paths),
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
    referenceCount: 0,
  }
}

function emptyUrls(): MediaVariantUrls {
  return { thumbnail: '', medium: '', large: '' }
}

async function hydrateMedia(rows: MediaRow[], service: MediaService, tolerateUrlFailure = false) {
  const urlMap = new Map<string, MediaVariantUrls>()
  for (const bucket of [...new Set(rows.map((row) => row.storage_bucket))]) {
    const bucketRows = rows.filter((row) => row.storage_bucket === bucket)
    const urls = await service.resolveManyUrls(bucket, bucketRows.map((row) => variantPaths(row.variant_paths))).catch((error: unknown) => {
      if (!tolerateUrlFailure) throw error
      return bucketRows.map(() => emptyUrls())
    })
    bucketRows.forEach((row, index) => urlMap.set(row.id, urls[index]))
  }
  return Promise.all(rows.map((row) => mapMedia(row, service, urlMap.get(row.id))))
}

function mapHistory(row: HistoryRow, mediaMap: Map<string, MediaAsset>): HistoryTimelineItem {
  return {
    id: row.id,
    month: Number(row.month),
    year: Number(row.year),
    title: row.title,
    description: row.description,
    mediaId: row.media_id,
    sortOrder: Number(row.sort_order),
    isPublic: row.is_public ?? true,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    media: row.media_id ? mediaMap.get(row.media_id) ?? null : null,
  }
}

async function loadRows(client: SupabaseClient, publicOnly: boolean, service = mediaService) {
  const historyResult = await client.from(publicOnly ? 'public_history_timeline' : 'history_timeline').select('*').order('sort_order', { ascending: true })
  if (historyResult.error) throw new Error(friendlyDatabaseError(
    historyResult.error.message,
    'Timeline Sejarah gagal dimuat.',
    publicOnly ? { audience: 'public' } : undefined,
  ))
  const historyRows = (historyResult.data ?? []) as unknown as HistoryRow[]
  const mediaIds = [...new Set(historyRows.flatMap((row) => row.media_id ? [row.media_id] : []))]
  const mediaResult = mediaIds.length > 0
    ? await client.from(publicOnly ? 'public_media' : 'media').select('*').in('id', mediaIds)
    : { data: [], error: null }
  if (mediaResult.error) throw new Error(friendlyDatabaseError(
    mediaResult.error.message,
    'Media Sejarah gagal dimuat.',
    publicOnly ? { audience: 'public' } : undefined,
  ))
  const media = await hydrateMedia((mediaResult.data ?? []) as unknown as MediaRow[], service, publicOnly).catch((error: unknown) => {
    if (!publicOnly) throw error
    throw new Error(friendlyDatabaseError(
      error instanceof Error ? error.message : null,
      'Media Sejarah gagal dimuat.',
      { audience: 'public' },
    ))
  })
  const mediaMap = new Map(media.map((asset) => [asset.id, asset]))
  return historyRows.map((row) => mapHistory(row, mediaMap))
}

export function createHistoryService(
  client: SupabaseClient | null = supabase as unknown as SupabaseClient | null,
  attachedMediaService = createMediaService(client as unknown as Parameters<typeof createMediaService>[0]),
): HistoryService {
  return {
    async load() {
      const database = requireClient(client)
      const [historyResult, mediaResult] = await Promise.all([
        database.from('history_timeline').select('*').is('deleted_at', null).order('sort_order', { ascending: true }),
        database.from('media').select('*').is('deleted_at', null),
      ])
      if (historyResult.error) throw new Error(friendlyDatabaseError(historyResult.error.message, 'Timeline Sejarah gagal dimuat.'))
      if (mediaResult.error) throw new Error(friendlyDatabaseError(mediaResult.error.message, 'Media Sejarah gagal dimuat.'))
      const media = await hydrateMedia((mediaResult.data ?? []) as unknown as MediaRow[], attachedMediaService)
      const mediaMap = new Map(media.map((asset) => [asset.id, asset]))
      return ((historyResult.data ?? []) as unknown as HistoryRow[]).map((row) => mapHistory(row, mediaMap))
    },

    async save(itemId, input: HistoryItemInput) {
      const { error } = await requireClient(client).rpc('save_history_timeline_item', {
        p_item_id: itemId,
        p_month: input.month,
        p_year: input.year,
        p_title: input.title.trim(),
        p_description: input.description.trim(),
        p_media_id: input.mediaId,
        p_sort_order: input.sortOrder,
        p_is_public: input.isPublic,
      })
      if (error) throw new Error(friendlyDatabaseError(error.message, 'Momen Sejarah gagal disimpan.'))
    },

    async reorder(itemIds) {
      const { error } = await requireClient(client).rpc('reorder_history_timeline', { p_item_ids: itemIds })
      if (error) throw new Error(friendlyDatabaseError(error.message, 'Urutan Sejarah gagal disimpan.'))
    },

    async softDelete(itemId) {
      const { error } = await requireClient(client).rpc('soft_delete_history_timeline_item', { p_item_id: itemId })
      if (error) throw new Error(friendlyDatabaseError(error.message, 'Momen Sejarah gagal dipindahkan ke Trash.'))
    },

    async uploadVisual(file, onProgress) {
      const uploaded = await attachedMediaService.uploadFiles([file], { sourceModule: 'history', bucket: 'dconnect-public' }, onProgress)
      if (!uploaded[0]) throw new Error('Visual Sejarah gagal diunggah.')
      return uploaded[0]
    },

    discardUploadedAsset(mediaId) {
      return attachedMediaService.softDelete(mediaId)
    },
  }
}

export function createPublicHistoryService(
  client: SupabaseClient | null = supabase as unknown as SupabaseClient | null,
  attachedMediaService = createMediaService(client as unknown as Parameters<typeof createMediaService>[0]),
): PublicHistoryService {
  return {
    async load(): Promise<PublicCommunityStory> {
      const database = requireClient(client, true)
      const [profileResult, timeline] = await Promise.all([
        database.from('public_community_profile').select('vision,missions,updated_at').maybeSingle(),
        loadRows(database, true, attachedMediaService),
      ])
      if (profileResult.error) throw new Error(friendlyDatabaseError(
        profileResult.error.message,
        'Profil komunitas gagal dimuat.',
        { audience: 'public' },
      ))
      const profile = profileResult.data as unknown as ProfileRow | null
      const missions = Array.isArray(profile?.missions) ? profile.missions.filter((item): item is string => typeof item === 'string') : []
      return {
        vision: profile?.vision ?? 'Menjadikan Blok D Nirwana Residence sebagai lingkungan yang rukun, peduli, transparan, dan maju melalui kolaborasi serta gotong royong seluruh warga.',
        missions,
        updatedAt: profile?.updated_at ?? new Date(0).toISOString(),
        timeline,
      }
    },
  }
}

export const historyService = createHistoryService()
export const publicHistoryService = createPublicHistoryService()
