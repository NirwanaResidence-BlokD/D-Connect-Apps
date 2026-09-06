import { normalizeAgendaCategory } from './agendaDomain'
import type {
  AgendaDataService,
  AgendaInput,
  AgendaMinutes,
  AgendaRecord,
  AttendanceDataService,
  AttendanceRow,
  CheckinRequest,
} from './types'

const now = '2026-08-10T15:00:00.000+07:00'

let agendas: AgendaRecord[] = [
  {
    id: 'agenda-warga-agustus',
    referenceCode: 'NRBD-RAPAT-12-08-2026',
    category: 'RAPAT',
    title: 'Rapat Warga Bulanan',
    slug: 'rapat-warga-bulanan-agustus-2026',
    description: 'Koordinasi keamanan, kebersihan, dan persiapan kegiatan kemerdekaan Blok D.',
    location: 'Balai Warga Blok D',
    personInCharge: 'Ketua RT Blok D',
    startAt: '2026-08-12T19:30:00.000+07:00',
    endAt: '2026-08-12T21:30:00.000+07:00',
    recurrence: { frequency: 'monthly', interval: 1 },
    isPublic: true,
    hasQrToken: false,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'agenda-kerja-bakti',
    referenceCode: 'NRBD-KERJABAKTI-09-08-2026',
    category: 'KERJABAKTI',
    title: 'Kerja Bakti Area Taman',
    slug: 'kerja-bakti-area-taman',
    description: 'Pembersihan saluran dan penataan taman bersama warga.',
    location: 'Taman Tengah Blok D',
    personInCharge: 'Seksi Lingkungan',
    startAt: '2026-08-09T07:00:00.000+07:00',
    endAt: '2026-08-09T10:00:00.000+07:00',
    recurrence: null,
    isPublic: true,
    hasQrToken: true,
    createdAt: '2026-08-01T09:00:00.000+07:00',
    updatedAt: '2026-08-09T10:15:00.000+07:00',
  },
]

let minutes: AgendaMinutes[] = [
  {
    id: 'minutes-kerja-bakti',
    agendaId: 'agenda-kerja-bakti',
    content: 'Kerja bakti selesai. Saluran sisi timur dibersihkan dan jadwal perawatan berikutnya disepakati.',
    draftContent: 'Kerja bakti selesai. Saluran sisi timur dibersihkan dan jadwal perawatan berikutnya disepakati.',
    isPublic: true,
    updatedAt: '2026-08-09T11:00:00.000+07:00',
  },
]

const baseAttendance: AttendanceRow[] = [
  { houseId: 'house-d24', houseNumber: 'D24', headName: 'Bima Prasetyo', attendanceId: null, status: 'present', note: '', source: 'manual', checkedAt: now },
  { houseId: 'house-d25', houseNumber: 'D25', headName: 'Nadia Lestari', attendanceId: null, status: 'excused', note: 'Ada keperluan keluarga.', source: 'manual', checkedAt: null },
  { houseId: 'house-d26', houseNumber: 'D26', headName: 'Azriel Akbar Firmansyah', attendanceId: null, status: 'present', note: '', source: 'manual', checkedAt: now },
  { houseId: 'house-d27', houseNumber: 'D27', headName: 'Farhan Maulana', attendanceId: null, status: 'absent', note: '', source: 'manual', checkedAt: null },
  { houseId: 'house-d28', houseNumber: 'D28', headName: 'Siti Rahmawati', attendanceId: null, status: 'absent', note: '', source: 'manual', checkedAt: null },
]

const attendanceByAgenda: Record<string, AttendanceRow[]> = {
  'agenda-warga-agustus': baseAttendance,
  'agenda-kerja-bakti': baseAttendance.map((row, index) => ({
    ...row,
    attendanceId: `attendance-${index + 1}`,
    status: index === 3 ? 'absent' : index === 1 ? 'excused' : 'present',
  })),
}

const requestsByAgenda: Record<string, CheckinRequest[]> = {
  'agenda-warga-agustus': [
    { id: 'request-d28', houseId: 'house-d28', houseNumber: 'D28', headName: 'Siti Rahmawati', status: 'pending', requestedAt: now },
  ],
}

function makeId(prefix: string) {
  return `${prefix}-${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now()}`
}

function clone<T>(value: T): T {
  return structuredClone(value)
}

