import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AttendanceAdminPage } from './AttendanceAdminPage'
import type { AgendaDataService, AgendaSnapshot, AttendanceDataService, AttendanceSnapshot } from './types'

const auth = vi.hoisted(() => ({ permissions: new Set(['attendance.manage']) }))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ can: (permission?: string) => !permission || auth.permissions.has(permission), isDemo: false }),
}))

function fixture() {
  const agendas: AgendaSnapshot = {
    agendas: [
      { id: 'agenda-1', referenceCode: 'NRBD-RAPAT-17-08-2026', category: 'RAPAT', title: 'Rapat Warga', slug: 'rapat-warga', description: '', location: 'Balai Warga', personInCharge: 'Ketua RT', startAt: '2026-08-17T12:00:00.000Z', endAt: '2026-08-17T14:00:00.000Z', recurrence: null, isPublic: true, hasQrToken: true, createdAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z' },
      { id: 'agenda-2', referenceCode: 'NRBD-KERJABAKTI-24-08-2026', category: 'KERJA_BAKTI', title: 'Kerja Bakti', slug: 'kerja-bakti', description: '', location: 'Taman Blok D', personInCharge: 'Koordinator Lingkungan', startAt: '2026-08-24T01:00:00.000Z', endAt: '2026-08-24T03:00:00.000Z', recurrence: null, isPublic: true, hasQrToken: false, createdAt: '2026-08-02T00:00:00.000Z', updatedAt: '2026-08-02T00:00:00.000Z' },
    ],
    minutes: [],
  }
  const attendance: AttendanceSnapshot = {
    rows: [
      { houseId: 'house-d26', houseNumber: 'D26', headName: 'Azriel Akbar Firmansyah', attendanceId: 'attendance-1', status: 'present', note: '', source: 'manual', checkedAt: '2026-08-17T12:30:00.000Z' },
      { houseId: 'house-d27', houseNumber: 'D27', headName: 'Farhan Maulana', attendanceId: null, status: 'absent', note: '', source: 'manual', checkedAt: null },
    ],
    requests: [{ id: 'request-1', houseId: 'house-d27', houseNumber: 'D27', headName: 'Farhan Maulana', status: 'pending', requestedAt: '2026-08-17T12:20:00.000Z' }],
  }
  const agendaDataService: AgendaDataService = {
    loadSnapshot: vi.fn(async () => agendas), saveAgenda: vi.fn(), softDeleteAgenda: vi.fn(), saveMinutesDraft: vi.fn(), publishMinutes: vi.fn(), issueQrToken: vi.fn(),
  }
  const service: AttendanceDataService = {
    load: vi.fn(async () => attendance),
    saveBulk: vi.fn(async (_agendaId, rows) => rows.length),
    reviewRequest: vi.fn(async () => undefined),
  }
  return { agendaDataService, attendance, service }
}

describe('AttendanceAdminPage', () => {
  beforeEach(() => { auth.permissions = new Set(['attendance.manage']) })

  it('saves only locally changed attendance rows in one confirmed bulk operation', async () => {
    const { agendaDataService, service } = fixture()
    render(<AttendanceAdminPage agendaDataService={agendaDataService} service={service} />)
    expect(await screen.findByText('Azriel Akbar Firmansyah')).toBeInTheDocument()
    const row = screen.getByText('Azriel Akbar Firmansyah').closest('tr') as HTMLTableRowElement
    fireEvent.click(within(row).getByRole('button', { name: 'Belum hadir' }))
    fireEvent.change(within(row).getByLabelText('Catatan D26'), { target: { value: '  Sedang di luar kota.  ' } })
    fireEvent.click(screen.getByRole('button', { name: /Simpan absensi/ }))
    expect(service.saveBulk).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Ya, simpan absensi' }))
    await waitFor(() => expect(service.saveBulk).toHaveBeenCalledWith('agenda-1', [
      { houseId: 'house-d26', status: 'absent', note: 'Sedang di luar kota.' },
    ]))
  })

  it('accepts a QR request only after an explicit review confirmation', async () => {
    const { agendaDataService, service } = fixture()
    render(<AttendanceAdminPage agendaDataService={agendaDataService} service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Terima request D27' }))
    expect(service.reviewRequest).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Ya, terima sebagai hadir' }))
    await waitFor(() => expect(service.reviewRequest).toHaveBeenCalledWith('request-1', true))
  })

  it('filters the directory by attendance status', async () => {
    const { agendaDataService, service } = fixture()
    render(<AttendanceAdminPage agendaDataService={agendaDataService} service={service} />)
    await screen.findByText('Azriel Akbar Firmansyah')
    const table = screen.getByRole('table')

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter status absensi' }), { target: { value: 'absent' } })
    expect(within(table).getByText('Farhan Maulana')).toBeInTheDocument()
    expect(within(table).queryByText('Azriel Akbar Firmansyah')).not.toBeInTheDocument()

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter status absensi' }), { target: { value: 'present' } })
    expect(within(table).getByText('Azriel Akbar Firmansyah')).toBeInTheDocument()
    expect(within(table).queryByText('Farhan Maulana')).not.toBeInTheDocument()
  })

  it('sorts and paginates without expanding the save beyond changed rows', async () => {
    const { agendaDataService, attendance, service } = fixture()
    vi.mocked(service.load).mockResolvedValue({
      ...attendance,
      rows: [
        ...attendance.rows,
        ...Array.from({ length: 10 }, (_, index) => ({
          houseId: `house-d${index + 1}`,
          houseNumber: `D${index + 1}`,
          headName: `Keluarga ${index + 1}`,
          attendanceId: null,
          status: 'absent' as const,
          note: '',
          source: 'manual' as const,
          checkedAt: null,
        })),
      ],
    })
    render(<AttendanceAdminPage agendaDataService={agendaDataService} service={service} />)
    await screen.findByText('Halaman 1 dari 2 - 12 rumah')

    const table = screen.getByRole('table')
    expect(within(table).queryByText('Azriel Akbar Firmansyah')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Halaman absensi berikutnya' }))
    expect(within(table).getByText('Azriel Akbar Firmansyah')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('combobox', { name: 'Urutkan daftar absensi' }), { target: { value: 'head_asc' } })
    expect(screen.getByText('Halaman 1 dari 2 - 12 rumah')).toBeInTheDocument()
    expect(within(table).getByText('Azriel Akbar Firmansyah')).toBeInTheDocument()

    const azrielRow = within(table).getByText('Azriel Akbar Firmansyah').closest('tr') as HTMLTableRowElement
    fireEvent.click(within(azrielRow).getByRole('button', { name: 'Izin' }))
    fireEvent.click(screen.getByRole('button', { name: /Simpan absensi/ }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Ya, simpan absensi' }))
    await waitFor(() => expect(service.saveBulk).toHaveBeenCalledWith('agenda-1', expect.arrayContaining([
      expect.objectContaining({ houseId: 'house-d26', status: 'excused' }),
    ])))
    expect(vi.mocked(service.saveBulk).mock.calls.at(-1)?.[1]).toHaveLength(1)
  })

  it('requires confirmation before discarding local changes when switching agenda', async () => {
    const { agendaDataService, service } = fixture()
    render(<AttendanceAdminPage agendaDataService={agendaDataService} service={service} />)
    const row = (await screen.findByText('Azriel Akbar Firmansyah')).closest('tr') as HTMLTableRowElement
    const agendaPicker = screen.getByRole('combobox', { name: 'Pilih agenda absensi' })

    fireEvent.click(within(row).getByRole('button', { name: 'Izin' }))
    fireEvent.change(agendaPicker, { target: { value: 'agenda-2' } })

    expect(agendaPicker).toHaveValue('agenda-1')
    expect(service.load).not.toHaveBeenCalledWith('agenda-2')
    expect(screen.getByRole('heading', { name: 'Ganti agenda dan batalkan perubahan?' })).toBeInTheDocument()

    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Batal' }))
    expect(agendaPicker).toHaveValue('agenda-1')
    expect(screen.getByRole('button', { name: 'Simpan absensi (1)' })).toBeEnabled()

    fireEvent.change(agendaPicker, { target: { value: 'agenda-2' } })
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Ya, ganti agenda' }))

    await waitFor(() => expect(agendaPicker).toHaveValue('agenda-2'))
    await waitFor(() => expect(service.load).toHaveBeenCalledWith('agenda-2'))
    expect(screen.getByRole('button', { name: 'Simpan absensi' })).toBeDisabled()
  })

  it('drops no-op and reverted status or note edits from the effective delta', async () => {
    const { agendaDataService, attendance, service } = fixture()
    attendance.rows[0].note = 'Catatan awal'
    render(<AttendanceAdminPage agendaDataService={agendaDataService} service={service} />)

    const row = (await screen.findByText('Azriel Akbar Firmansyah')).closest('tr') as HTMLTableRowElement
    const saveButton = screen.getByRole('button', { name: 'Simpan absensi' })
    const agendaPicker = screen.getByRole('combobox', { name: 'Pilih agenda absensi' })

    fireEvent.click(within(row).getByRole('button', { name: 'Hadir' }))
    expect(saveButton).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Batalkan perubahan' })).not.toBeInTheDocument()

    fireEvent.change(within(row).getByLabelText('Catatan D26'), { target: { value: '  Catatan awal  ' } })
    expect(within(row).getByLabelText('Catatan D26')).toHaveValue('  Catatan awal  ')
    expect(screen.getByRole('button', { name: 'Simpan absensi' })).toBeDisabled()

    fireEvent.change(within(row).getByLabelText('Catatan D26'), { target: { value: 'Catatan sementara' } })
    expect(screen.getByRole('button', { name: 'Simpan absensi (1)' })).toBeEnabled()
    fireEvent.change(within(row).getByLabelText('Catatan D26'), { target: { value: 'Catatan awal' } })
    expect(screen.getByRole('button', { name: 'Simpan absensi' })).toBeDisabled()

    fireEvent.click(within(row).getByRole('button', { name: 'Izin' }))
    expect(screen.getByRole('button', { name: 'Simpan absensi (1)' })).toBeEnabled()
    fireEvent.click(within(row).getByRole('button', { name: 'Hadir' }))
    expect(screen.getByRole('button', { name: 'Simpan absensi' })).toBeDisabled()

    fireEvent.change(agendaPicker, { target: { value: 'agenda-2' } })
    await waitFor(() => expect(service.load).toHaveBeenCalledWith('agenda-2'))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(service.saveBulk).not.toHaveBeenCalled()
  })

  it('does not load private attendance rows without permission', async () => {
    const { agendaDataService, service } = fixture()
    auth.permissions = new Set()
    render(<AttendanceAdminPage agendaDataService={agendaDataService} service={service} />)
    expect(await screen.findByText(/attendance.manage/)).toBeInTheDocument()
    expect(service.load).not.toHaveBeenCalled()
    expect(screen.queryByText('Azriel Akbar Firmansyah')).not.toBeInTheDocument()
  })

  it('keeps an explicit placeholder when no agenda is available', async () => {
    const { agendaDataService, service } = fixture()
    vi.mocked(agendaDataService.loadSnapshot).mockResolvedValue({ agendas: [], minutes: [] })
    render(<AttendanceAdminPage agendaDataService={agendaDataService} service={service} />)

    const agendaPicker = await screen.findByRole('combobox', { name: 'Pilih agenda absensi' })
    expect(agendaPicker).toHaveValue('')
    expect(within(agendaPicker).getByRole('option', { name: 'Belum ada agenda' })).toBeDisabled()
    expect(service.load).not.toHaveBeenCalled()
  })
})
