import type { FundActivity, FundActivityInput, FundPaymentOverride, FundTransaction, FundsSnapshot } from './types'

export function slugifyFundTitle(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('id-ID')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function parseOptionalAmount(value: string) {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

export function normalizePaymentOverride(input: FundPaymentOverride): FundPaymentOverride | null {
  const qrisMediaId = input.qris_media_id?.trim()
  const danaNumber = input.dana?.number?.trim()
  const danaName = input.dana?.name?.trim()
  const bank = input.bank_va?.bank_name?.trim()
  const accountNumber = input.bank_va?.account_number?.trim()
  const accountName = input.bank_va?.account_name?.trim()
  if (!qrisMediaId && !danaNumber && !danaName && !bank && !accountNumber && !accountName) return null

  return {
    ...(qrisMediaId ? { qris_media_id: qrisMediaId } : {}),
    ...(danaNumber || danaName ? { dana: { ...(danaNumber ? { number: danaNumber } : {}), ...(danaName ? { name: danaName } : {}) } } : {}),
    ...(bank || accountNumber || accountName
      ? { bank_va: { ...(bank ? { bank_name: bank } : {}), ...(accountNumber ? { account_number: accountNumber } : {}), ...(accountName ? { account_name: accountName } : {}) } }
      : {}),
  }
}

export function applyFundTotals(
  activities: Array<Omit<FundActivity, 'totalIncome' | 'totalExpense' | 'balance'>>,
  transactions: FundTransaction[],
): FundActivity[] {
  return activities.map((activity) => {
    const activityTransactions = transactions.filter((transaction) => transaction.activityId === activity.id)
    const totalIncome = activityTransactions
      .filter((transaction) => transaction.direction === 'income')
      .reduce((sum, transaction) => sum + transaction.amount, 0)
    const totalExpense = activityTransactions
      .filter((transaction) => transaction.direction === 'expense')
      .reduce((sum, transaction) => sum + transaction.amount, 0)
    return { ...activity, totalIncome, totalExpense, balance: totalIncome - totalExpense }
  })
}

export function summarizeFunds(snapshot: FundsSnapshot) {
  return snapshot.activities.reduce(
    (summary, activity) => ({
      income: summary.income + activity.totalIncome,
      expense: summary.expense + activity.totalExpense,
      balance: summary.balance + activity.balance,
      publicActivities: summary.publicActivities + Number(activity.isPublic),
    }),
    { income: 0, expense: 0, balance: 0, publicActivities: 0 },
  )
}

export function transactionCanBeRecorded(activity: FundActivity | undefined, amount: number, direction: 'income' | 'expense') {
  if (!activity || !Number.isFinite(amount) || amount <= 0) return false
  return direction === 'income' || activity.balance >= amount
}

export function activityInputFromRecord(activity: FundActivity): FundActivityInput {
  return {
    title: activity.title,
    slug: activity.slug,
    description: activity.description,
    targetAmount: activity.targetAmount,
    deadline: activity.deadline,
    paymentConfigOverride: activity.paymentConfigOverride,
    isPublic: activity.isPublic,
  }
}
