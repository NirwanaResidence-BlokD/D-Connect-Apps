import type { MediaAsset, MediaUploadProgress } from '../media/types'

export type GalleryVisibility = 'draft' | 'public'

export type GalleryItem = {
  id: string
  albumId: string
  mediaId: string
  caption: string
  sortOrder: number
  media: MediaAsset
}

export type GalleryAlbum = {
  id: string
  agendaId: string | null
  title: string
  slug: string
  description: string
  coverMediaId: string | null
  visibility: GalleryVisibility
  maxPhotos: number | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  items: GalleryItem[]
}

export type GalleryAgendaOption = { id: string; title: string; startAt: string }
export type GallerySnapshot = { albums: GalleryAlbum[]; agendas: GalleryAgendaOption[] }

export type GalleryAlbumInput = {
  agendaId: string | null
  title: string
  slug: string
  description: string
  coverMediaId: string | null
  visibility: GalleryVisibility
  maxPhotos: number | null
  items: Array<{ mediaId: string; caption: string }>
}

export type GalleryService = {
  loadSnapshot: () => Promise<GallerySnapshot>
  saveAlbum: (albumId: string | null, input: GalleryAlbumInput) => Promise<void>
  softDeleteAlbum: (albumId: string) => Promise<void>
  setVisibilityBulk: (albumIds: string[], visibility: GalleryVisibility) => Promise<void>
  uploadPhotos: (
    files: File[],
    onProgress?: (progress: MediaUploadProgress) => void,
  ) => Promise<MediaAsset[]>
  discardUploadedAsset: (mediaId: string) => Promise<void>
}

export type PublicGalleryItem = {
  id: string
  mediaId: string
  caption: string
  sortOrder: number
  media: MediaAsset
}

export type PublicGalleryAlbum = {
  id: string
  agendaId: string | null
  title: string
  slug: string
  description: string
  coverMediaId: string | null
  photoCount: number
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  cover: MediaAsset | null
  items: PublicGalleryItem[]
}

export type PublicGalleryService = {
  list: () => Promise<PublicGalleryAlbum[]>
  getLatest: () => Promise<PublicGalleryAlbum | null>
  getBySlug: (slug: string) => Promise<PublicGalleryAlbum | null>
}
