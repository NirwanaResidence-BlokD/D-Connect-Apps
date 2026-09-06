import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ResidentsPage } from './ResidentsPage'
import type { ResidentRecord } from './types'

const auth = vi.hoisted(() => ({
  isDemo: false,
  permissions: new Set(['residents.view', 'residents.create', 'residents.update', 'residents.delete']),
  can: vi.fn((permission?: string) => !permission || auth.permissions.has(permission)),
}))

const hookState = vi.hoisted(() => ({
  records: [] as ResidentRecord[],
  status: 'ready' as const,
  error: null as string | null,
  saving: false,
  reload: vi.fn(),
  createResident: vi.fn(),
  updateResident: vi.fn(),
  deleteResident: vi.fn(),
  importResidents: vi.fn(),
}))

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const exportCsv = vi.hoisted(() => vi.fn())

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => auth }))
vi.mock('./useResidents', () => ({ useResidents: () => hookState }))
vi.mock('./residentsExport', () => ({ exportResidentsCsv: exportCsv }))
vi.mock('sonner', () => ({ toast }))

function resident(index: number, overrides: Partial<ResidentRecord> = {}): ResidentRecord {
  return {
    houseId: `house-${index}`,
    houseNumber: `D${index}`,
    status: 'occupied',
    participatesWasteFee: index % 2 === 0,
    updatedAt: `2026-08-${String(index).padStart(2, '0')}T08:00:00Z`,
    historyCount: index === 2 ? 1 : 0,
    history: index === 2 ? [{
      id: 'history-2',
      headName: 'Penghuni Lama D2',
      whatsapp: null,
      emergencyContact: null,
      spouseCount: 0,
      spouseData: [],
      childrenCount: 0,
      familyData: {},
      activeFrom: '2024-01-01',
      activeUntil: '2025-12-31',
      isActive: false,
    }] : [],
    household: {
      id: `household-${index}`,
      headName: `Kepala Keluarga ${index}`,
      whatsapp: `0812345678${String(index).padStart(2, '0')}`,
      emergencyContact: null,
      spouseCount: 1,
      spouseData: [],
      childrenCount: 2,
      familyData: {},
      activeFrom: '2026-01-01',
      activeUntil: null,
      isActive: true,
    },
    ...overrides,
  }
}

