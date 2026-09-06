import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import { mediaService } from './mediaService'
import type { MediaVariantPaths, MediaVariantUrls } from './types'

type PublicMediaRow = {
  id: string
  storage_bucket: string
  variant_paths: unknown
  width: number | null
  height: number | null
  alt_text: string | null
  caption: string | null
}

export type PublicMediaAsset = {
  id: string
  storageBucket: string
  variantPaths: MediaVariantPaths
  altText: string | null
  caption: string | null
  width: number | null
  height: number | null
  urls: MediaVariantUrls
}

function paths(value: unknown): MediaVariantPaths {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Media publik belum dapat ditampilkan.')
  const record = value as Record<string, unknown>
  if (typeof record.thumbnail !== 'string' || typeof record.medium !== 'string' || typeof record.large !== 'string') {
    throw new Error('Media publik belum dapat ditampilkan.')
  }
  return { thumbnail: record.thumbnail, medium: record.medium, large: record.large }
}

export async function getPublicMedia(mediaId: string): Promise<PublicMediaAsset | null> {
  if (!supabase) return null
  const client = supabase as unknown as {
    from: (table: string) => {
      select: (columns: string) => {
        eq: (column: string, value: string) => {
          maybeSingle: () => Promise<{ data: unknown; error: { message: string } | null }>
        }
      }
    }
  }
  const { data, error } = await client.from('public_media').select('id,storage_bucket,variant_paths,width,height,alt_text,caption').eq('id', mediaId).maybeSingle()
  if (error) throw new Error(friendlyDatabaseError(error.message, 'Media publik gagal dimuat.', { audience: 'public' }))
  const row = data as PublicMediaRow | null
  if (!row) return null
  const variantPaths = paths(row.variant_paths)
  return {
    id: row.id,
    storageBucket: row.storage_bucket,
    variantPaths,
    altText: row.alt_text,
    caption: row.caption,
    width: row.width === null ? null : Number(row.width),
    height: row.height === null ? null : Number(row.height),
    urls: await mediaService.resolveUrls(row.storage_bucket, variantPaths).catch(() => ({ thumbnail: '', medium: '', large: '' })),
  }
}
