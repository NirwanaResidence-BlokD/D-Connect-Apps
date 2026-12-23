import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { currentPeriod } from '../../features/dues/duesDomain'
import type { DuesDataService, DuesSnapshot } from '../../features/dues/types'
import { DuesPage } from './DuesPage'

const authState = vi.hoisted(() => ({ permissions: ['dues.manage', 'dues.export'] }))

vi.mock('../../features/auth/AuthProvider', () => ({
  useAuth: () => ({
    can: (permission?: string) => !permission || authState.permissions.includes(permission),
    roles: [{ key: 'korling', name: 'Korling' }],
    user: { email: 'korling@example.com' },
    isDemo: false,
  }),
}))

function createFixture() {
  const period = currentPeriod()
  const snapshot: DuesSnapshot = {
    categories: [
      { id: 'cash', type: 'monthly_cash', name: 'Kas Bulanan', defaultAmount: 30_000, activeFrom: period, isActive: true },
      { id: 'waste', type: 'waste', name: 'Iuran Sampah', defaultAmount: 25_000, activeFrom: period, isActive: true },
    ],
    rates: [{ id: 'rate', categoryId: 'cash', period, amount: 30_000 }],
    houses: [
      { id: 'd1', houseNumber: 'D1', status: 'occupied', participatesWasteFee: true },
      { id: 'd12', houseNumber: 'D12', status: 'occupied', participatesWasteFee: false },
    ],
    contacts: [{ houseId: 'd12', headName: 'Budi', whatsapp: '081234567890' }],
    payments: [{ id: 'paid', houseId: 'd1', categoryId: 'cash', period, amount: 30_000, paidAt: new Date().toISOString(), paymentMethod: 'cash', note: null, batchId: null }],
  }
  const service: DuesDataService = {
    loadSnapshot: vi.fn(async () => snapshot),
    markPaid: vi.fn(async () => undefined),
    markPaidBulk: vi.fn(async () => undefined),
    correctPayment: vi.fn(async () => undefined),
    setPeriodRate: vi.fn(async () => undefined),
  }
  return { period, service }
}

