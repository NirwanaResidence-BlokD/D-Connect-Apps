import type { Announcement } from './types'

export type AnnouncementState = 'draft' | 'scheduled' | 'active' | 'archived'

export function slugifyAnnouncement(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('id-ID')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function announcementState(item: Announcement, now = new Date()): AnnouncementState {
  if (!item.isPublished) return 'draft'
  if (item.publishFrom && new Date(item.publishFrom) > now) return 'scheduled'
  if (item.publishUntil && new Date(item.publishUntil) < now) return 'archived'
  return 'active'
}

export function announcementStateLabel(state: AnnouncementState) {
  if (state === 'scheduled') return 'Terjadwal'
  if (state === 'active') return 'Tayang'
  if (state === 'archived') return 'Arsip'
  return 'Draf'
}
