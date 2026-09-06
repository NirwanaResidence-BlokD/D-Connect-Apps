import { describe, expect, it } from 'vitest'
import { buildFundTransactionsCsv } from './fundsExport'
import type { FundTransaction } from './types'

describe('funds export', () => {
  it('exports only the supplied transactions with public and internal context', () => {
    const transaction: FundTransaction = {
      id: 'transaction-a',
      activityId: 'activity-a',
      direction: 'expense',
      amount: 125_000,
      description: 'Konsumsi rapat',
      publicSourceCategory: null,
      receiptMediaId: 'media-a',
      isReceiptPublic: false,
      internalNote: 'Nota disimpan bendahara',
      transactionAt: '2026-08-15T09:00:00Z',
      createdAt: '2026-08-15T09:00:00Z',
      updatedAt: '2026-08-15T09:00:00Z',
    }

    const csv = buildFundTransactionsCsv([transaction], 'Kerja Bakti')
    expect(csv).toContain('Kerja Bakti,Konsumsi rapat,Pengeluaran,125000')
    expect(csv).toContain('Nota disimpan bendahara,Ada')
  })
})