describe('ResidentsPage', () => {
  beforeEach(() => {
    auth.permissions = new Set(['residents.view', 'residents.create', 'residents.update', 'residents.delete'])
    auth.can.mockClear()
    hookState.records = [resident(1), resident(2), resident(3, { status: 'vacant', household: null })]
    hookState.error = null
    hookState.createResident.mockReset().mockResolvedValue({ ok: true })
    hookState.updateResident.mockReset().mockResolvedValue({ ok: true })
    hookState.deleteResident.mockReset().mockResolvedValue({ ok: true })
    hookState.importResidents.mockReset().mockResolvedValue({ ok: true, data: { importedCount: 1, houseIds: ['house-14'] } })
    hookState.reload.mockReset()
    toast.success.mockReset()
    toast.error.mockReset()
    exportCsv.mockReset()
  })

  it('searches, filters, and exposes full household history', () => {
    render(<ResidentsPage />)

    fireEvent.change(screen.getByPlaceholderText('Cari nomor rumah, nama, atau kontak...'), { target: { value: 'Kepala Keluarga 2' } })
    expect(screen.getAllByText('D2').length).toBeGreaterThan(0)
    expect(screen.queryByText('D1')).not.toBeInTheDocument()

    fireEvent.click(screen.getAllByLabelText('Lihat histori D2')[0])
    const dialog = screen.getByRole('dialog', { name: 'Histori penghuni D2' })
    expect(within(dialog).getByText('Penghuni Lama D2')).toBeInTheDocument()
    expect(within(dialog).getByText(/1 Januari 2024/)).toBeInTheDocument()
  })

  it('uses a review step before creating an occupied household', async () => {
    render(<ResidentsPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Tambah Data Warga' }))

    fireEvent.change(screen.getByLabelText('Nomor rumah *'), { target: { value: 'd 14' } })
    fireEvent.change(screen.getByLabelText('Nama kepala keluarga *'), { target: { value: 'Bapak Hasan' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tinjau perubahan' }))

    expect(await screen.findByRole('heading', { name: 'Periksa sebelum menyimpan' })).toBeInTheDocument()
    expect(screen.getByText('D14')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tambah data warga' }))

    await waitFor(() => expect(hookState.createResident).toHaveBeenCalledTimes(1))
    expect(hookState.createResident.mock.calls[0][0]).toMatchObject({ houseNumber: 'D14', headName: 'Bapak Hasan' })
    expect(toast.success).toHaveBeenCalledWith('Data warga berhasil ditambahkan.')
  })

  it('requires an explicit correction decision when the head name changes', async () => {
    const currentResident = hookState.records[0]
    render(<ResidentsPage />)
    fireEvent.click(screen.getAllByLabelText('Edit D1')[0])

    const formDialog = screen.getByRole('dialog')
    fireEvent.change(within(formDialog).getByLabelText('Nama kepala keluarga *'), {
      target: { value: 'Kepala Keluarga Satu' },
    })

    const reviewButton = within(formDialog).getByRole('button', { name: 'Tinjau perubahan' })
    expect(reviewButton).toBeDisabled()
    expect(within(formDialog).getByRole('radiogroup', { name: 'Jenis perubahan nama kepala keluarga' })).toBeInTheDocument()

    fireEvent.submit(formDialog.querySelector('form') as HTMLFormElement)
    expect(await within(formDialog).findByText('Pilih koreksi data atau pergantian penghuni sebelum melanjutkan.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Periksa sebelum menyimpan' })).not.toBeInTheDocument()

    fireEvent.click(within(formDialog).getByRole('radio', { name: /Koreksi nama\/data/ }))
    expect(reviewButton).toBeEnabled()
    expect(within(formDialog).getByText(/Koreksi akan menimpa nama pada household aktif tanpa membuat histori/)).toBeInTheDocument()
    fireEvent.click(reviewButton)

    const reviewDialog = await screen.findByRole('dialog', { name: 'Periksa sebelum menyimpan' })
    expect(within(reviewDialog).getByText('Keputusan perubahan nama')).toBeInTheDocument()
    expect(within(reviewDialog).getByText('Koreksi data - household aktif tetap sama tanpa histori baru')).toBeInTheDocument()
    fireEvent.click(within(reviewDialog).getByRole('button', { name: 'Simpan perubahan' }))

    await waitFor(() => expect(hookState.updateResident).toHaveBeenCalledTimes(1))
    expect(hookState.updateResident).toHaveBeenCalledWith(
      currentResident,
      expect.objectContaining({ headName: 'Kepala Keluarga Satu', recordAsReplacement: false }),
    )
  })

  it('records a changed head name as a replacement when selected', async () => {
    const currentResident = hookState.records[0]
    render(<ResidentsPage />)
    fireEvent.click(screen.getAllByLabelText('Edit D1')[0])

    const formDialog = screen.getByRole('dialog')
    fireEvent.change(within(formDialog).getByLabelText('Nama kepala keluarga *'), {
      target: { value: 'Penghuni Baru D1' },
    })
    fireEvent.click(within(formDialog).getByRole('radio', { name: /Pergantian penghuni/ }))
    fireEvent.click(within(formDialog).getByRole('button', { name: 'Tinjau perubahan' }))

    const reviewDialog = await screen.findByRole('dialog', { name: 'Periksa sebelum menyimpan' })
    expect(within(reviewDialog).getByText('Keputusan perubahan nama')).toBeInTheDocument()
    expect(within(reviewDialog).getByText('Pergantian penghuni - penghuni lama disimpan sebagai histori')).toBeInTheDocument()
    fireEvent.click(within(reviewDialog).getByRole('button', { name: 'Simpan perubahan' }))

    await waitFor(() => expect(hookState.updateResident).toHaveBeenCalledTimes(1))
    expect(hookState.updateResident).toHaveBeenCalledWith(
      currentResident,
      expect.objectContaining({ headName: 'Penghuni Baru D1', recordAsReplacement: true }),
    )
  })

  it('keeps correction available but blocks replacement for an update-only role', async () => {
    const currentResident = hookState.records[0]
    auth.permissions = new Set(['residents.view', 'residents.update'])
    render(<ResidentsPage />)
    fireEvent.click(screen.getAllByLabelText('Edit D1')[0])

    const formDialog = screen.getByRole('dialog')
    fireEvent.change(within(formDialog).getByLabelText('Nama kepala keluarga *'), {
      target: { value: 'Koreksi Kepala Keluarga 1' },
    })

    expect(within(formDialog).getByRole('radio', { name: /Pergantian penghuni/ })).toBeDisabled()
    expect(within(formDialog).getByText(/Tidak tersedia: permission residents\.create diperlukan untuk membuat household pengganti/)).toBeInTheDocument()

    fireEvent.click(within(formDialog).getByRole('radio', { name: /Koreksi nama\/data/ }))
    fireEvent.click(within(formDialog).getByRole('button', { name: 'Tinjau perubahan' }))
    const reviewDialog = await screen.findByRole('dialog', { name: 'Periksa sebelum menyimpan' })
    fireEvent.click(within(reviewDialog).getByRole('button', { name: 'Simpan perubahan' }))

    await waitFor(() => expect(hookState.updateResident).toHaveBeenCalledWith(
      currentResident,
      expect.objectContaining({ headName: 'Koreksi Kepala Keluarga 1', recordAsReplacement: false }),
    ))
  })

  it('blocks an update-only role from creating a household on a vacant house', async () => {
    auth.permissions = new Set(['residents.view', 'residents.update'])
    render(<ResidentsPage />)
    fireEvent.click(screen.getAllByLabelText('Edit D3')[0])

    const formDialog = screen.getByRole('dialog')
    const statusSelect = within(formDialog).getByLabelText('Status rumah *')
    expect(within(formDialog).getByRole('option', { name: 'Dihuni' })).toBeDisabled()
    expect(within(formDialog).getByRole('option', { name: 'Disewakan' })).toBeDisabled()
    expect(within(formDialog).getByText(/residents\.create/, { selector: 'code' })).toBeInTheDocument()
    expect(within(formDialog).getByText(/diperlukan untuk mengubah rumah tanpa household aktif/)).toBeInTheDocument()

    // The submit guard also rejects a forged value even though the options are disabled in the UI.
    fireEvent.change(statusSelect, { target: { value: 'occupied' } })
    fireEvent.change(within(formDialog).getByLabelText('Nama kepala keluarga *'), { target: { value: 'Penghuni Baru D3' } })
    fireEvent.click(within(formDialog).getByRole('button', { name: 'Tinjau perubahan' }))

    expect(await within(formDialog).findByText(/Perubahan ini tidak dapat dilanjutkan/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Periksa sebelum menyimpan' })).not.toBeInTheDocument()
    expect(hookState.updateResident).not.toHaveBeenCalled()
  })

  it('keeps focus in the form and lets Escape step back before closing', async () => {
    render(<ResidentsPage />)
    const trigger = screen.getByRole('button', { name: 'Tambah Data Warga' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Tambah rumah dan penghuni' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    expect(document.body.style.overflow).toBe('hidden')

    fireEvent.change(within(dialog).getByLabelText('Nomor rumah *'), { target: { value: 'D14' } })
    fireEvent.change(within(dialog).getByLabelText('Nama kepala keluarga *'), { target: { value: 'Bapak Hasan' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau perubahan' }))
    expect(await screen.findByRole('heading', { name: 'Periksa sebelum menyimpan' })).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(await screen.findByRole('heading', { name: 'Tambah rumah dan penghuni' })).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Tambah rumah dan penghuni' })).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tambah rumah dan penghuni' })).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
    expect(document.body.style.overflow).toBe('')
  })

  it('requires a destructive confirmation before soft deleting', async () => {
    render(<ResidentsPage />)
    fireEvent.click(screen.getAllByLabelText('Hapus D1')[0])

    expect(screen.getByRole('alertdialog', { name: 'Pindahkan D1 ke Trash?' })).toBeInTheDocument()
    expect(hookState.deleteResident).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Pindahkan ke Trash' }))

    await waitFor(() => expect(hookState.deleteResident).toHaveBeenCalledWith(hookState.records[0]))
  })

  it('hides mutation controls for a view-only account', () => {
    auth.permissions = new Set(['residents.view'])
    render(<ResidentsPage />)

    expect(screen.queryByRole('button', { name: 'Tambah Data Warga' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Edit D1')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Hapus D1')).not.toBeInTheDocument()
    expect(screen.getByText('Akses hanya lihat')).toBeInTheDocument()
  })

  it('shows import to an authorized role and requires preview plus confirmation', async () => {
    auth.permissions.add('residents.import')
    render(<ResidentsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Import Data Warga' }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const csv = [
      'nomor_rumah,status,ikut_iuran_sampah,nama_kepala_keluarga,aktif_sejak',
      'D14,Dihuni,Ya,Bapak Hasan,2026-08-10',
    ].join('\r\n')
    fireEvent.change(input, { target: { files: [new File([csv], 'warga.csv', { type: 'text/csv' })] } })

    expect(await screen.findByText('Total baris')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tinjau import' }))
    expect(screen.getByRole('heading', { name: 'Pastikan data sudah benar' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 rumah' }))

    await waitFor(() => expect(hookState.importResidents).toHaveBeenCalledTimes(1))
    expect(hookState.importResidents.mock.calls[0][0][0]).toMatchObject({
      house_number: 'D14',
      status: 'occupied',
      head_name: 'Bapak Hasan',
    })
    expect(toast.success).toHaveBeenCalledWith('1 rumah berhasil diimpor.')
  })

  it('does not expose import without residents.import even with resident CRUD permissions', () => {
    render(<ResidentsPage />)
    expect(screen.queryByRole('button', { name: 'Import Data Warga' })).not.toBeInTheDocument()
  })

  it('paginates after ten houses and moves to the next page', () => {
    hookState.records = Array.from({ length: 11 }, (_, index) => resident(index + 1))
    render(<ResidentsPage />)

    expect(screen.getByText('Halaman 1 dari 2')).toBeInTheDocument()
    expect(screen.queryByText('Kepala Keluarga 11')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Halaman berikutnya' }))
    expect(screen.getAllByText('Kepala Keluarga 11').length).toBeGreaterThan(0)
    expect(screen.getByText('Halaman 2 dari 2')).toBeInTheDocument()
  })

  it('exports selected Data Warga as a bulk action', () => {
    render(<ResidentsPage />)

    fireEvent.click(screen.getByLabelText('Pilih semua hasil Data Warga'))
    expect(screen.getByText('3 rumah dipilih')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV terpilih' }))

    expect(exportCsv).toHaveBeenCalledTimes(1)
    expect(exportCsv.mock.calls[0][0]).toHaveLength(3)
  })
})
