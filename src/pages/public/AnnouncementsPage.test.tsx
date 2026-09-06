import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { PublicAnnouncement, PublicAnnouncementService } from '../../features/announcements/types'
import { AnnouncementsPage } from './AnnouncementsPage'

vi.mock('../../lib/supabase', () => ({ supabase: null }))

const item: PublicAnnouncement = { id: 'announcement-a', title: 'Jadwal Kerja Bakti', slug: 'jadwal-kerja-bakti', content: 'Kerja bakti dilaksanakan hari Minggu pagi.\n\nWarga diharapkan membawa alat kebersihan.', attachmentMediaId: null, isPinned: true, publishFrom: null, publishUntil: null, publishedAt: '2026-08-10T00:00:00Z', createdAt: '2026-08-10T00:00:00Z', updatedAt: '2026-08-10T00:00:00Z', isArchived: false, isActive: true }

function fixture() {
  const service: PublicAnnouncementService = { list: vi.fn(async () => [item]), getBySlug: vi.fn(async () => item) }
  return service
}

describe('AnnouncementsPage', () => {
  it('renders pinned live announcements and archive navigation', async () => {
    render(<MemoryRouter initialEntries={['/pengumuman']}><AnnouncementsPage service={fixture()} /></MemoryRouter>)
    expect(await screen.findByText('Jadwal Kerja Bakti')).toBeInTheDocument()
    expect(screen.getByText('Dipin')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Lihat arsip/ })).toHaveAttribute('href', '/pengumuman/arsip')
  })

  it('renders shareable detail content with WhatsApp action', async () => {
    render(<MemoryRouter initialEntries={['/pengumuman/jadwal-kerja-bakti']}><Routes><Route path="/pengumuman/:slug" element={<AnnouncementsPage detail service={fixture()} />} /></Routes></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Jadwal Kerja Bakti', level: 1 })).toBeInTheDocument()
    const share = screen.getByRole('link', { name: /Bagikan ke WhatsApp/ })
    expect(share.getAttribute('href')).toContain('https://wa.me/')
    expect(screen.getByText('Warga diharapkan membawa alat kebersihan.')).toBeInTheDocument()
  })
})
