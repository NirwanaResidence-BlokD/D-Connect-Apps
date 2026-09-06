import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FundsAdminPage } from './FundsAdminPage'
import type { FundsDataService, FundsSnapshot } from './types'

const auth = vi.hoisted(() => ({
  permissions: new Set(['funds.view', 'funds.create', 'funds.update', 'funds.delete']),
}))
const exportCsv = vi.hoisted(() => vi.fn())

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    can: (permission?: string) => !permission || auth.permissions.has(permission),
    isDemo: false,
  }),
}))
vi.mock('./fundsExport', () => ({ exportFundTransactionsCsv: exportCsv }))

function createFixture() {
  const snapshot: FundsSnapshot = {
    activities: [
      { id: 'activity-a', kind: 'activity', title: 'Kegiatan A', slug: 'kegiatan-a', description: 'Kegiatan pertama', targetAmount: 1_000_000, deadline: '2026-08-17', paymentConfigOverride: null, isPublic: true, createdAt: '2026-08-01T00:00:00Z', updatedAt: '2026-08-01T00:00:00Z', totalIncome: 600_000, totalExpense: 100_000, balance: 500_000 },
      { id: 'activity-b', kind: 'activity', title: 'Kegiatan B', slug: 'kegiatan-b', description: 'Kegiatan kedua', targetAmount: null, deadline: null, paymentConfigOverride: null, isPublic: false, createdAt: '2026-08-02T00:00:00Z', updatedAt: '2026-08-02T00:00:00Z', totalIncome: 0, totalExpense: 0, balance: 0 },
    ],
    transactions: [
      { id: 'transaction-a', activityId: 'activity-a', direction: 'income', amount: 600_000, description: 'Donasi Warga', publicSourceCategory: 'Donasi Warga', receiptMediaId: null, isReceiptPublic: false, internalNote: null, transactionAt: '2026-08-10T08:00:00Z', createdAt: '2026-08-10T08:00:00Z', updatedAt: '2026-08-10T08:00:00Z' },
      { id: 'transaction-b', activityId: 'activity-a', direction: 'expense', amount: 100_000, description: 'Konsumsi', publicSourceCategory: null, receiptMediaId: null, isReceiptPublic: false, internalNote: 'Rapat pengurus', transactionAt: '2026-08-10T09:00:00Z', createdAt: '2026-08-10T09:00:00Z', updatedAt: '2026-08-10T09:00:00Z' },
    ],
  }
  const service: FundsDataService = {
    loadSnapshot: vi.fn(async () => snapshot),
    createActivity: vi.fn(async () => undefined),
    updateActivity: vi.fn(async () => undefined),
    softDeleteActivity: vi.fn(async () => undefined),
    createTransaction: vi.fn(async () => undefined),
    updateTransaction: vi.fn(async () => undefined),
    softDeleteTransaction: vi.fn(async () => undefined),
    transferBalance: vi.fn(async () => undefined),
  }
  return { service, snapshot }
}

