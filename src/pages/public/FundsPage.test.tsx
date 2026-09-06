import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  PublicFundActivity,
  PublicFundTransaction,
} from '../../features/funds/publicFundsService'
import type { PublicSiteConfiguration } from '../../features/settings-cms/types'
import { FundsPage } from './FundsPage'

const hookState = vi.hoisted(() => ({
  funds: [] as PublicFundActivity[],
  fund: null as PublicFundActivity | null,
  transactions: [] as PublicFundTransaction[],
  status: 'ready' as 'loading' | 'ready' | 'error',
  error: null as string | null,
  reload: vi.fn(),
}))

const settingsState = vi.hoisted(() => ({ configuration: null as PublicSiteConfiguration | null }))
const mediaState = vi.hoisted(() => ({ getPublicMedia: vi.fn() }))

vi.mock('../../features/funds/usePublicFunds', () => ({
  usePublicFunds: () => hookState,
}))

vi.mock('../../features/settings-cms/useSettingsCms', () => ({
  usePublicSiteConfiguration: () => ({ configuration: settingsState.configuration }),
}))

vi.mock('../../features/media/publicMediaService', () => ({
  getPublicMedia: mediaState.getPublicMedia,
}))

function activity(index = 1, overrides: Partial<PublicFundActivity> = {}): PublicFundActivity {
  return {
    id: `fund-${index}`,
    kind: 'activity',
    title: `Kegiatan Warga ${index}`,
    slug: `kegiatan-warga-${index}`,
    description: `Keterangan kegiatan warga ${index}.`,
    targetAmount: 5_000_000,
    deadline: '2026-08-17',
    totalIncome: 3_500_000,
    totalExpense: 750_000,
    balance: 2_750_000,
    paymentConfig: {},
    createdAt: '2026-08-01T08:00:00Z',
    updatedAt: '2026-08-10T08:00:00Z',
    ...overrides,
  }
}

function transaction(
  index: number,
  overrides: Partial<PublicFundTransaction> = {},
): PublicFundTransaction {
  return {
    id: `transaction-${index}`,
    fundActivityId: 'fund-1',
    direction: 'income',
    amount: 500_000,
    description: 'Keterangan internal pemasukan',
    publicSourceCategory: 'Donasi warga',
    receiptMediaId: null,
    transactionAt: '2026-08-10T03:42:00Z',
    createdAt: '2026-08-10T03:42:00Z',
    updatedAt: '2026-08-10T03:42:00Z',
    ...overrides,
  }
}

