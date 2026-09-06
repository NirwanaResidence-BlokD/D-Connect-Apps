import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import { optimizeMediaFile, type OptimizedMedia } from './mediaPipeline'
import type {
  MediaAsset,
  MediaService,
  MediaUploadProgress,
  MediaVariantKey,
  MediaVariantPaths,
  MediaVariantUrls,
} from './types'
import { MediaUploadBatchError } from './types'

type DatabaseError = { message: string; code?: string }
type DatabaseResult = { data: unknown; error: DatabaseError | null }
type StorageUploadResult = { data: unknown; error: DatabaseError | null }
type SignedUrlRow = { path?: string | null; signedUrl?: string | null; error?: string | null }
type StorageBucket = {
  upload: (path: string, body: Blob, options: Record<string, unknown>) => Promise<StorageUploadResult>
  remove: (paths: string[]) => Promise<StorageUploadResult>
  createSignedUrls: (paths: string[], expiresIn: number) => Promise<{ data: SignedUrlRow[] | null; error: DatabaseError | null }>
}
type MediaClient = {
  auth: { getUser: () => Promise<{ data: { user: { id: string } | null }; error: DatabaseError | null }> }
  rpc: (name: string, args?: Record<string, unknown>) => Promise<DatabaseResult>
  storage: { from: (bucket: string) => StorageBucket }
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
  is_public: boolean
  uploaded_by: string | null
  uploaded_at: string
  updated_at: string
  reference_count?: number
}

function requireClient(client: MediaClient | null) {
  if (!client) throw new Error('Supabase belum dikonfigurasi untuk Galeri Media.')
  return client
}

function assertResult(result: DatabaseResult | StorageUploadResult, fallback: string) {
  if (result.error) throw new Error(friendlyDatabaseError(result.error.message, fallback))
  return result.data
}

function variantPaths(value: unknown): MediaVariantPaths {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Metadata variant media tidak valid.')
  }
  const record = value as Record<string, unknown>
  if (typeof record.thumbnail !== 'string' || typeof record.medium !== 'string' || typeof record.large !== 'string') {
    throw new Error('Variant media belum lengkap.')
  }
  return { thumbnail: record.thumbnail, medium: record.medium, large: record.large }
}

function emptyUrls(): MediaVariantUrls {
  return { thumbnail: '', medium: '', large: '' }
}

async function signedUrls(client: MediaClient, bucket: string, paths: MediaVariantPaths): Promise<MediaVariantUrls> {
  const [resolved] = await signedUrlSets(client, bucket, [paths])
  if (!resolved) throw new Error('URL media gagal dibuat.')
  return resolved
}

async function signedUrlSets(client: MediaClient, bucket: string, pathSets: MediaVariantPaths[]): Promise<MediaVariantUrls[]> {
  if (pathSets.length === 0) return []
  const keys = ['thumbnail', 'medium', 'large'] as const
  const pathList = pathSets.flatMap((paths) => keys.map((key) => paths[key]))
  const signedRows: SignedUrlRow[] = []
  for (let offset = 0; offset < pathList.length; offset += 90) {
    const result = await client.storage.from(bucket).createSignedUrls(pathList.slice(offset, offset + 90), 60 * 60)
    if (result.error) throw new Error(friendlyDatabaseError(result.error.message, 'URL media gagal dibuat.'))
    signedRows.push(...(result.data ?? []))
  }
  return pathSets.map((_paths, setIndex) => {
    const urls = emptyUrls()
    for (let keyIndex = 0; keyIndex < keys.length; keyIndex += 1) {
      const row = signedRows[setIndex * keys.length + keyIndex]
      if (!row?.signedUrl || row.error) throw new Error('Salah satu variant media tidak dapat diakses.')
      urls[keys[keyIndex]] = row.signedUrl
    }
    return urls
  })
}

async function mapRow(client: MediaClient, row: MediaRow, resolvedUrls?: MediaVariantUrls): Promise<MediaAsset> {
  const paths = variantPaths(row.variant_paths)
  return {
    id: row.id,
    storageBucket: row.storage_bucket,
    storagePath: row.storage_path,
    variantPaths: paths,
    urls: resolvedUrls ?? await signedUrls(client, row.storage_bucket, paths),
    mimeType: row.mime_type,
    width: Number(row.width ?? 0),
    height: Number(row.height ?? 0),
    fileSize: Number(row.file_size),
    sourceFileSize: row.source_file_size === null || row.source_file_size === undefined ? null : Number(row.source_file_size),
    originalFilename: row.original_filename ?? null,
    caption: row.caption,
    altText: row.alt_text,
    sourceModule: row.source_module,
    isPublic: row.is_public,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at,
    updatedAt: row.updated_at,
    referenceCount: Number(row.reference_count ?? 0),
  }
}

function progress(
  onProgress: ((value: MediaUploadProgress) => void) | undefined,
  fileId: string,
  filename: string,
  stage: MediaUploadProgress['stage'],
  value: number,
  message: string,
) {
  onProgress?.({ fileId, filename, stage, progress: value, message })
}

function assetPaths(userId: string, sourceModule: string, assetId: string): MediaVariantPaths {
  const base = `${userId}/${sourceModule}/${assetId}`
  return {
    thumbnail: `${base}/thumbnail.webp`,
    medium: `${base}/medium.webp`,
    large: `${base}/large.webp`,
  }
}

