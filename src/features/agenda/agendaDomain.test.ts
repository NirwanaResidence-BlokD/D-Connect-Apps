import { describe, expect, it } from 'vitest'
import {
  agendaReferenceCategory,
  formatAgendaStatus,
  getAgendaStatus,
  normalizeAgendaCategory,
  slugifyAgenda,
  summarizeAttendance,
} from './agendaDomain'
import type { AttendanceRow } from './types'

function attendanceRow(status: AttendanceRow['status']): AttendanceRow {
  return {
    houseId: crypto.randomUUID(),
    houseNumber: 'D26',
    headName: null,
    attendanceId: null,
    status,
    note: '',
    source: 'manual',
    checkedAt: null,
  }
}

describe('agendaDomain', () => {
  it('creates a stable slug from Indonesian text and diacritics', () => {
    expect(slugifyAgenda('  Rapat Koordinasi Warga Blok D - Agustus 2026!  ')).toBe(
      'rapat-koordinasi-warga-blok-d-agustus-2026',
    )
    expect(slugifyAgenda('Kerja Bakti Café')).toBe('kerja-bakti-cafe')
  })

  it('normalizes and limits the reference category', () => {
    expect(normalizeAgendaCategory(' Rapat warga / bulanan ')).toBe('RAPATWARGABULANAN')
    expect(normalizeAgendaCategory('abcdefghijklmnopqrstuvwxyz123')).toBe('ABCDEFGHIJKLMNOPQRSTUVWX')
  })

  it('moves through agenda statuses at the exact time boundaries', () => {
    const agenda = {
      startAt: '2026-08-10T12:00:00.000Z',
      endAt: '2026-08-10T14:00:00.000Z',
    }

    expect(getAgendaStatus(agenda, Date.parse('2026-08-10T11:59:59.999Z'))).toBe('upcoming')
    expect(getAgendaStatus(agenda, Date.parse(agenda.startAt))).toBe('ongoing')
    expect(getAgendaStatus(agenda, Date.parse(agenda.endAt))).toBe('ongoing')
    expect(getAgendaStatus(agenda, Date.parse('2026-08-10T14:00:00.001Z'))).toBe('completed')
  })

  it('formats every agenda status for display', () => {
    expect(formatAgendaStatus('upcoming')).toBe('Akan Datang')
    expect(formatAgendaStatus('ongoing')).toBe('Berlangsung')
    expect(formatAgendaStatus('completed')).toBe('Selesai')
  })

  it('summarizes attendance and rounds the present percentage', () => {
    const rows = [
      attendanceRow('present'),
      attendanceRow('present'),
      attendanceRow('excused'),
      attendanceRow('absent'),
      attendanceRow('absent'),
      attendanceRow('absent'),
    ]

    expect(summarizeAttendance(rows)).toEqual({
      total: 6,
      present: 2,
      excused: 1,
      absent: 3,
      percentage: 33,
    })
    expect(summarizeAttendance([])).toEqual({
      total: 0,
      present: 0,
      excused: 0,
      absent: 0,
      percentage: 0,
    })
  })

  it('extracts the category from an agenda reference with a safe fallback', () => {
    expect(agendaReferenceCategory('NRBD-RAPAT2-10-08-2026')).toBe('RAPAT2')
    expect(agendaReferenceCategory('NRBD')).toBe('AGENDA')
  })
})
