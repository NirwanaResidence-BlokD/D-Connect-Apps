import { addMonths, format, parseISO } from 'date-fns'
import { currentPeriod, getApplicableRate } from './duesDomain'
import type { DuesDataService, DuesSnapshot } from './types'

const period = currentPeriod()
const previousPeriod = format(addMonths(parseISO(period), -1), 'yyyy-MM-dd')

let demoSnapshot: DuesSnapshot = {
  categories: [
    { id: 'demo-cash', type: 'monthly_cash', name: 'Kas Bulanan', defaultAmount: 30_000, activeFrom: previousPeriod, isActive: true },
    { id: 'demo-waste', type: 'waste', name: 'Iuran Sampah', defaultAmount: 25_000, activeFrom: previousPeriod, isActive: true },
  ],
  rates: [
    { id: 'demo-rate-cash', categoryId: 'demo-cash', period: previousPeriod, amount: 30_000 },
    { id: 'demo-rate-waste', categoryId: 'demo-waste', period: previousPeriod, amount: 25_000 },
  ],
  houses: [
    { id: 'demo-d1', houseNumber: 'D1', status: 'occupied', participatesWasteFee: true },
    { id: 'demo-d2', houseNumber: 'D2', status: 'occupied', participatesWasteFee: true },
    { id: 'demo-d7', houseNumber: 'D7', status: 'vacant', participatesWasteFee: false },
    { id: 'demo-d12', houseNumber: 'D12', status: 'rented', participatesWasteFee: true },
  ],
  contacts: [
    { houseId: 'demo-d1', headName: 'Bapak Andi', whatsapp: '081234567801' },
    { houseId: 'demo-d2', headName: 'Ibu Rina', whatsapp: '081234567802' },
    { houseId: 'demo-d12', headName: 'Bapak Budi', whatsapp: '081234567812' },
  ],
  payments: [
    { id: 'demo-pay-1', houseId: 'demo-d1', categoryId: 'demo-cash', period, amount: 30_000, paidAt: new Date().toISOString(), paymentMethod: 'transfer', note: null, batchId: 'demo-batch-1' },
    { id: 'demo-pay-2', houseId: 'demo-d2', categoryId: 'demo-cash', period: previousPeriod, amount: 30_000, paidAt: new Date(Date.now() - 86_400_000).toISOString(), paymentMethod: 'cash', note: null, batchId: 'demo-batch-2' },
  ],
}

function copySnapshot() {
  return structuredClone(demoSnapshot)
}

export const demoDuesService: DuesDataService = {
  async loadSnapshot() {
    return copySnapshot()
  },
  async markPaid(input) {
    const category = demoSnapshot.categories.find((item) => item.id === input.categoryId)
    if (!category) throw new Error('Kategori demo tidak ditemukan.')
    const batchId = crypto.randomUUID()
    input.periods.forEach((paymentPeriod) => {
      demoSnapshot.payments.push({
        id: crypto.randomUUID(),
        houseId: input.houseId,
        categoryId: input.categoryId,
        period: paymentPeriod,
        amount: getApplicableRate(category, demoSnapshot.rates, paymentPeriod),
        paidAt: input.paidAt,
        paymentMethod: input.paymentMethod,
        note: input.note,
        batchId,
      })
    })
  },
  async markPaidBulk(input) {
    for (const houseId of input.houseIds) {
      await demoDuesService.markPaid({
        houseId,
        categoryId: input.categoryId,
        periods: [input.period],
        paidAt: input.paidAt,
        paymentMethod: input.paymentMethod,
        note: input.note,
      })
    }
  },
  async correctPayment(paymentId) {
    demoSnapshot = {
      ...demoSnapshot,
      payments: demoSnapshot.payments.filter((payment) => payment.id !== paymentId),
    }
  },
  async setPeriodRate(input) {
    const existing = demoSnapshot.rates.find(
      (rate) => rate.categoryId === input.categoryId && rate.period === input.period,
    )
    if (existing) existing.amount = input.amount
    else demoSnapshot.rates.push({ id: crypto.randomUUID(), categoryId: input.categoryId, period: input.period, amount: input.amount })
  },
}
