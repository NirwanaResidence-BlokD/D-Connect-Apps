import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AgendaAdminPage } from './AgendaAdminPage'
import type { AgendaDataService, AgendaSnapshot } from './types'

const auth = vi.hoisted(() => ({
  permissions: new Set(['agenda.view', 'agenda.create', 'agenda.update', 'agenda.delete', 'minutes.view', 'minutes.manage', 'attendance.manage']),
}))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    can: (permission?: string) => !permission || auth.permissions.has(permission),
    isDemo: false,
  }),
}))

function fixture() {
  const snapshot: AgendaSnapshot = {
    agendas: [{
      id: 'agenda-1', referenceCode: 'NRBD-RAPAT-17-08-2026', category: 'RAPAT', title: 'Rapat Kemerdekaan', slug: 'rapat-kemerdekaan', description: 'Persiapan kegiatan warga.', location: 'Balai Warga', personInCharge: 'Ketua Panitia', startAt: '2026-08-17T12:00:00.000Z', endAt: '2026-08-17T14:00:00.000Z', recurrence: null, isPublic: true, hasQrToken: false, createdAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z',
    }],
    minutes: [],
  }
  const service: AgendaDataService = {
    loadSnapshot: vi.fn(async () => snapshot),
    saveAgenda: vi.fn(async () => undefined),
    softDeleteAgenda: vi.fn(async () => undefined),
    saveMinutesDraft: vi.fn(async (agendaId, content) => ({ id: 'minutes-1', agendaId, content: '', draftContent: content, isPublic: false, updatedAt: new Date().toISOString() })),
    publishMinutes: vi.fn(async (agendaId, content, isPublic) => ({ id: 'minutes-1', agendaId, content, draftContent: content, isPublic, updatedAt: new Date().toISOString() })),
    issueQrToken: vi.fn(async () => 'a'.repeat(48)),
  }
  return { service }
}

describe('AgendaAdminPage', () => {
  beforeEach(() => {
    auth.permissions = new Set(['agenda.view', 'agenda.create', 'agenda.update', 'agenda.delete', 'minutes.view', 'minutes.manage', 'attendance.manage'])
  })

  it('reviews a new agenda before saving it', async () => {
    const { service } = fixture()
    render(<AgendaAdminPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah agenda' }))
    const dialog = screen.getByRole('dialog', { name: 'Tambah agenda warga' })
    fireEvent.change(within(dialog).getByLabelText('Judul agenda *'), { target: { value: 'Ronda Malam Warga' } })
    fireEvent.change(within(dialog).getByLabelText('Lokasi *'), { target: { value: 'Pos Blok D' } })
    fireEvent.change(within(dialog).getByLabelText('Penanggung jawab *'), { target: { value: 'Koordinator Keamanan' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau agenda' }))
    expect(screen.getByRole('heading', { name: 'Periksa sebelum menyimpan' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Buat agenda' }))
    await waitFor(() => expect(service.saveAgenda).toHaveBeenCalledWith(null, expect.objectContaining({ title: 'Ronda Malam Warga', slug: 'ronda-malam-warga' })))
  })

  it('autosaves and publishes minutes only after confirmation', async () => {
    const { service } = fixture()
    render(<AgendaAdminPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Buka notulen Rapat Kemerdekaan' }))
    const dialog = screen.getByRole('dialog', { name: 'Rapat Kemerdekaan' })
    fireEvent.change(within(dialog).getByLabelText('Isi notulen'), { target: { value: 'Keputusan rapat dan pembagian tugas.' } })
    await waitFor(() => expect(service.saveMinutesDraft).toHaveBeenCalledWith('agenda-1', 'Keputusan rapat dan pembagian tugas.'), { timeout: 1600 })
    fireEvent.click(within(dialog).getByRole('button', { name: /Terbitkan notulen/ }))
    expect(service.publishMinutes).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ya, terbitkan notulen' }))
    await waitFor(() => expect(service.publishMinutes).toHaveBeenCalledWith('agenda-1', 'Keputusan rapat dan pembagian tugas.', false))
  })

  it('issues a QR token and confirms soft delete', async () => {
    const { service } = fixture()
    render(<AgendaAdminPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Kelola QR Rapat Kemerdekaan' }))
    fireEvent.click(screen.getByRole('button', { name: 'Buat QR sekarang' }))
    expect(service.issueQrToken).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Buat QR check-in?' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ya, buat QR' }))
    await waitFor(() => expect(service.issueQrToken).toHaveBeenCalledWith('agenda-1'))
    expect(screen.getByLabelText('QR check-in Rapat Kemerdekaan')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tutup QR agenda' }))

    fireEvent.click(screen.getByRole('button', { name: 'Hapus Rapat Kemerdekaan' }))
    expect(service.softDeleteAgenda).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /Pindahkan ke Trash/ }))
    await waitFor(() => expect(service.softDeleteAgenda).toHaveBeenCalledWith('agenda-1'))
  })

  it('keeps mutations unavailable for view-only users', async () => {
    const { service } = fixture()
    auth.permissions = new Set(['agenda.view', 'minutes.view'])
    render(<AgendaAdminPage service={service} />)
    await screen.findByText('Rapat Kemerdekaan')
    expect(screen.queryByRole('button', { name: 'Tambah agenda' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ubah Rapat Kemerdekaan' })).toBeDisabled()
    expect(screen.getByText(/Akses hanya lihat/)).toBeInTheDocument()
  })
})