function buildReference(input: AgendaInput, agendaId: string | null) {
  const date = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Jakarta',
  }).format(new Date(input.startAt)).replaceAll('/', '-')
  const category = normalizeAgendaCategory(input.category) || 'AGENDA'
  const sameDay = agendas.filter((agenda) => agenda.id !== agendaId && agenda.referenceCode.endsWith(date))
  let candidate = `NRBD-${category}-${date}`
  let suffix = 2
  while (sameDay.some((agenda) => agenda.referenceCode === candidate)) {
    candidate = `NRBD-${category}${suffix}-${date}`
    suffix += 1
  }
  return candidate
}

export const demoAgendaService: AgendaDataService = {
  async loadSnapshot() {
    return clone({ agendas, minutes })
  },
  async saveAgenda(agendaId, input) {
    const changedAt = new Date().toISOString()
    if (agendaId) {
      agendas = agendas.map((agenda) => agenda.id === agendaId ? {
        ...agenda,
        ...input,
        referenceCode: buildReference(input, agendaId),
        category: normalizeAgendaCategory(input.category),
        updatedAt: changedAt,
      } : agenda)
      return
    }
    const id = makeId('agenda')
    agendas = [{
      id,
      ...input,
      category: normalizeAgendaCategory(input.category),
      referenceCode: buildReference(input, null),
      hasQrToken: false,
      createdAt: changedAt,
      updatedAt: changedAt,
    }, ...agendas]
    attendanceByAgenda[id] = baseAttendance.map((row) => ({ ...row, attendanceId: null, status: 'absent', note: '', checkedAt: null }))
  },
  async softDeleteAgenda(agendaId) {
    agendas = agendas.filter((agenda) => agenda.id !== agendaId)
    minutes = minutes.filter((entry) => entry.agendaId !== agendaId)
  },
  async saveMinutesDraft(agendaId, content) {
    const updatedAt = new Date().toISOString()
    const existing = minutes.find((entry) => entry.agendaId === agendaId)
    const saved: AgendaMinutes = existing
      ? { ...existing, draftContent: content, updatedAt }
      : { id: makeId('minutes'), agendaId, content: '', draftContent: content, isPublic: false, updatedAt }
    minutes = [saved, ...minutes.filter((entry) => entry.agendaId !== agendaId)]
    return clone(saved)
  },
  async publishMinutes(agendaId, content, isPublic) {
    const draft = await this.saveMinutesDraft(agendaId, content)
    const published = { ...draft, content, draftContent: content, isPublic, updatedAt: new Date().toISOString() }
    minutes = [published, ...minutes.filter((entry) => entry.agendaId !== agendaId)]
    return clone(published)
  },
  async issueQrToken(agendaId) {
    const token = makeId('qr').replaceAll('-', '')
    agendas = agendas.map((agenda) => agenda.id === agendaId ? { ...agenda, hasQrToken: true, updatedAt: new Date().toISOString() } : agenda)
    return token.padEnd(48, '0')
  },
}

export const demoAttendanceService: AttendanceDataService = {
  async load(agendaId) {
    return clone({ rows: attendanceByAgenda[agendaId] ?? [], requests: requestsByAgenda[agendaId] ?? [] })
  },
  async saveBulk(agendaId, rows) {
    const current = attendanceByAgenda[agendaId] ?? []
    attendanceByAgenda[agendaId] = current.map((record) => {
      const input = rows.find((row) => row.houseId === record.houseId)
      if (!input) return record
      return {
        ...record,
        attendanceId: record.attendanceId ?? makeId('attendance'),
        status: input.status,
        note: input.note ?? '',
        source: 'manual',
        checkedAt: input.status === 'present' ? new Date().toISOString() : null,
      }
    })
    return rows.length
  },
  async reviewRequest(requestId, accept) {
    for (const [agendaId, requests] of Object.entries(requestsByAgenda)) {
      const request = requests.find((item) => item.id === requestId)
      if (!request) continue
      requestsByAgenda[agendaId] = requests.map((item) => item.id === requestId ? { ...item, status: accept ? 'accepted' : 'rejected' } : item)
      if (accept) {
        attendanceByAgenda[agendaId] = (attendanceByAgenda[agendaId] ?? []).map((row) => row.houseId === request.houseId ? {
          ...row,
          attendanceId: row.attendanceId ?? makeId('attendance'),
          status: 'present',
          source: 'qr',
          checkedAt: new Date().toISOString(),
          note: 'Divalidasi dari QR check-in request.',
        } : row)
      }
      return
    }
    throw new Error('Request QR tidak ditemukan.')
  },
}
