export type MediaVariantKey = 'thumbnail' | 'medium' | 'large'

export type MediaVariantPaths = Record<MediaVariantKey, string>
export type MediaVariantUrls = Record<MediaVariantKey, string>

export type MediaSourceModule =
  | 'media'
  | 'gallery'
  | 'history'
  | 'announcements'
  | 'funds'
  | 'aspirations'
  | 'homepage'
  | 'settings'

export type MediaAsset = {
  id: string
  storageBucket: string
  storagePath: string
  variantPaths: MediaVariantPaths
  urls: MediaVariantUrls
  mimeType: string
  width: number
  height: number
  fileSize: number
  sourceFileSize: number | null
  originalFilename: string | null
  caption: string | null
  altText: string | null
  sourceModule: string
  isPublic: boolean
  uploadedBy: string | null
  uploadedAt: string
  updatedAt: string
  referenceCount: number
}

export type MediaUploadOptions = {
  sourceModule: MediaSourceModule
  bucket?: 'dconnect-public' | 'dconnect-private' | 'dconnect-system'
  caption?: string
  altText?: string
  isPublic?: boolean
}

export type MediaUploadStage =
  | 'queued'
  | 'optimizing'
  | 'uploading'
  | 'registering'
  | 'completed'
  | 'failed'

export type MediaUploadProgress = {
  fileId: string
  filename: string
  stage: MediaUploadStage
  progress: number
  message: string
}

export class MediaUploadBatchError extends Error {
  readonly uploadedAssets: MediaAsset[]
  readonly failedFilename: string
  readonly totalFiles: number

  constructor(message: string, uploadedAssets: MediaAsset[], failedFilename: string, totalFiles: number) {
    super(message)
    this.name = 'MediaUploadBatchError'
    this.uploadedAssets = uploadedAssets
    this.failedFilename = failedFilename
    this.totalFiles = totalFiles
  }
}

export type MediaService = {
  loadLibrary: () => Promise<MediaAsset[]>
  uploadFiles: (
    files: File[],
    options: MediaUploadOptions,
    onProgress?: (progress: MediaUploadProgress) => void,
  ) => Promise<MediaAsset[]>
  updateMetadata: (
    mediaId: string,
    input: { caption: string; altText: string; isPublic: boolean },
  ) => Promise<MediaAsset>
  softDelete: (mediaId: string) => Promise<void>
  resolveUrls: (
    bucket: string,
    paths: MediaVariantPaths,
  ) => Promise<MediaVariantUrls>
  resolveManyUrls: (
    bucket: string,
    pathSets: MediaVariantPaths[],
  ) => Promise<MediaVariantUrls[]>
}
