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

describe('January 2027 cutover', () => {
  const jan = '2027-01-01'
  const feb = '2027-02-01'
  const approved = {...snapshot, combinedExemptIds:['d12'], rates:[...snapshot.rates,{id:'jan',period:jan,categoryId:'cash',amount:51000}]}
  it('preserves old history and leaves pending periods unbilled', () => {
    expect(buildDuesRows(approved,cash,'2026-12-01',feb)).toEqual(buildDuesRows(snapshot,cash,'2026-12-01',feb))
    expect(buildDuesRows(snapshot,cash,jan,feb)[0]).toMatchObject({restriction:'Menunggu rapat',arrearsAmount:0})
    expect(buildDuesRows(approved,waste,jan)).toEqual([])
    expect(buildPaymentPeriodOptions(snapshot,cash,'d1','2026-12-01').some(p=>p.period>=jan)).toBe(false)
    expect(buildPaymentPeriodOptions(snapshot,cash,'d1',jan)).toEqual([])
  })
  it('starts with zero carried debt and excludes exempt houses from arrears and payment', () => {
    expect(buildDuesRows(approved,cash,jan,jan)[0].arrearsAmount).toBe(0)
    const rows = buildDuesRows(approved,cash,feb,feb)
    expect(rows[0]).toMatchObject({arrearsAmount:51000,arrearsMonths:1})
    expect(rows[1]).toMatchObject({restriction:'Bebas iuran',arrearsAmount:0,expectedAmount:0})
    expect(summarizeDues(rows,cash)).toMatchObject({eligibleHouses:1,unpaidHouses:1})
    expect(buildPaymentPeriodOptions(approved,cash,'d12',jan)).toEqual([])
  })
  it('counts prepaid waste once alongside cash without editing the original rows', () => {
    const prepaid = {...snapshot.payments[0],period:jan,amount:30000}
    const payments = [prepaid,{...prepaid,id:'waste-paid',categoryId:'waste',amount:25000}]
    const rows = buildDuesRows({...snapshot,payments},cash,jan,jan)
    expect(summarizeDues(rows,cash).recordedAmount).toBe(55000)
    expect(rows[0].payment?.amount).toBe(30000)
    expect(rows[0].restriction).toBe('Menunggu rapat')
  })
  it('retains the amount of an advance and never bills the same period again', () => {
    const data = {...approved,payments:[{...snapshot.payments[0],period:jan}]}
    expect(buildDuesRows(data,cash,feb,feb)[0].arrearsAmount).toBe(0)
    expect(buildPaymentPeriodOptions(data,cash,'d1',jan)[0].isPaid).toBe(true)
    expect(buildDuesRows(data,cash,jan,feb)[0].payment?.amount).toBe(snapshot.payments[0].amount)
  })
})
