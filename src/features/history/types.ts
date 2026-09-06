import type { MediaAsset, MediaUploadProgress } from '../media/types'

export type HistoryTimelineItem = {
  id: string
  month: number
  year: number
  title: string
  description: string
  mediaId: string | null
  sortOrder: number
  isPublic: boolean
  createdAt: string
  updatedAt: string
  media: MediaAsset | null
}

export type HistoryItemInput = {
  month: number
  year: number
  title: string
  description: string
  mediaId: string | null
  sortOrder: number
  isPublic: boolean
}

export type HistoryService = {
  load: () => Promise<HistoryTimelineItem[]>
  save: (itemId: string | null, input: HistoryItemInput) => Promise<void>
  reorder: (itemIds: string[]) => Promise<void>
  softDelete: (itemId: string) => Promise<void>
  uploadVisual: (
    file: File,
    onProgress?: (progress: MediaUploadProgress) => void,
  ) => Promise<MediaAsset>
  discardUploadedAsset: (mediaId: string) => Promise<void>
}

export type PublicCommunityStory = {
  vision: string
  missions: string[]
  updatedAt: string
  timeline: HistoryTimelineItem[]
}

export type PublicHistoryService = { load: () => Promise<PublicCommunityStory> }
