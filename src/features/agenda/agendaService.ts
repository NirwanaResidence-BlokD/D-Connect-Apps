import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import { agendaReferenceCategory } from './agendaDomain'
import type {
  AgendaDataService,
  AgendaInput,
  AgendaMinutes,
  AgendaRecurrence,
  AgendaSnapshot,
  AttendanceDataService,
  AttendanceRow,
  AttendanceSnapshot,
  CheckinRequest,
} from './types'

type DatabaseError = { message: string }
type DatabaseResult = { data: unknown; error: DatabaseError | null }
type QueryBuilder = PromiseLike<DatabaseResult> & {
  select: (columns?: string) => QueryBuilder
  is: (column: string, value: null) => QueryBuilder
  order: (column: string, options?: { ascending?: boolean }) => QueryBuilder
}
type AgendaClient = {
  from: (table: string) => QueryBuilder
  rpc: (name: string, args: Record<string, unknown>) => Promise<DatabaseResult>
}

type AgendaRow = {
  id: string
  reference_code: string
  title: string
  slug: string
  description: string
  location: string
  person_in_charge: string
  start_at: string
  end_at: string
  recurrence_config: AgendaRecurrence | null
  is_public: boolean
  qr_token_hash: string | null
  created_at: string
  updated_at: string
}

type MinutesRow = {
  id: string
  agenda_id: string
  content: string
  draft_content: string
  is_public: boolean
  updated_at: string
}

function database() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi untuk Agenda.')
  return supabase as unknown as AgendaClient
}

function assertResult(result: DatabaseResult, fallback: string) {
  if (result.error) throw new Error(friendlyDatabaseError(result.error.message, fallback))
  return result.data
}

function unwrapRow<T>(data: unknown, fallback: string): T {
  const value = Array.isArray(data) ? data[0] : data
  if (!value || typeof value !== 'object') throw new Error(fallback)
  return value as T
}

function mapMinutes(row: MinutesRow): AgendaMinutes {
  return {
    id: row.id,
    agendaId: row.agenda_id,
    content: row.content,
    draftContent: row.draft_content,
    isPublic: row.is_public,
    updatedAt: row.updated_at,
  }
}

export const agendaService: AgendaDataService = {
  async loadSnapshot(): Promise<AgendaSnapshot> {
    const client = database()
    const [agendaResult, minutesResult] = await Promise.all([
      client.from('agendas').select('*').is('deleted_at', null).order('start_at', { ascending: false }),
      client.from('agenda_minutes').select('*').is('deleted_at', null).order('updated_at', { ascending: false }),
    ])
    const agendas = (assertResult(agendaResult, 'Agenda gagal dimuat.') as AgendaRow[] | null ?? []).map((row) => ({
      id: row.id,
      referenceCode: row.reference_code,
      category: agendaReferenceCategory(row.reference_code),
      title: row.title,
      slug: row.slug,
      description: row.description,
      location: row.location,
      personInCharge: row.person_in_charge,
      startAt: row.start_at,
      endAt: row.end_at,
      recurrence: row.recurrence_config,
      isPublic: row.is_public,
      hasQrToken: Boolean(row.qr_token_hash),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
    const minutes = (assertResult(minutesResult, 'Notulen gagal dimuat.') as MinutesRow[] | null ?? []).map(mapMinutes)
    return { agendas, minutes }
  },

  async saveAgenda(agendaId: string | null, input: AgendaInput) {
    const result = await database().rpc('save_agenda', {
      p_agenda_id: agendaId,
      p_category: input.category,
      p_title: input.title,
      p_slug: input.slug,
      p_description: input.description,
      p_location: input.location,
      p_person_in_charge: input.personInCharge,
      p_start_at: input.startAt,
      p_end_at: input.endAt,
      p_recurrence_config: input.recurrence,
      p_is_public: input.isPublic,
    })
    assertResult(result, 'Agenda gagal disimpan.')
  },

  async softDeleteAgenda(agendaId) {
    assertResult(await database().rpc('soft_delete_agenda', { p_agenda_id: agendaId }), 'Agenda gagal dipindahkan ke Trash.')
  },

  async saveMinutesDraft(agendaId, content) {
    const data = unwrapRow<MinutesRow>(assertResult(await database().rpc('save_agenda_minutes_draft', {
      p_agenda_id: agendaId,
      p_draft_content: content,
    }), 'Draft notulen gagal disimpan.'), 'Respons draft notulen tidak valid.')
    return mapMinutes(data)
  },

  async publishMinutes(agendaId, content, isPublic) {
    const data = unwrapRow<MinutesRow>(assertResult(await database().rpc('publish_agenda_minutes', {
      p_agenda_id: agendaId,
      p_content: content,
      p_is_public: isPublic,
    }), 'Notulen gagal diterbitkan.'), 'Respons publikasi notulen tidak valid.')
    return mapMinutes(data)
  },

  async issueQrToken(agendaId) {
    const data = assertResult(await database().rpc('issue_agenda_qr_token', { p_agenda_id: agendaId }), 'QR agenda gagal dibuat.')
    const token = Array.isArray(data) ? data[0] : data
    if (typeof token !== 'string') throw new Error('Token QR agenda tidak valid.')
    return token
  },
}

export const attendanceService: AttendanceDataService = {
  async load(agendaId): Promise<AttendanceSnapshot> {
    const client = database()
    const [directoryResult, requestsResult] = await Promise.all([
      client.rpc('list_agenda_attendance_directory', { p_agenda_id: agendaId }),
      client.rpc('list_agenda_checkin_requests', { p_agenda_id: agendaId }),
    ])
    const rows = (assertResult(directoryResult, 'Direktori absensi gagal dimuat.') as Array<{
      house_id: string
      house_number: string
      head_name: string | null
      attendance_id: string | null
      attendance_status: AttendanceRow['status']
      attendance_note: string | null
      attendance_source: AttendanceRow['source']
      checked_at: string | null
    }> | null ?? []).map((row) => ({
      houseId: row.house_id,
      houseNumber: row.house_number,
      headName: row.head_name,
      attendanceId: row.attendance_id,
      status: row.attendance_status,
      note: row.attendance_note ?? '',
      source: row.attendance_source,
      checkedAt: row.checked_at,
    }))
    const requests = (assertResult(requestsResult, 'Request QR gagal dimuat.') as Array<{
      request_id: string
      house_id: string
      house_number: string
      head_name: string | null
      request_status: CheckinRequest['status']
      requested_at: string
    }> | null ?? []).map((row) => ({
      id: row.request_id,
      houseId: row.house_id,
      houseNumber: row.house_number,
      headName: row.head_name,
      status: row.request_status,
      requestedAt: row.requested_at,
    }))
    return { rows, requests }
  },

  async saveBulk(agendaId, rows) {
    const data = assertResult(await database().rpc('save_agenda_attendance_bulk', {
      p_agenda_id: agendaId,
      p_records: rows.map((row) => ({ house_id: row.houseId, status: row.status, note: row.note })),
    }), 'Absensi gagal disimpan.')
    return Number(data)
  },

  async reviewRequest(requestId, accept) {
    assertResult(await database().rpc('review_agenda_checkin_request', {
      p_request_id: requestId,
      p_accept: accept,
    }), 'Request QR gagal divalidasi.')
  },
}
