import { describe, expect, it } from 'vitest'
import {
  buildDuesRows,
  buildPaymentPeriodOptions,
  getApplicableRate,
  summarizeDues,
} from './duesDomain'
import { buildDuesSpreadsheetXml, buildWhatsappReminder, normalizeWhatsappNumber } from './duesExport'
import type { DuesCategory, DuesSnapshot } from './types'

const cash: DuesCategory = {
  id: 'cash',
  type: 'monthly_cash',
  name: 'Kas Bulanan',
  defaultAmount: 30_000,
  activeFrom: '2026-08-01',
  isActive: true,
}

const waste: DuesCategory = {
  id: 'waste',
  type: 'waste',
  name: 'Iuran Sampah',
  defaultAmount: 25_000,
  activeFrom: '2026-08-01',
  isActive: true,
}

const snapshot: DuesSnapshot = {
  categories: [cash, waste],
  rates: [
    { id: 'rate-aug', categoryId: 'cash', period: '2026-08-01', amount: 30_000 },
    { id: 'rate-oct', categoryId: 'cash', period: '2026-10-01', amount: 35_000 },
  ],
  houses: [
    { id: 'd1', houseNumber: 'D1', status: 'occupied', participatesWasteFee: true },
    { id: 'd12', houseNumber: 'D12', status: 'rented', participatesWasteFee: false },
  ],
  contacts: [],
  payments: [{
    id: 'payment-aug',
    houseId: 'd1',
    categoryId: 'cash',
    period: '2026-08-01',
    amount: 30_000,
    paidAt: '2026-08-05T10:00:00.000Z',
    paymentMethod: 'cash',
    note: null,
    batchId: null,
  }],
}

describe('dues domain', () => {
  it('uses the latest rate effective for a period without changing old periods', () => {
    expect(getApplicableRate(cash, snapshot.rates, '2026-09-01')).toBe(30_000)
    expect(getApplicableRate(cash, snapshot.rates, '2026-10-01')).toBe(35_000)
  })

  it('calculates mandatory cash arrears with historical rate changes', () => {
    const rows = buildDuesRows(snapshot, cash, '2026-10-01', '2026-10-01')
    const d1 = rows.find((row) => row.house.id === 'd1')
    expect(d1).toMatchObject({ arrearsMonths: 2, arrearsAmount: 65_000 })
    expect(summarizeDues(rows, cash).arrearsAmount).toBe(160_000)

    const futureRows = buildDuesRows(snapshot, cash, '2026-12-01', '2026-09-01')
    expect(futureRows.find((row) => row.house.id === 'd1')).toMatchObject({ arrearsMonths: 1, arrearsAmount: 30_000 })
  })

  it('only includes waste participants and never reports waste arrears', () => {
    const rows = buildDuesRows(snapshot, waste, '2026-10-01')
    expect(rows.map((row) => row.house.houseNumber)).toEqual(['D1'])
    expect(summarizeDues(rows, waste)).toMatchObject({ unpaidHouses: 0, arrearsAmount: 0 })
    expect(buildDuesSpreadsheetXml(rows, waste, '2026-10-01')).not.toContain('Tunggakan')
  })

  it('disables already-paid months in a multi-period payment window', () => {
    const options = buildPaymentPeriodOptions(snapshot, cash, 'd1', '2026-09-01')
    expect(options.find((option) => option.period === '2026-08-01')?.isPaid).toBe(true)
    expect(options.find((option) => option.period === '2026-09-01')?.isPaid).toBe(false)
  })

  it('does not create obligations before a category becomes active', () => {
    expect(buildDuesRows(snapshot, cash, '2026-07-01')).toEqual([])
  })

  it('builds a formal manual WhatsApp reminder with an Indonesian number', () => {
    expect(normalizeWhatsappNumber('0812-3456-7890')).toBe('6281234567890')
    const url = buildWhatsappReminder({ houseId: 'd1', headName: 'Budi', whatsapp: '081234567890' }, '2026-08-01')
    expect(url).toContain('https://wa.me/6281234567890')
    expect(decodeURIComponent(url ?? '')).toContain('masih tercatat belum lunas')
  })
})
