export const HOUSE_STATUSES = ['occupied', 'vacant', 'rented', 'inactive'] as const

export type HouseStatus = (typeof HOUSE_STATUSES)[number]

export type ResidentHousehold = {
  id: string
  headName: string
  whatsapp: string | null
  emergencyContact: string | null
  spouseCount: number
  spouseData: Array<{ name?: string }>
  childrenCount: number
  familyData: { notes?: string; [key: string]: unknown }
  activeFrom: string
  activeUntil: string | null
  isActive: boolean
}

export type ResidentRecord = {
  houseId: string
  houseNumber: string
  status: HouseStatus
  participatesWasteFee: boolean
  household: ResidentHousehold | null
  history: ResidentHousehold[]
  historyCount: number
  updatedAt: string
}

export type ResidentFormValues = {
  houseNumber: string
  status: HouseStatus
  participatesWasteFee: boolean
  headName: string
  whatsapp: string
  emergencyContact: string
  spouseCount: number
  spouseName: string
  childrenCount: number
  familyNotes: string
  activeFrom: string
  recordAsReplacement: boolean
}

export type ResidentsStatus = 'loading' | 'ready' | 'error' | 'unavailable'

export const HOUSE_STATUS_LABELS: Record<HouseStatus, string> = {
  occupied: 'Dihuni',
  vacant: 'Kosong',
  rented: 'Disewakan',
  inactive: 'Nonaktif',
}

export function statusNeedsHousehold(status: HouseStatus) {
  return status === 'occupied' || status === 'rented'
}
