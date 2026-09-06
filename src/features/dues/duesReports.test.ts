import { describe, expect, it } from 'vitest'
import { buildDuesReport, buildDuesReportHtml } from './duesReports'
import type { DuesSnapshot } from './types'

const snapshot: DuesSnapshot = {
  categories: [
    { id: 'cash', type: 'monthly_cash', name: 'Kas Bulanan', defaultAmount: 30_000, activeFrom: '2026-07-01', isActive: true },
    { id: 'waste', type: 'waste', name: 'Iuran Sampah', defaultAmount: 25_000, activeFrom: '2026-07-01', isActive: true },
  ],
  rates: [],
  houses: [
    { id: 'd1', houseNumber: 'D1', status: 'occupied', participatesWasteFee: true },
    { id: 'd2', houseNumber: 'D2', status: 'occupied', participatesWasteFee: false },
  ],
  contacts: [],
  payments: [
    { id: 'p1', houseId: 'd1', categoryId: 'cash', period: '2026-08-01', amount: 30_000, paidAt: '2026-08-02T10:00:00+07:00', paymentMethod: 'cash', note: null, batchId: null },
    { id: 'p2', houseId: 'd1', categoryId: 'waste', period: '2026-08-01', amount: 25_000, paidAt: '2026-08-02T10:00:00+07:00', paymentMethod: 'transfer', note: null, batchId: null },
  ],
}

describe('dues reports', () => {
  it('builds an unpaid cash report without calling waste payments arrears', () => {
    const report = buildDuesReport(snapshot, { type: 'cash_unpaid', period: '2026-08-01' })
    expect(report.rows).toHaveLength(1)
    expect(report.rows[0][0]).toBe('D2')
    expect(report.rows[0][3]).toBe('Belum Bayar')
  })

  it('builds one-house and all-period payment histories', () => {
    expect(buildDuesReport(snapshot, { type: 'house_history', period: '2026-08-01', houseId: 'd1' }).rows).toHaveLength(2)
    expect(buildDuesReport(snapshot, { type: 'all_periods', period: '2026-08-01' }).rows).toHaveLength(2)
  })

  it('uses neutral wording for unpaid waste rows', () => {
    const report = buildDuesReport(snapshot, { type: 'waste_monthly', period: '2026-08-01' })
    expect(report.rows.some((row) => row.includes('Tunggakan'))).toBe(false)
    expect(report.rows[0][3]).toBe('Lunas')
  })

  it('prints the neighborhood identity and administrator name in PDF HTML', () => {
    const report = buildDuesReport(snapshot, { type: 'cash_monthly', period: '2026-08-01' })
    const html = buildDuesReportHtml(report, 'Azriel Akbar Firmansyah', 'https://d-connect.test')

    expect(html).toContain('D-Connect &middot; Nirwana Residence Blok D')
    expect(html).toContain('oleh Azriel Akbar Firmansyah melalui D-Connect')
  })
})