describe('FundsAdminPage', () => {
  beforeEach(() => {
    auth.permissions = new Set(['funds.view', 'funds.create', 'funds.update', 'funds.delete'])
    exportCsv.mockReset()
  })

  it('renders separate activity balances and the selected transaction feed', async () => {
    const { service } = createFixture()
    render(<FundsAdminPage service={service} />)

    expect(await screen.findByText('Riwayat transaksi')).toBeInTheDocument()
    expect(screen.getAllByText('Donasi Warga').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/500\.000/).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Kegiatan B/ })).toBeInTheDocument()
  })

  it('uses a review step before creating an activity', async () => {
    const { service } = createFixture()
    render(<FundsAdminPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah kegiatan' }))

    fireEvent.change(screen.getByLabelText('Nama kegiatan *'), { target: { value: 'Pengecatan Gapura' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tinjau kegiatan' }))
    expect(screen.getByRole('heading', { name: 'Periksa sebelum menyimpan' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Buat kegiatan' }))

    await waitFor(() => expect(service.createActivity).toHaveBeenCalledTimes(1))
    expect(vi.mocked(service.createActivity).mock.calls[0][0]).toMatchObject({ title: 'Pengecatan Gapura', slug: 'pengecatan-gapura', isPublic: true })
  })

  it('confirms a transaction and an atomic balance transfer', async () => {
    const { service } = createFixture()
    render(<FundsAdminPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Catat transaksi' }))
    let dialog = screen.getByRole('dialog', { name: 'Catat pemasukan / pengeluaran' })
    fireEvent.change(within(dialog).getByLabelText('Nominal *'), { target: { value: '250000' } })
    fireEvent.change(within(dialog).getByLabelText('Deskripsi publik *'), { target: { value: 'Sponsor lingkungan' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau transaksi' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Catat transaksi' }))
    await waitFor(() => expect(service.createTransaction).toHaveBeenCalledTimes(1))
    await waitFor(() => {
      expect(dialog).not.toBeInTheDocument()
      expect(document.body).not.toHaveStyle({ overflow: 'hidden' })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Pindahkan saldo' }))
    dialog = screen.getByRole('dialog', { name: 'Pindahkan saldo kegiatan' })
    fireEvent.change(within(dialog).getByLabelText('Nominal *'), { target: { value: '100000' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau transfer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ya, pindahkan saldo' }))
    await waitFor(() => expect(service.transferBalance).toHaveBeenCalledWith(expect.objectContaining({ sourceActivityId: 'activity-a', destination: { kind: 'activity', activityId: 'activity-b' }, amount: 100_000 })))
  })

  it('offers Kas Umum Publik as an atomic transfer destination', async () => {
    const { service } = createFixture()
    render(<FundsAdminPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Pindahkan saldo' }))

    const dialog = screen.getByRole('dialog', { name: 'Pindahkan saldo kegiatan' })
    fireEvent.change(within(dialog).getByLabelText('Tujuan saldo *'), { target: { value: 'general_public' } })
    fireEvent.change(within(dialog).getByLabelText('Nominal *'), { target: { value: '200000' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau transfer' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, pindahkan saldo' }))

    await waitFor(() => expect(service.transferBalance).toHaveBeenCalledWith(expect.objectContaining({
      sourceActivityId: 'activity-a',
      destination: { kind: 'general_public' },
      amount: 200_000,
    })))
  })

  it('requires destructive confirmation and hides mutations for view-only access', async () => {
    const { service } = createFixture()
    const { unmount } = render(<FundsAdminPage service={service} />)
    expect(await screen.findByLabelText('Hapus Kegiatan A')).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Kegiatan B/ }))
    fireEvent.click(screen.getByLabelText('Hapus Kegiatan B'))
    const alert = screen.getByRole('alertdialog', { name: 'Pindahkan ke Trash?' })
    expect(service.softDeleteActivity).not.toHaveBeenCalled()
    fireEvent.click(within(alert).getByRole('button', { name: /Pindahkan ke Trash/ }))
    await waitFor(() => expect(service.softDeleteActivity).toHaveBeenCalledWith('activity-b'))

    unmount()
    auth.permissions = new Set(['funds.view'])
    render(<FundsAdminPage service={service} />)
    await screen.findByText('Riwayat transaksi')
    expect(screen.queryByRole('button', { name: 'Tambah kegiatan' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Catat transaksi' })).not.toBeInTheDocument()
    expect(screen.getByText(/Akses hanya lihat/)).toBeInTheDocument()
  })

  it('filters and exports selected transactions as a bulk action', async () => {
    const { service } = createFixture()
    render(<FundsAdminPage service={service} />)
    await screen.findByText('Riwayat transaksi')

    fireEvent.change(screen.getByLabelText('Filter arah transaksi'), { target: { value: 'expense' } })
    expect(screen.queryByText('Donasi Warga')).not.toBeInTheDocument()
    expect(screen.getByText('Konsumsi')).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Pilih semua hasil transaksi'))
    expect(screen.getByText('1 dipilih')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV terpilih' }))

    expect(exportCsv).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'transaction-b', direction: 'expense' }),
    ], 'Kegiatan A')
  })

  it('paginates long transaction histories', async () => {
    const { service, snapshot } = createFixture()
    snapshot.transactions = Array.from({ length: 9 }, (_, index) => ({
      id: `transaction-${index + 1}`,
      activityId: 'activity-a',
      direction: index % 2 === 0 ? 'income' as const : 'expense' as const,
      amount: (index + 1) * 10_000,
      description: `Transaksi ${index + 1}`,
      publicSourceCategory: null,
      receiptMediaId: null,
      isReceiptPublic: false,
      internalNote: null,
      transactionAt: `2026-08-${String(index + 1).padStart(2, '0')}T08:00:00Z`,
      createdAt: `2026-08-${String(index + 1).padStart(2, '0')}T08:00:00Z`,
      updatedAt: `2026-08-${String(index + 1).padStart(2, '0')}T08:00:00Z`,
    }))
    render(<FundsAdminPage service={service} />)

    expect(await screen.findByText('Halaman 1 dari 2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Halaman transaksi berikutnya' }))
    expect(screen.getByText('Halaman 2 dari 2')).toBeInTheDocument()
  })
})
