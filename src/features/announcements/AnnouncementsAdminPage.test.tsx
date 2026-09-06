import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncementsAdminPage } from './AnnouncementsAdminPage'
import type { Announcement, AnnouncementAdminService } from './types'

const auth = vi.hoisted(() => ({ permissions: new Set<string>() }))
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ can: (permission?: string) => !permission || auth.permissions.has(permission) }) }))

const item: Announcement = { id: 'announcement-a', title: 'Jadwal Kerja Bakti', slug: 'jadwal-kerja-bakti', content: 'Kerja bakti dilaksanakan hari Minggu pagi.', attachmentMediaId: null, isPinned: true, isPublished: true, publishFrom: null, publishUntil: null, publishedAt: '2026-08-10T00:00:00Z', createdAt: '2026-08-10T00:00:00Z', updatedAt: '2026-08-10T00:00:00Z' }

function fixture() {
  const service: AnnouncementAdminService = { list: vi.fn(async () => [item]), save: vi.fn(async () => undefined), softDelete: vi.fn(async () => undefined), archiveBulk: vi.fn(async () => undefined) }
  return service
}

describe('AnnouncementsAdminPage', () => {
  beforeEach(() => { auth.permissions = new Set(['announcements.view', 'announcements.manage']); window.localStorage.clear() })

  it('uses a review step before creating and publishing an announcement', async () => {
    const service = fixture()
    render(<AnnouncementsAdminPage service={service} />)
    await screen.findByText('Jadwal Kerja Bakti')
    fireEvent.click(screen.getByRole('button', { name: 'Buat pengumuman' }))
    const dialog = screen.getByRole('dialog', { name: 'Buat Info Warga' })
    fireEvent.change(within(dialog).getByLabelText('Judul *'), { target: { value: 'Pemadaman Air Sementara' } })
    expect(within(dialog).getByLabelText('Slug *')).toHaveValue('pemadaman-air-sementara')
    fireEvent.change(within(dialog).getByLabelText('Isi pengumuman *'), { target: { value: 'Aliran air berhenti sementara pada hari Selasa pagi.' } })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Publish' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau pengumuman' }))
    expect(within(dialog).getByText('Periksa sebelum menyimpan')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Buat pengumuman' }))
    await waitFor(() => expect(service.save).toHaveBeenCalledWith(null, expect.objectContaining({ title: 'Pemadaman Air Sementara', slug: 'pemadaman-air-sementara', isPublished: true })))
  })

  it('confirms soft delete and removes mutations for view-only access', async () => {
    const service = fixture()
    const { unmount } = render(<AnnouncementsAdminPage service={service} />)
    await screen.findByText('Jadwal Kerja Bakti')
    fireEvent.click(screen.getByRole('button', { name: 'Hapus Jadwal Kerja Bakti' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Pindahkan ke Trash?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, pindahkan ke Trash' }))
    await waitFor(() => expect(service.softDelete).toHaveBeenCalledWith('announcement-a'))
    unmount()
    auth.permissions = new Set(['announcements.view'])
    render(<AnnouncementsAdminPage service={service} />)
    await screen.findByText('Jadwal Kerja Bakti')
    expect(screen.queryByRole('button', { name: 'Buat pengumuman' })).not.toBeInTheDocument()
    expect(screen.getByText(/Akses hanya lihat/)).toBeInTheDocument()
  })

  it('restores a locally autosaved long-form draft after the dialog closes', async () => {
    const service = fixture()
    render(<AnnouncementsAdminPage service={service} />)
    await screen.findByText('Jadwal Kerja Bakti')
    fireEvent.click(screen.getByRole('button', { name: 'Buat pengumuman' }))
    let dialog = screen.getByRole('dialog', { name: 'Buat Info Warga' })
    fireEvent.change(within(dialog).getByLabelText('Judul *'), { target: { value: 'Draft Informasi Panjang' } })
    fireEvent.change(within(dialog).getByLabelText('Isi pengumuman *'), { target: { value: 'Isi panjang yang belum siap diterbitkan untuk seluruh warga.' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Batal' }))

    fireEvent.click(screen.getByRole('button', { name: 'Buat pengumuman' }))
    dialog = screen.getByRole('dialog', { name: 'Buat Info Warga' })
    expect(within(dialog).getByLabelText('Judul *')).toHaveValue('Draft Informasi Panjang')
    expect(within(dialog).getByLabelText('Isi pengumuman *')).toHaveValue('Isi panjang yang belum siap diterbitkan untuk seluruh warga.')
  })

  it('archives selected announcements only after confirmation', async () => {
    const service = fixture()
    vi.mocked(service.list).mockResolvedValue([item, { ...item, id: 'announcement-b', title: 'Informasi Posyandu', slug: 'informasi-posyandu', isPinned: false }])
    render(<AnnouncementsAdminPage service={service} />)
    await screen.findByText('Jadwal Kerja Bakti')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pilih semua pengumuman yang dapat diarsipkan pada hasil saat ini' }))
    fireEvent.click(screen.getByRole('button', { name: 'Arsipkan terpilih' }))
    expect(service.archiveBulk).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Arsipkan 2 pengumuman?' })).getByRole('button', { name: 'Ya, arsipkan 2 pengumuman' }))
    await waitFor(() => expect(service.archiveBulk).toHaveBeenCalledWith(['announcement-a', 'announcement-b']))
  })
})
