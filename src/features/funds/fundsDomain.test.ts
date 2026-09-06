import { describe, expect, it } from 'vitest'
import { applyFundTotals, normalizePaymentOverride, slugifyFundTitle, transactionCanBeRecorded } from './fundsDomain'
import type { FundActivity, FundTransaction } from './types'

describe('fundsDomain', () => {
  it('creates a stable URL slug from an Indonesian activity title', () => {
    expect(slugifyFundTitle('  Pengecatan Gapura Blok D 2026! ')).toBe('pengecatan-gapura-blok-d-2026')
  })

  it('calculates separate balances for every activity', () => {
    const activities = [
      { id: 'a', kind: 'activity' as const, title: 'A', slug: 'a', description: '', targetAmount: null, deadline: null, paymentConfigOverride: null, isPublic: true, createdAt: '', updatedAt: '' },
      { id: 'b', kind: 'activity' as const, title: 'B', slug: 'b', description: '', targetAmount: null, deadline: null, paymentConfigOverride: null, isPublic: true, createdAt: '', updatedAt: '' },
    ]
    const transactions: FundTransaction[] = [
      { id: '1', activityId: 'a', direction: 'income', amount: 500_000, description: 'Masuk', publicSourceCategory: null, receiptMediaId: null, isReceiptPublic: false, internalNote: null, transactionAt: '', createdAt: '', updatedAt: '' },
      { id: '2', activityId: 'a', direction: 'expense', amount: 125_000, description: 'Keluar', publicSourceCategory: null, receiptMediaId: null, isReceiptPublic: false, internalNote: null, transactionAt: '', createdAt: '', updatedAt: '' },
      { id: '3', activityId: 'b', direction: 'income', amount: 90_000, description: 'Masuk', publicSourceCategory: null, receiptMediaId: null, isReceiptPublic: false, internalNote: null, transactionAt: '', createdAt: '', updatedAt: '' },
    ]

    expect(applyFundTotals(activities, transactions).map(({ totalIncome, totalExpense, balance }) => ({ totalIncome, totalExpense, balance }))).toEqual([
      { totalIncome: 500_000, totalExpense: 125_000, balance: 375_000 },
      { totalIncome: 90_000, totalExpense: 0, balance: 90_000 },
    ])
  })

  it('rejects an expense above the available activity balance', () => {
    const activity = { balance: 100_000 } as FundActivity
    expect(transactionCanBeRecorded(activity, 100_001, 'expense')).toBe(false)
    expect(transactionCanBeRecorded(activity, 100_000, 'expense')).toBe(true)
  })

  it('removes an empty payment override', () => {
    expect(normalizePaymentOverride({ dana: { number: ' ' }, bank_va: { bank_name: '' } })).toBeNull()
  })

  it('keeps a QRIS media override for one fund activity', () => {
    expect(normalizePaymentOverride({ qris_media_id: ' media-qris ', dana: {} })).toEqual({
      qris_media_id: 'media-qris',
    })
  })
})