async function uploadOptimized(
  client: MediaClient,
  bucket: string,
  paths: MediaVariantPaths,
  optimized: OptimizedMedia,
  onVariant: (key: MediaVariantKey) => void,
) {
  const uploaded: string[] = []
  try {
    for (const key of ['thumbnail', 'medium', 'large'] as const) {
      const result = await client.storage.from(bucket).upload(paths[key], optimized.variants[key], {
        cacheControl: '31536000',
        contentType: 'image/webp',
        upsert: false,
      })
      assertResult(result, `Variant ${key} gagal diunggah.`)
      uploaded.push(paths[key])
      onVariant(key)
    }
  } catch (error) {
    if (uploaded.length > 0) await client.storage.from(bucket).remove(uploaded)
    throw error
  }
}

export function createMediaService(
  client: MediaClient | null = supabase as unknown as MediaClient | null,
  optimizer = optimizeMediaFile,
): MediaService {
  return {
    async loadLibrary() {
      const database = requireClient(client)
      const data = assertResult(await database.rpc('list_media_library'), 'Media Library gagal dimuat.')
      const rows = (data ?? []) as MediaRow[]
      const resolved = new Map<string, MediaVariantUrls>()
      for (const bucket of [...new Set(rows.map((row) => row.storage_bucket))]) {
        const bucketRows = rows.filter((row) => row.storage_bucket === bucket)
        const sets = await signedUrlSets(database, bucket, bucketRows.map((row) => variantPaths(row.variant_paths)))
        bucketRows.forEach((row, index) => resolved.set(row.id, sets[index]))
      }
      return Promise.all(rows.map((row) => mapRow(database, row, resolved.get(row.id))))
    },

    async uploadFiles(files, options, onProgress) {
      const database = requireClient(client)
      if (files.length === 0) return []
      const userResult = await database.auth.getUser()
      if (userResult.error || !userResult.data.user) throw new Error('Sesi pengunggah tidak tersedia.')
      const bucket = options.bucket ?? 'dconnect-public'
      const uploadedAssets: MediaAsset[] = []

      for (const file of files) {
        const fileId = crypto.randomUUID()
        progress(onProgress, fileId, file.name, 'queued', 0, 'Menunggu diproses')
        let paths: MediaVariantPaths | null = null
        let registered = false
        try {
          progress(onProgress, fileId, file.name, 'optimizing', 8, 'Mengoptimalkan dan mengubah ke WebP')
          const optimized = await optimizer(file)
          paths = assetPaths(userResult.data.user.id, options.sourceModule, fileId)
          let completedVariants = 0
          await uploadOptimized(database, bucket, paths, optimized, () => {
            completedVariants += 1
            progress(
              onProgress,
              fileId,
              file.name,
              'uploading',
              18 + completedVariants * 22,
              `Mengunggah variant ${completedVariants}/3`,
            )
          })
          progress(onProgress, fileId, file.name, 'registering', 90, 'Menyimpan metadata media')
          const optimizedFileSize = Object.values(optimized.variants)
            .reduce((total, variant) => total + variant.size, 0)
          const data = assertResult(await database.rpc('register_media_asset', {
            p_storage_bucket: bucket,
            p_variant_paths: paths,
            p_width: optimized.width,
            p_height: optimized.height,
            p_file_size: optimizedFileSize,
            p_source_file_size: file.size,
            p_original_filename: file.name,
            p_caption: options.caption ?? '',
            p_alt_text: options.altText ?? file.name.replace(/\.[^.]+$/, ''),
            p_source_module: options.sourceModule,
            p_is_public: options.isPublic ?? false,
          }), 'Metadata media gagal disimpan.')
          const row = (Array.isArray(data) ? data[0] : data) as MediaRow | null
          if (!row) throw new Error('Respons registrasi media tidak valid.')
          registered = true
          // Storage only permits signed URLs after the media row is registered.
          progress(onProgress, fileId, file.name, 'registering', 96, 'Menyiapkan akses foto')
          const resolvedUrls = await signedUrls(database, bucket, paths)
          const asset = await mapRow(database, { ...row, reference_count: 0 }, resolvedUrls)
          uploadedAssets.push(asset)
          progress(onProgress, fileId, file.name, 'completed', 100, 'Upload selesai')
        } catch (error) {
          // Once registered, Storage RLS protects the objects from direct removal.
          // Keep the complete media row so a transient URL failure can be retried.
          if (paths && !registered) await database.storage.from(bucket).remove(Object.values(paths))
          const message = error instanceof Error ? error.message : 'Upload gagal'
          progress(
            onProgress,
            fileId,
            file.name,
            'failed',
            100,
            message,
          )
          if (uploadedAssets.length > 0) {
            throw new MediaUploadBatchError(message, [...uploadedAssets], file.name, files.length)
          }
          throw error
        }
      }
      return uploadedAssets
    },

    async updateMetadata(mediaId, input) {
      const database = requireClient(client)
      const data = assertResult(await database.rpc('update_media_metadata', {
        p_media_id: mediaId,
        p_caption: input.caption,
        p_alt_text: input.altText,
        p_is_public: input.isPublic,
      }), 'Metadata media gagal diperbarui.')
      const row = (Array.isArray(data) ? data[0] : data) as MediaRow | null
      if (!row) throw new Error('Respons metadata media tidak valid.')
      return mapRow(database, row)
    },

    async softDelete(mediaId) {
      assertResult(
        await requireClient(client).rpc('soft_delete_media_asset', { p_media_id: mediaId }),
        'Media gagal dipindahkan ke Trash.',
      )
    },

    resolveUrls(bucket, paths) {
      return signedUrls(requireClient(client), bucket, paths)
    },

    resolveManyUrls(bucket, pathSets) {
      return signedUrlSets(requireClient(client), bucket, pathSets)
    },
  }
}

export const mediaService = createMediaService()
