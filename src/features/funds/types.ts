export type FundDirection = 'income' | 'expense'
export type FundActivityKind = 'activity' | 'general_public'

export type FundPaymentOverride = {
  qris_media_id?: string
  dana?: {
    number?: string
    name?: string
  }
  bank_va?: {
    bank_name?: string
    account_number?: string
    account_name?: string
  }
}

export type FundActivity = {
  id: string
  kind: FundActivityKind
  title: string
  slug: string
  description: string
  targetAmount: number | null
  deadline: string | null
  paymentConfigOverride: FundPaymentOverride | null
  isPublic: boolean
  createdAt: string
  updatedAt: string
  totalIncome: number
  totalExpense: number
  balance: number
}

export type FundTransaction = {
  id: string
  activityId: string
  direction: FundDirection
  amount: number
  description: string
  publicSourceCategory: string | null
  receiptMediaId: string | null
  isReceiptPublic: boolean
  internalNote: string | null
  transactionAt: string
  createdAt: string
  updatedAt: string
}

export type FundsSnapshot = {
  activities: FundActivity[]
  transactions: FundTransaction[]
}

export type FundActivityInput = {
  title: string
  slug: string
  description: string
  targetAmount: number | null
  deadline: string | null
  paymentConfigOverride: FundPaymentOverride | null
  isPublic: boolean
}

export type FundTransactionInput = {
  activityId: string
  direction: FundDirection
  amount: number
  description: string
  publicSourceCategory: string | null
  receiptMediaId: string | null
  isReceiptPublic: boolean
  internalNote: string | null
  transactionAt: string
}

export type FundTransferInput = {
  sourceActivityId: string
  destination:
    | { kind: 'activity'; activityId: string }
    | { kind: 'general_public' }
  amount: number
  transactionAt: string
  note: string | null
}

export type FundsDataService = {
  loadSnapshot: () => Promise<FundsSnapshot>
  createActivity: (input: FundActivityInput) => Promise<void>
  updateActivity: (activityId: string, input: FundActivityInput) => Promise<void>
  softDeleteActivity: (activityId: string) => Promise<void>
  createTransaction: (input: FundTransactionInput) => Promise<void>
  updateTransaction: (transactionId: string, input: FundTransactionInput) => Promise<void>
  softDeleteTransaction: (transactionId: string) => Promise<void>
  transferBalance: (input: FundTransferInput) => Promise<void>
}