function renderFunds(path = '/transparansi-dana', detail = false) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/transparansi-dana" element={<FundsPage />} />
        <Route path="/transparansi-dana/:slug" element={<FundsPage detail={detail} />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('public FundsPage', () => {
  beforeEach(() => {
    hookState.funds = []
    hookState.fund = null
    hookState.transactions = []
    hookState.status = 'ready'
    hookState.error = null
    hookState.reload.mockReset()
    settingsState.configuration = null
    mediaState.getPublicMedia.mockReset()
  })

  it('lists every public fund with its summary and detail link', () => {
    hookState.funds = [activity(1), activity(2, { targetAmount: null, deadline: null })]
    renderFunds()

    expect(screen.getByRole('heading', { name: 'Kegiatan Warga 1' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Kegiatan Warga 2' })).toBeInTheDocument()
    expect(screen.getAllByText(/Rp\s?2\.750\.000/)).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: /Lihat rincian/ })[0]).toHaveAttribute(
      'href',
      '/transparansi-dana/kegiatan-warga-1',
    )
    expect(screen.getByText('Tanpa batas waktu')).toBeInTheDocument()
  })

  it('renders detail transactions without exposing an income description that may identify a donor', () => {
    hookState.fund = activity(1, {
      paymentConfig: {
        dana: { number: '0812-0000-1111', name: 'Bendahara Blok D' },
        bank_va: { bank_name: 'Bank Warga', account_number: '123456' },
      },
    })
    hookState.transactions = [
      transaction(1, { description: 'Donasi pribadi dari Bapak Rahasia' }),
      transaction(2, {
        direction: 'expense',
        amount: 275_000,
        description: 'Pembelian konsumsi rapat',
        publicSourceCategory: null,
      }),
    ]
    renderFunds('/transparansi-dana/kegiatan-warga-1', true)

    expect(screen.getByText('Donasi warga')).toBeInTheDocument()
    expect(screen.queryByText('Donasi pribadi dari Bapak Rahasia')).not.toBeInTheDocument()
    expect(screen.getByText('Pembelian konsumsi rapat')).toBeInTheDocument()
    expect(screen.getByText(/0812-0000-1111 a\.n\. Bendahara Blok D/)).toBeInTheDocument()
    expect(screen.getByText(/123456/)).toBeInTheDocument()
    expect(screen.getByText(/Identitas penyumbang dan catatan internal tidak ditampilkan/)).toBeInTheDocument()
  })

  it('provides a copy action for configured bank account numbers', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    settingsState.configuration = {
      system: {
        defaultQris: null,
        defaultDana: { number: '', accountName: '', label: '' },
        defaultBank: { bankName: 'BCA', accountNumber: '0332174965', virtualAccount: '', accountName: 'Azriel Akbar Firmansyah', label: '' },
      },
    } as PublicSiteConfiguration
    hookState.funds = [activity()]
    renderFunds()

    const copyButton = screen.getByRole('button', { name: 'Salin nomor rekening' })
    fireEvent.click(copyButton)

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('0332174965'))
    expect(screen.getByRole('button', { name: 'nomor rekening berhasil disalin' })).toBeInTheDocument()
  })

  it('shows a WhatsApp confirmation link when a Bendahara contact is configured', () => {
    settingsState.configuration = {
      system: {
        defaultQris: null,
        defaultDana: { number: '', accountName: '', label: '' },
        defaultBank: { bankName: '', accountNumber: '', virtualAccount: '', accountName: '', label: '' },
        officialContacts: [{ roleKey: 'bendahara_1', label: 'Bendahara 1', phone: '081234567890', isActive: true, sortOrder: 0 }],
      },
    } as PublicSiteConfiguration
    hookState.funds = [activity()]
    renderFunds()

    const link = screen.getByRole('link', { name: 'Konfirmasi ke Bendahara' })
    expect(link).toHaveAttribute('href', expect.stringContaining('https://wa.me/6281234567890'))
    expect(link.getAttribute('href')).toContain(encodeURIComponent('konfirmasi pembayaran iuran'))
  })

  it('opens a QRIS lightbox and exposes a download action on the detail page', async () => {
    mediaState.getPublicMedia.mockResolvedValue({
      id: 'qris-1',
      storageBucket: 'dconnect-public',
      variantPaths: { thumbnail: 'qris-thumb', medium: 'qris-medium', large: 'qris-large' },
      altText: 'QRIS pembayaran',
      caption: null,
      width: 800,
      height: 800,
      urls: { thumbnail: 'https://cdn.example/qris-thumb.webp', medium: 'https://cdn.example/qris-medium.webp', large: 'https://cdn.example/qris-large.webp' },
    })
    hookState.fund = activity(1, { paymentConfig: { qris_media_id: 'qris-1' } })
    renderFunds('/transparansi-dana/kegiatan-warga-1', true)

    const preview = await screen.findByRole('button', { name: 'Buka QRIS dalam ukuran besar' })
    const download = screen.getByRole('link', { name: /Unduh QRIS/ })
    expect(download).toHaveAttribute('href', 'https://cdn.example/qris-large.webp')
    expect(download).toHaveAttribute('download', 'qris-kegiatan-warga-1.webp')

    fireEvent.click(preview)
    expect(screen.getByRole('dialog', { name: 'QRIS pembayaran' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'QRIS pembayaran' })).not.toBeInTheDocument())
  })

  it('copies the bank account from the detail payment panel', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    hookState.fund = activity(1, { paymentConfig: { bank_va: { bank_name: 'BCA', account_number: '0332174965', account_name: 'Bendahara Blok D' } } })
    renderFunds('/transparansi-dana/kegiatan-warga-1', true)

    fireEvent.click(screen.getByRole('button', { name: 'Salin nomor rekening' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('0332174965'))
    expect(screen.getByRole('button', { name: 'nomor rekening berhasil disalin' })).toBeInTheDocument()
  })

  it('shows loading, error with retry, and empty states', () => {
    hookState.status = 'loading'
    renderFunds()
    expect(screen.getByRole('status')).toHaveTextContent('Memuat dana kegiatan...')

    cleanup()
    hookState.status = 'error'
    hookState.error = 'Koneksi dana sedang bermasalah.'
    renderFunds()
    expect(screen.getByRole('alert')).toHaveTextContent('Koneksi dana sedang bermasalah.')
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(hookState.reload).toHaveBeenCalledTimes(1)

    cleanup()
    hookState.status = 'ready'
    hookState.error = null
    renderFunds()
    expect(screen.getByRole('heading', { name: 'Belum ada dana publik' })).toBeInTheDocument()
  })

  it('shows an empty transaction state on a valid detail page', () => {
    hookState.fund = activity()
    renderFunds('/transparansi-dana/kegiatan-warga-1', true)

    expect(screen.getByText('Belum ada transaksi yang dipublikasikan.')).toBeInTheDocument()
  })

  it('returns the public 404 page for an unknown fund slug', () => {
    renderFunds('/transparansi-dana/tidak-ada', true)

    expect(screen.getByRole('heading', { name: 'Halaman tidak ditemukan.' })).toBeInTheDocument()
  })
})
