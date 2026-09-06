export type Announcement = {
  id: string
  title: string
  slug: string
  content: string
  attachmentMediaId: string | null
  isPinned: boolean
  isPublished: boolean
  publishFrom: string | null
  publishUntil: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export type PublicAnnouncement = Omit<Announcement, 'isPublished'> & {
  isArchived: boolean
  isActive: boolean
}

export type AnnouncementInput = {
  title: string
  slug: string
  content: string
  attachmentMediaId: string | null
  isPinned: boolean
  isPublished: boolean
  publishFrom: string | null
  publishUntil: string | null
}

export type AnnouncementAdminService = {
  list(): Promise<Announcement[]>
  save(id: string | null, input: AnnouncementInput): Promise<void>
  softDelete(id: string): Promise<void>
  archiveBulk(ids: string[]): Promise<void>
}

export type PublicAnnouncementService = {
  list(archive: boolean): Promise<PublicAnnouncement[]>
  getBySlug(slug: string): Promise<PublicAnnouncement | null>
}
