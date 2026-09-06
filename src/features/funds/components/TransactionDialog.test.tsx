import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { MediaAsset } from '../../media/types'
import type { FundActivity, FundTransaction } from '../types'
import { TransactionDialog } from './TransactionDialog'

const mediaLibrary = vi.hoisted(() => ({ loadLibrary: vi.fn(async () => [] as MediaAsset[]) }))
vi.mock('../../media/mediaService', () => ({ mediaService: mediaLibrary }))

const activities: FundActivity[] = [
  {
    id: 'activity-a',
    kind: 'activity',
    title: 'Kegiatan A',
    slug: 'kegiatan-a',
    description: '',
    targetAmount: null,
    deadline: null,
    paymentConfigOverride: null,
    isPublic: true,
    createdAt: '2026-08-01T00:00:00Z',
    updatedAt: '2026-08-01T00:00:00Z',
    totalIncome: 500_000,
    totalExpense: 0,
    balance: 500_000,
  },
  {
    id: 'activity-b',
    kind: 'activity',
    title: 'Kegiatan B',
    slug: 'kegiatan-b',
    description: '',
    targetAmount: null,
    deadline: null,
    paymentConfigOverride: null,
    isPublic: false,
    createdAt: '2026-08-02T00:00:00Z',
    updatedAt: '2026-08-02T00:00:00Z',
    totalIncome: 0,
    totalExpense: 0,
    balance: 0,
  },
]

const receiptMedia: MediaAsset = {
  id: 'receipt-a',
  storageBucket: 'dconnect-public',
  storagePath: 'funds/receipt-a/large.webp',
  variantPaths: { thumbnail: 'funds/receipt-a/thumbnail.webp', medium: 'funds/receipt-a/medium.webp', large: 'funds/receipt-a/large.webp' },
  urls: { thumbnail: 'https://example.test/receipt-thumb.webp', medium: 'https://example.test/receipt-medium.webp', large: 'https://example.test/receipt-large.webp' },
  mimeType: 'image/webp',
  width: 1200,
  height: 900,
  fileSize: 420_000,
  sourceFileSize: 1_000_000,
  originalFilename: 'kwitansi-agustus.webp',
  caption: 'Kwitansi Agustus',
  altText: 'Kwitansi Agustus',
  sourceModule: 'funds',
  isPublic: false,
  uploadedBy: 'user-1',
  uploadedAt: '2026-08-10T08:00:00Z',
  updatedAt: '2026-08-10T08:00:00Z',
  referenceCount: 0,
}

function transaction(overrides: Partial<FundTransaction> = {}): FundTransaction {
  return {
    id: 'transaction-a',
    activityId: 'activity-a',
    direction: 'income',
    amount: 100_000,
    description: 'Donasi warga',
    publicSourceCategory: 'Donasi Warga',
    receiptMediaId: null,
    isReceiptPublic: false,
    internalNote: null,
    transactionAt: '2026-08-10T08:00:00Z',
    createdAt: '2026-08-10T08:00:00Z',
    updatedAt: '2026-08-10T08:00:00Z',
    ...overrides,
  }
}

describe('TransactionDialog', () => {
  it('locks the original activity while editing and submits its unchanged id', async () => {
    const onClose = vi.fn()
    const onSubmit = vi.fn(async () => true)
    render(<TransactionDialog activities={activities} onClose={onClose} onSubmit={onSubmit} saving={false} transaction={transaction()} />)

    const dialog = screen.getByRole('dialog', { name: 'Donasi warga' })
    const activitySelect = within(dialog).getByRole('combobox', { name: 'Kegiatan *' })
    expect(activitySelect).toBeDisabled()
    expect(activitySelect).toHaveValue('activity-a')
    expect(within(dialog).getByText(/Kegiatan asal terkunci saat koreksi/)).toBeInTheDocument()

    fireEvent.change(activitySelect, { target: { value: 'activity-b' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau transaksi' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan koreksi' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ activityId: 'activity-a' })))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('summarizes the receipt and its public or internal visibility before confirmation', async () => {
    mediaLibrary.loadLibrary.mockResolvedValueOnce([receiptMedia])
    render(<TransactionDialog
      activities={activities}
      onClose={vi.fn()}
      onSubmit={vi.fn(async () => true)}
      saving={false}
      transaction={transaction({ receiptMediaId: 'receipt-a', isReceiptPublic: true })}
    />)

    const dialog = screen.getByRole('dialog', { name: 'Donasi warga' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau transaksi' }))
    expect(await within(dialog).findByText('Kwitansi Agustus')).toBeInTheDocument()
    expect(within(dialog).getByRole('img', { name: 'Kwitansi Agustus' })).toHaveAttribute('src', receiptMedia.urls.thumbnail)
    expect(within(dialog).getByText('Publik')).toBeInTheDocument()
    expect(within(dialog).getByText(/dapat tampil di halaman publik karena kegiatan juga publik/)).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Kembali mengedit' }))
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Tampilkan bukti transaksi ke publik/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau transaksi' }))
    expect(within(dialog).getByText('Internal')).toBeInTheDocument()
    expect(within(dialog).getByText('Bukti hanya tersedia untuk pengurus.')).toBeInTheDocument()
  })

  it('explains that a public receipt remains internal while its activity is private', async () => {
    mediaLibrary.loadLibrary.mockResolvedValueOnce([receiptMedia])
    render(<TransactionDialog
      activities={activities}
      onClose={vi.fn()}
      onSubmit={vi.fn(async () => true)}
      saving={false}
      transaction={transaction({ activityId: 'activity-b', receiptMediaId: 'receipt-a', isReceiptPublic: true })}
    />)

    const dialog = screen.getByRole('dialog', { name: 'Donasi warga' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau transaksi' }))
    await within(dialog).findByText('Kwitansi Agustus')
    expect(within(dialog).getByText('Internal')).toBeInTheDocument()
    expect(within(dialog).getByText('Bukti ditandai publik, tetapi kegiatan masih internal.')).toBeInTheDocument()
  })

  it('states clearly when no receipt will be published', () => {
    render(<TransactionDialog activities={activities} onClose={vi.fn()} onSubmit={vi.fn(async () => true)} saving={false} transaction={null} />)

    const dialog = screen.getByRole('dialog', { name: 'Catat pemasukan / pengeluaran' })
    fireEvent.change(within(dialog).getByLabelText('Nominal *'), { target: { value: '50000' } })
    fireEvent.change(within(dialog).getByLabelText('Deskripsi publik *'), { target: { value: 'Donasi umum' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau transaksi' }))

    expect(within(dialog).getByText('Tanpa media bukti')).toBeInTheDocument()
    expect(within(dialog).getByText('Internal')).toBeInTheDocument()
    expect(within(dialog).getByText('Tidak ada bukti yang akan ditampilkan ke publik.')).toBeInTheDocument()
  })
})
