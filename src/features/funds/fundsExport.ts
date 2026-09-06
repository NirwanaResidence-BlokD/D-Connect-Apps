import { buildCsv, downloadTextFile, filenameSlug } from '../../lib/csv'
import type { FundTransaction } from './types'

export function buildFundTransactionsCsv(transactions: FundTransaction[], activityTitle: string) {
  return buildCsv([
    ['Kegiatan', 'Deskripsi', 'Arah', 'Nominal', 'Kategori Publik', 'Waktu Transaksi', 'Catatan Internal', 'Bukti Media'],
    ...transactions.map((transaction) => [
      activityTitle,
      transaction.description,
      transaction.direction === 'income' ? 'Pemasukan' : 'Pengeluaran',
      transaction.amount,
      transaction.publicSourceCategory,
      transaction.transactionAt,
      transaction.internalNote,
      transaction.receiptMediaId ? 'Ada' : 'Tidak ada',
    ]),
  ])
}

export function exportFundTransactionsCsv(transactions: FundTransaction[], activityTitle: string) {
  downloadTextFile(
    buildFundTransactionsCsv(transactions, activityTitle),
    'text/csv;charset=utf-8',
    `dana-${filenameSlug(activityTitle)}-${new Date().toISOString().slice(0, 10)}.csv`,
  )
}
