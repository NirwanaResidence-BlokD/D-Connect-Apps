import { formatCurrency, formatPeriod, formatPaidAt } from './duesDomain'
import { normalizeWhatsappNumber } from './duesExport'
import type { DuesPayment, DuesSnapshot } from './types'

export function cashReceipt(data: DuesSnapshot, payment: DuesPayment) {
  const house = data.houses.find(h => h.id === payment.houseId)
  if (!house || !data.categories.some(c => c.id === payment.categoryId && c.type === 'monthly_cash')) return null
  const contact = data.contacts.find(c => c.houseId === payment.houseId)
  const number = normalizeWhatsappNumber(contact?.whatsapp ?? '')
  const to = /^628\d{8,11}$/.test(number) ? number : null
  const ref = ['KAS', payment.period.slice(0,7).replace('-', ''), house.houseNumber, payment.id.replaceAll('-', '').slice(-8).toUpperCase()].join('-')
  const period = formatPeriod(payment.period)
  const wasteId = data.categories.find(c=>c.type==='waste')?.id
  const advance = payment.period >= '2027-01-01' && wasteId
    ? data.payments.find(p=>p.period===payment.period && p.houseId===payment.houseId && p.categoryId===wasteId)
    : undefined
  const amount = formatCurrency(payment.amount + (advance?.amount ?? 0))
  const paid = formatPaidAt(payment.paidAt).replace(' (GMT+7)', '')
  const method = advance && advance.paymentMethod !== payment.paymentMethod ? 'Campuran' : payment.paymentMethod === 'transfer' ? 'Transfer' : 'Tunai'
  const message = [
    '*Bukti pembayaran kas • Blok D*',
    'Rumah '+house.houseNumber+' · '+period,
    'Status: LUNAS', 'Jumlah: '+amount, 'Metode: '+method, 'Tanggal: '+paid,
    'No. bukti: '+ref, '', 'Terima kasih sudah membayar iuran kas warga Blok D.',
    'Pembayaran Anda telah diterima oleh pengurus.',
  ].join('\n')
  return { id: payment.id, house: house.houseNumber, ref, period, amount, paid, method, to, message }
}

export type Receipt = NonNullable<ReturnType<typeof cashReceipt>>
