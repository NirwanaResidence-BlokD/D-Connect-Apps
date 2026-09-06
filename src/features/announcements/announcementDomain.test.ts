import { describe, expect, it } from 'vitest'
import { announcementState, slugifyAnnouncement } from './announcementDomain'
import type { Announcement } from './types'

const base: Announcement = { id: 'a', title: 'Info', slug: 'info', content: 'Isi info warga', attachmentMediaId: null, isPinned: false, isPublished: true, publishFrom: null, publishUntil: null, publishedAt: '2026-08-10T00:00:00Z', createdAt: '2026-08-10T00:00:00Z', updatedAt: '2026-08-10T00:00:00Z' }

describe('announcement domain', () => {
  it('creates public-safe slugs', () => {
    expect(slugifyAnnouncement('Kerja Bakti: Agustus 2026!')).toBe('kerja-bakti-agustus-2026')
  })

  it('derives draft, scheduled, active, and archived states', () => {
    const now = new Date('2026-08-10T08:00:00Z')
    expect(announcementState({ ...base, isPublished: false }, now)).toBe('draft')
    expect(announcementState({ ...base, publishFrom: '2026-08-11T00:00:00Z' }, now)).toBe('scheduled')
    expect(announcementState(base, now)).toBe('active')
    expect(announcementState({ ...base, publishUntil: '2026-08-09T00:00:00Z' }, now)).toBe('archived')
  })
})
