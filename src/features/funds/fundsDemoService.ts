import { applyFundTotals } from './fundsDomain'
import type { FundActivity, FundsDataService, FundsSnapshot, FundTransaction } from './types'

let activities: Array<Omit<FundActivity, 'totalIncome' | 'totalExpense' | 'balance'>> = [
  {
    id: 'demo-kemerdekaan',
    kind: 'activity',
    title: 'Semarak Kemerdekaan Blok D',
    slug: 'semarak-kemerdekaan-blok-d',
    description: 'Gotong royong warga untuk rangkaian acara 17 Agustus 2026.',
    targetAmount: 9_000_000,
    deadline: '2026-08-14',
    paymentConfigOverride: { dana: { number: '081234567890', name: 'Bendahara Blok D' } },
    isPublic: true,
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-09T10:00:00.000Z',
  },
  {
    id: 'demo-pos',
    kind: 'activity',
    title: 'Perbaikan Pos Warga',
    slug: 'perbaikan-pos-warga',
    description: 'Perawatan atap dan penerangan pos warga.',
    targetAmount: 4_000_000,
    deadline: null,
    paymentConfigOverride: null,
    isPublic: true,
    createdAt: '2026-07-20T08:00:00.000Z',
    updatedAt: '2026-08-08T10:00:00.000Z',
  },
]

let transactions: FundTransaction[] = [
  { id: 'demo-t1', activityId: 'demo-kemerdekaan', direction: 'income', amount: 7_250_000, description: 'Donasi Warga', publicSourceCategory: 'Donasi Warga', receiptMediaId: null, isReceiptPublic: false, internalNote: null, transactionAt: '2026-08-09T10:42:00.000Z', createdAt: '2026-08-09T10:42:00.000Z', updatedAt: '2026-08-09T10:42:00.000Z' },
  { id: 'demo-t2', activityId: 'demo-kemerdekaan', direction: 'expense', amount: 2_400_000, description: 'Pembelian dekorasi dan konsumsi', publicSourceCategory: null, receiptMediaId: null, isReceiptPublic: false, internalNote: 'Nota menunggu Media Library.', transactionAt: '2026-08-08T16:20:00.000Z', createdAt: '2026-08-08T16:20:00.000Z', updatedAt: '2026-08-08T16:20:00.000Z' },
  { id: 'demo-t3', activityId: 'demo-pos', direction: 'income', amount: 1_500_000, description: 'Donasi Warga', publicSourceCategory: 'Donasi Warga', receiptMediaId: null, isReceiptPublic: false, internalNote: null, transactionAt: '2026-08-07T09:00:00.000Z', createdAt: '2026-08-07T09:00:00.000Z', updatedAt: '2026-08-07T09:00:00.000Z' },
]

function snapshot(): FundsSnapshot {
  return structuredClone({ activities: applyFundTotals(activities, transactions), transactions })
}

export const demoFundsService: FundsDataService = {
  async loadSnapshot() {
    return snapshot()
  },
  async createActivity(input) {
    const now = new Date().toISOString()
    activities = [{ id: crypto.randomUUID(), kind: 'activity', ...input, createdAt: now, updatedAt: now }, ...activities]
  },
  async updateActivity(activityId, input) {
    if (activities.some((activity) => activity.id === activityId && activity.kind === 'general_public')) {
      throw new Error('Identitas Kas Umum Publik dilindungi sistem.')
    }
    activities = activities.map((activity) => activity.id === activityId ? { ...activity, ...input, updatedAt: new Date().toISOString() } : activity)
  },
  async softDeleteActivity(activityId) {
    if (activities.some((activity) => activity.id === activityId && activity.kind === 'general_public')) {
      throw new Error('Kas Umum Publik tidak dapat dipindahkan ke Trash.')
    }
    activities = activities.filter((activity) => activity.id !== activityId)
  },
  async createTransaction(input) {
    const now = new Date().toISOString()
    transactions = [{ id: crypto.randomUUID(), ...input, createdAt: now, updatedAt: now }, ...transactions]
  },
  async updateTransaction(transactionId, input) {
    transactions = transactions.map((transaction) => transaction.id === transactionId ? { ...transaction, ...input, updatedAt: new Date().toISOString() } : transaction)
  },
  async softDeleteTransaction(transactionId) {
    transactions = transactions.filter((transaction) => transaction.id !== transactionId)
  },
  async transferBalance(input) {
    const source = activities.find((activity) => activity.id === input.sourceActivityId)
    const current = snapshot().activities.find((activity) => activity.id === input.sourceActivityId)
    if (!source || source.kind !== 'activity' || !current) throw new Error('Kegiatan asal tidak ditemukan.')
    if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error('Nominal transfer harus lebih dari nol.')
    if (current.balance < input.amount) throw new Error('Saldo kegiatan asal tidak mencukupi.')

    const destinationActivityId = input.destination.kind === 'activity' ? input.destination.activityId : null
    let destination = destinationActivityId
      ? activities.find((activity) => activity.id === destinationActivityId && activity.kind === 'activity')
      : activities.find((activity) => activity.kind === 'general_public')
    if (input.destination.kind === 'general_public' && !destination) {
      const now = new Date().toISOString()
      destination = {
        id: crypto.randomUUID(),
        kind: 'general_public',
        title: 'Kas Umum Publik',
        slug: `kas-umum-publik-${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`,
        description: 'Kas bersama Blok D yang terbuka untuk kebutuhan lingkungan dan warga.',
        targetAmount: null,
        deadline: null,
        paymentConfigOverride: null,
        isPublic: true,
        createdAt: now,
        updatedAt: now,
      }
      activities = [destination, ...activities]
    }
    if (!destination || destination.id === source.id) throw new Error('Kegiatan tujuan tidak ditemukan atau sama dengan kegiatan asal.')

    const now = new Date().toISOString()
    const category = destination.kind === 'general_public' ? 'Transfer ke kas umum publik' : 'Transfer antar kegiatan'
    const sourcePublicLabel = source.isPublic ? source.title : 'kegiatan internal'
    const destinationPublicLabel = destination.isPublic ? destination.title : 'kegiatan internal'
    const internalNote = [input.note?.trim(), `Rute transfer: ${source.title} -> ${destination.title}`].filter(Boolean).join('\n')
    transactions = [
      { id: crypto.randomUUID(), activityId: destination.id, direction: 'income', amount: input.amount, description: `Transfer saldo dari ${sourcePublicLabel}`, publicSourceCategory: category, receiptMediaId: null, isReceiptPublic: false, internalNote, transactionAt: input.transactionAt, createdAt: now, updatedAt: now },
      { id: crypto.randomUUID(), activityId: source.id, direction: 'expense', amount: input.amount, description: `Transfer saldo ke ${destinationPublicLabel}`, publicSourceCategory: category, receiptMediaId: null, isReceiptPublic: false, internalNote, transactionAt: input.transactionAt, createdAt: now, updatedAt: now },
      ...transactions,
    ]
  },
}
