export type AgendaStatus = 'upcoming' | 'ongoing' | 'completed'
export type AttendanceStatus = 'present' | 'excused' | 'absent'
export type AttendanceSource = 'manual' | 'qr'

export type AgendaRecurrence = {
  frequency: 'weekly' | 'monthly'
  interval: number
  until?: string
}

export type AgendaRecord = {
  id: string
  referenceCode: string
  category: string
  title: string
  slug: string
  description: string
  location: string
  personInCharge: string
  startAt: string
  endAt: string
  recurrence: AgendaRecurrence | null
  isPublic: boolean
  hasQrToken: boolean
  createdAt: string
  updatedAt: string
}

export type AgendaMinutes = {
  id: string
  agendaId: string
  content: string
  draftContent: string
  isPublic: boolean
  updatedAt: string
}

export type AgendaSnapshot = {
  agendas: AgendaRecord[]
  minutes: AgendaMinutes[]
}

export type AgendaInput = {
  category: string
  title: string
  slug: string
  description: string
  location: string
  personInCharge: string
  startAt: string
  endAt: string
  recurrence: AgendaRecurrence | null
  isPublic: boolean
}

export type AttendanceRow = {
  houseId: string
  houseNumber: string
  headName: string | null
  attendanceId: string | null
  status: AttendanceStatus
  note: string
  source: AttendanceSource
  checkedAt: string | null
}

export type AttendanceInput = {
  houseId: string
  status: AttendanceStatus
  note: string | null
}

export type CheckinRequest = {
  id: string
  houseId: string
  houseNumber: string
  headName: string | null
  status: 'pending' | 'accepted' | 'rejected'
  requestedAt: string
}

export type AttendanceSnapshot = {
  rows: AttendanceRow[]
  requests: CheckinRequest[]
}

export type AgendaDataService = {
  loadSnapshot: () => Promise<AgendaSnapshot>
  saveAgenda: (agendaId: string | null, input: AgendaInput) => Promise<void>
  softDeleteAgenda: (agendaId: string) => Promise<void>
  saveMinutesDraft: (agendaId: string, content: string) => Promise<AgendaMinutes>
  publishMinutes: (agendaId: string, content: string, isPublic: boolean) => Promise<AgendaMinutes>
  issueQrToken: (agendaId: string) => Promise<string>
}

export type AttendanceDataService = {
  load: (agendaId: string) => Promise<AttendanceSnapshot>
  saveBulk: (agendaId: string, rows: AttendanceInput[]) => Promise<number>
  reviewRequest: (requestId: string, accept: boolean) => Promise<void>
}
