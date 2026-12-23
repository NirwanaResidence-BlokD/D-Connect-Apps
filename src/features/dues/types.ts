export type DuesCategoryType = 'monthly_cash' | 'waste'
export type DuesPaymentMethod = 'cash' | 'transfer'
export type HouseStatus = 'occupied' | 'vacant' | 'rented' | 'inactive'

export type DuesCategory = {
  id: string
  type: DuesCategoryType
  name: string
  defaultAmount: number
  activeFrom: string
  isActive: boolean
}

export type DuesPeriodRate = {
  id: string
  categoryId: string
  period: string
  amount: number
}

export type DuesHouse = {
  id: string
  houseNumber: string
  status: HouseStatus
  participatesWasteFee: boolean
}

export type DuesResidentContact = {
  houseId: string
  headName: string
  whatsapp: string | null
}

export type DuesPayment = {
  id: string
  houseId: string
  categoryId: string
  period: string
  amount: number
  paidAt: string
  paymentMethod: DuesPaymentMethod
  note: string | null
  batchId: string | null
}

export type DuesSnapshot = {
  combinedExemptIds?: string[]
  categories: DuesCategory[]
  rates: DuesPeriodRate[]
  houses: DuesHouse[]
  contacts: DuesResidentContact[]
  payments: DuesPayment[]
}

export type DuesHouseRow = {
  house: DuesHouse
  wasteAdvance?: number
  restriction?: string
  expectedAmount: number
  payment: DuesPayment | null
  arrearsMonths: number
  arrearsAmount: number
}

export type DuesSummary = {
  eligibleHouses: number
  paidHouses: number
  unpaidHouses: number
  recordedAmount: number
  arrearsAmount: number
}

export type PaymentPeriodOption = {
  period: string
  label: string
  amount: number
  isPaid: boolean
}

export type DuesPaymentBatchInput = {
  houseId: string
  categoryId: string
  periods: string[]
  paidAt: string
  paymentMethod: DuesPaymentMethod
  note: string | null
}

export type DuesBulkPaymentInput = Omit<DuesPaymentBatchInput, 'houseId' | 'periods'> & {
  houseIds: string[]
  period: string
}

export type DuesRateInput = {
  categoryId: string
  period: string
  amount: number
}

export type DuesDataService = {
  startCombined?: (amount: number, exemptIds: string[]) => Promise<void>
  loadSnapshot: () => Promise<DuesSnapshot>
  markPaid: (input: DuesPaymentBatchInput) => Promise<void>
  markPaidBulk: (input: DuesBulkPaymentInput) => Promise<void>
  correctPayment: (paymentId: string) => Promise<void>
  setPeriodRate: (input: DuesRateInput) => Promise<void>
}
