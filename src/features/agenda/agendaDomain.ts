import type { AgendaRecord, AgendaStatus, AttendanceRow, AttendanceStatus } from './types'

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  present: 'Hadir',
  excused: 'Izin',
  absent: 'Belum hadir',
}

export function slugifyAgenda(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('id-ID')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function normalizeAgendaCategory(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 24)
}

export function getAgendaStatus(agenda: Pick<AgendaRecord, 'startAt' | 'endAt'>, now = Date.now()): AgendaStatus {
  const start = new Date(agenda.startAt).getTime()
  const end = new Date(agenda.endAt).getTime()
  if (now < start) return 'upcoming'
  if (now <= end) return 'ongoing'
  return 'completed'
}

export function formatAgendaStatus(status: AgendaStatus) {
  if (status === 'upcoming') return 'Akan Datang'
  if (status === 'ongoing') return 'Berlangsung'
  return 'Selesai'
}

export function summarizeAttendance(rows: AttendanceRow[]) {
  const present = rows.filter((row) => row.status === 'present').length
  const excused = rows.filter((row) => row.status === 'excused').length
  const absent = rows.length - present - excused
  return {
    total: rows.length,
    present,
    excused,
    absent,
    percentage: rows.length ? Math.round(present / rows.length * 100) : 0,
  }
}

export function agendaReferenceCategory(referenceCode: string) {
  return referenceCode.split('-')[1] || 'AGENDA'
}
