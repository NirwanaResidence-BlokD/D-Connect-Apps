import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePublicDues } from '../../features/dues/usePublicDues'
import { DataWargaPage } from './DataWargaPage'

vi.mock('../../features/dues/usePublicDues', () => ({ usePublicDues: vi.fn() }))

describe('DataWargaPage', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-05T03:00:00.000Z'))
    vi.mocked(usePublicDues).mockReturnValue({
      rows: [
        { houseNumber: 'D1', period: '2026-08-01', wasteEligible: true, cashPaid: false, wastePaid: true, cashTotal: 0, wasteTotal: 25000 },
        { houseNumber: 'D1', period: '2026-09-01', wasteEligible: true, cashPaid: true, wastePaid: false, cashTotal: 30000, wasteTotal: 0 },
        { houseNumber: 'D14', period: '2026-09-01', wasteEligible: false, cashPaid: false, wastePaid: false, cashTotal: 30000, wasteTotal: 0 },
        { houseNumber: 'D1', period: '2026-10-01', wasteEligible: true, cashPaid: false, wastePaid: false, cashTotal: 0, wasteTotal: 0 },
      ],
      status: 'ready',
      error: null,
      loadedAt: '2026-09-05T03:00:00.000Z',
      reload: vi.fn(),
    })
  })

  afterEach(() => vi.useRealTimers())

  it('shows only house numbers and both monthly payment statuses', () => {
    render(<MemoryRouter><DataWargaPage /></MemoryRouter>)

    expect(screen.getByRole('heading', { name: 'Cek pembayaran kas warga Blok D' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'September 2026' })).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByRole('rowheader', { name: 'D1' })).toBeInTheDocument()
    expect(within(table).getByRole('rowheader', { name: 'D14' })).toBeInTheDocument()
    expect(within(table).queryByText('D13')).not.toBeInTheDocument()
    expect(within(table).getAllByText('Sudah bayar')).toHaveLength(1)
    expect(within(table).getAllByText('Belum bayar')).toHaveLength(2)
    expect(within(table).getByText('Tidak ikut')).toBeInTheDocument()
    const totalRow = within(table).getByRole('row', { name: /Total pembayaran/ })
    expect(within(totalRow).getByText(/Rp\s*30\.000/)).toBeInTheDocument()
    expect(within(totalRow).getByText(/Rp\s*0/)).toBeInTheDocument()
  })

  it('offers the previous, current, and next WIB month with their year', () => {
    render(<MemoryRouter><DataWargaPage /></MemoryRouter>)

    const period = screen.getByRole('combobox', { name: 'Pilih bulan pembayaran' })
    expect(within(period).getByRole('option', { name: 'Agustus 2026' })).toBeInTheDocument()
    expect(within(period).getByRole('option', { name: 'September 2026' })).toBeInTheDocument()
    expect(within(period).getByRole('option', { name: 'Oktober 2026' })).toBeInTheDocument()

    fireEvent.change(period, { target: { value: '2026-08-01' } })
    expect(screen.getByRole('heading', { name: 'Agustus 2026' })).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByRole('rowheader', { name: 'D1' })).toBeInTheDocument()
    expect(within(screen.getByRole('table')).queryByRole('rowheader', { name: 'D14' })).not.toBeInTheDocument()
    const augustTotal = within(screen.getByRole('table')).getByRole('row', { name: /Total pembayaran/ })
    expect(within(augustTotal).getByText(/Rp\s*0/)).toBeInTheDocument()
    expect(within(augustTotal).getByText(/Rp\s*25\.000/)).toBeInTheDocument()
  })
})