describe('DuesPage', () => {
  afterEach(() => { vi.useRealTimers() })
  beforeEach(() => {
    // Exercise a two-month window that does not cross the tariff cutover.
    vi.useFakeTimers({toFake:['Date']})
    vi.setSystemTime(new Date('2026-11-15T08:00:00Z'))
    authState.permissions = ['dues.manage', 'dues.export']
  })

  it('renders the overview, cash arrears, and manual WhatsApp shortcut', async () => {
    const { service } = createFixture()
    render(<DuesPage service={service} />)

    expect(await screen.findByText('Checklist pembayaran')).toBeInTheDocument()
    expect(screen.getByText('Tunggakan Kas Bulanan')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /WhatsApp/i })).toHaveAttribute('href', expect.stringContaining('wa.me/6281234567890'))
    expect(screen.getByRole('button', { name: 'Excel' })).toBeInTheDocument()
  })

  it('selects mandatory monthly cash first even when categories arrive in another order', async () => {
    const { service } = createFixture()
    const snapshot = await service.loadSnapshot()
    vi.mocked(service.loadSnapshot).mockResolvedValue({
      ...snapshot,
      categories: [...snapshot.categories].reverse(),
    })

    render(<DuesPage service={service} />)

    expect(await screen.findByRole('button', { name: 'Jenis iuran' })).toHaveTextContent('Kas Bulanan')
    expect(screen.getByText('Tunggakan Kas Bulanan')).toBeInTheDocument()
  })

  it('records multiple periods with the chosen transfer method', async () => {
    const { service } = createFixture()
    render(<DuesPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Tandai lunas' }))

    const dialog = screen.getByRole('dialog', { name: /Rumah D12/i })
    const availablePeriods = within(dialog).getAllByRole('checkbox').filter((input) => !input.hasAttribute('disabled'))
    fireEvent.click(availablePeriods[1])
    fireEvent.change(within(dialog).getByLabelText('Metode pembayaran'), { target: { value: 'transfer' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau pembayaran' }))
    expect(within(dialog).getByRole('heading', { name: 'Tandai D12 lunas?' })).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, simpan pembayaran' }))

    await waitFor(() => expect(service.markPaid).toHaveBeenCalledTimes(1))
    expect(vi.mocked(service.markPaid).mock.calls[0][0]).toMatchObject({
      houseId: 'd12',
      categoryId: 'cash',
      paymentMethod: 'transfer',
    })
    expect(vi.mocked(service.markPaid).mock.calls[0][0].periods).toHaveLength(2)
  })

  it('moves focus into the payment dialog, closes with Escape, and restores focus', async () => {
    const { service } = createFixture()
    render(<DuesPage service={service} />)
    const trigger = await screen.findByRole('button', { name: 'Tandai lunas' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: /Rumah D12/i })
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
    fireEvent.keyDown(document, { key: 'Escape' })

    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Rumah D12/i })).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })

  it('confirms one atomic payment operation for selected unpaid houses', async () => {
    const { period, service } = createFixture()
    const snapshot = await service.loadSnapshot()
    vi.mocked(service.loadSnapshot).mockResolvedValue({
      ...snapshot,
      houses: [...snapshot.houses, { id: 'd2', houseNumber: 'D2', status: 'occupied', participatesWasteFee: true }],
    })
    render(<DuesPage service={service} />)

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Pilih semua rumah yang belum lunas pada halaman ini' }))
    fireEvent.click(screen.getByRole('button', { name: /Tandai lunas bersama/i }))
    const dialog = screen.getByRole('alertdialog', { name: 'Tandai 2 rumah lunas?' })
    fireEvent.change(within(dialog).getByLabelText('Metode pembayaran massal'), { target: { value: 'transfer' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, tandai 2 rumah lunas' }))

    await waitFor(() => expect(service.markPaidBulk).toHaveBeenCalledWith(expect.objectContaining({
      houseIds: expect.arrayContaining(['d12', 'd2']),
      categoryId: 'cash',
      period,
      paymentMethod: 'transfer',
    })))
  })

  it('requires confirmation before correcting a paid record', async () => {
    const { service } = createFixture()
    render(<DuesPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Koreksi' }))

    expect(screen.getByText('Batalkan status lunas?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ya, batalkan lunas' }))
    await waitFor(() => expect(service.correctPayment).toHaveBeenCalledWith('paid'))
  })

  it('sorts unpaid houses first and paginates the current result set', async () => {
    const { service } = createFixture()
    const snapshot = await service.loadSnapshot()
    vi.mocked(service.loadSnapshot).mockResolvedValue({
      ...snapshot,
      houses: [
        ...snapshot.houses,
        ...Array.from({ length: 10 }, (_, index) => ({
          id: `d${index + 2}`,
          houseNumber: `D${index + 2}`,
          status: 'occupied' as const,
          participatesWasteFee: true,
        })),
      ],
    })
    render(<DuesPage service={service} />)
    await screen.findByText('Checklist pembayaran')

    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(11)
    fireEvent.change(screen.getByRole('combobox', { name: 'Urutkan daftar iuran' }), { target: { value: 'unpaid_first' } })
    expect(within(table).queryByText(/^D1$/)).not.toBeInTheDocument()
    expect(screen.getByText('Halaman 1 dari 2 - 12 rumah')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Halaman iuran berikutnya' }))
    expect(within(table).getByText('D1')).toBeInTheDocument()
    expect(within(table).getByText('D12')).toBeInTheDocument()
    expect(screen.getByText('Halaman 2 dari 2 - 12 rumah')).toBeInTheDocument()
  })

  it('confirms a rate from an effective period without editing old payments', async () => {
    const { period, service } = createFixture()
    render(<DuesPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Atur nominal' }))
    const dialog = screen.getByRole('dialog', { name: 'Kas Bulanan' })
    fireEvent.change(within(dialog).getByLabelText('Nominal per bulan'), { target: { value: '35000' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau nominal' }))
    expect(within(dialog).getByRole('heading', { name: 'Terapkan nominal baru?' })).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, terapkan nominal' }))

    await waitFor(() => expect(service.setPeriodRate).toHaveBeenCalledWith({
      categoryId: 'cash',
      period,
      amount: 35_000,
    }))
  })

  it('hides mutation and export actions without their permissions', async () => {
    authState.permissions = []
    const { service } = createFixture()
    render(<DuesPage service={service} />)
    await screen.findByText('Checklist pembayaran')

    expect(screen.queryByRole('button', { name: 'Tandai lunas' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Koreksi' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Excel' })).not.toBeInTheDocument()
    expect(screen.getByText(/dues.manage/)).toBeInTheDocument()
  })
})
