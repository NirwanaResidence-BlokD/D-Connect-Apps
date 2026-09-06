import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'

export type PublicAgendaStatus = 'upcoming' | 'ongoing' | 'completed'

export type PublicAgenda = {
  id: string
  referenceCode: string
  title: string
  slug: string
  description: string
  location: string
  startAt: string
  endAt: string
  status: PublicAgendaStatus
  createdAt: string
  updatedAt: string
}

export type PublicAgendaMinutes = {
  id: string
  agendaId: string
  content: string
  updatedAt: string
}

export type PublicAttendanceSummary = {
  agendaId: string
  trackedHouses: number
  presentHouses: number
  excusedHouses: number
  absentHouses: number
  attendancePercentage: number
}

export type RelatedPublicGallery = {
  id: string
  agendaId: string
  title: string
  slug: string
  description: string
  photoCount: number
  publishedAt: string | null
}

export type PublicAgendaDetail = {
  agenda: PublicAgenda
  minutes: PublicAgendaMinutes | null
  attendance: PublicAttendanceSummary | null
  gallery: RelatedPublicGallery | null
}

type AgendaRow = {
  id: string
  reference_code: string
  title: string
  slug: string
  description: string
  location: string
  start_at: string
  end_at: string
  status: string
  created_at: string
  updated_at: string
}

type MinutesRow = {
  id: string
  agenda_id: string
  content: string
  updated_at: string
}

type AttendanceRow = {
  agenda_id: string
  tracked_houses: number
  present_houses: number
  excused_houses: number
  absent_houses: number
  attendance_percentage: number
}

type GalleryRow = {
  id: string
  agenda_id: string
  title: string
  slug: string
  description: string
  photo_count: number
  published_at: string | null
}

const agendaSelect = [
  'id',
  'reference_code',
  'title',
  'slug',
  'description',
  'location',
  'start_at',
  'end_at',
  'status',
  'created_at',
  'updated_at',
].join(',')

export class PublicAgendaServiceError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message)
    this.name = 'PublicAgendaServiceError'
  }
}

function numberValue(value: unknown) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function agendaStatus(value: string): PublicAgendaStatus {
  if (value === 'ongoing' || value === 'completed') return value
  return 'upcoming'
}

function mapAgenda(row: AgendaRow): PublicAgenda {
  return {
    id: row.id,
    referenceCode: row.reference_code,
    title: row.title,
    slug: row.slug,
    description: row.description,
    location: row.location,
    startAt: row.start_at,
    endAt: row.end_at,
    status: agendaStatus(row.status),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapMinutes(row: MinutesRow): PublicAgendaMinutes {
  return {
    id: row.id,
    agendaId: row.agenda_id,
    content: row.content,
    updatedAt: row.updated_at,
  }
}

function mapAttendance(row: AttendanceRow): PublicAttendanceSummary {
  return {
    agendaId: row.agenda_id,
    trackedHouses: numberValue(row.tracked_houses),
    presentHouses: numberValue(row.present_houses),
    excusedHouses: numberValue(row.excused_houses),
    absentHouses: numberValue(row.absent_houses),
    attendancePercentage: numberValue(row.attendance_percentage),
  }
}

function mapGallery(row: GalleryRow): RelatedPublicGallery {
  return {
    id: row.id,
    agendaId: row.agenda_id,
    title: row.title,
    slug: row.slug,
    description: row.description,
    photoCount: numberValue(row.photo_count),
    publishedAt: row.published_at,
  }
}

function serviceError(error: { code?: string; message?: string } | null, fallback: string) {
  return new PublicAgendaServiceError(
    friendlyDatabaseError(error?.message ?? error?.code, fallback, { audience: 'public' }),
    error?.code,
  )
}

export function createPublicAgendaService(client: SupabaseClient | null = supabase) {
  function requireClient() {
    if (!client) {
      throw new PublicAgendaServiceError(
        'Agenda publik belum dapat dimuat. Silakan coba kembali beberapa saat lagi.',
        'SUPABASE_NOT_CONFIGURED',
      )
    }
    return client
  }

  return {
    async list(): Promise<PublicAgenda[]> {
      const database = requireClient()
      const { data, error } = await database
        .from('public_agendas')
        .select(agendaSelect)
        .order('start_at', { ascending: true })

      if (error) throw serviceError(error, 'Agenda publik gagal dimuat.')
      return ((data ?? []) as unknown as AgendaRow[]).map(mapAgenda)
    },

    async getBySlug(slug: string): Promise<PublicAgendaDetail | null> {
      const database = requireClient()
      const { data: agendaData, error: agendaError } = await database
        .from('public_agendas')
        .select(agendaSelect)
        .eq('slug', slug)
        .maybeSingle()

      if (agendaError) throw serviceError(agendaError, 'Detail agenda gagal dimuat.')
      if (!agendaData) return null

      const agenda = mapAgenda(agendaData as unknown as AgendaRow)
      const [minutesResult, attendanceResult, galleryResult] = await Promise.all([
        database
          .from('public_agenda_minutes')
          .select('id,agenda_id,content,updated_at')
          .eq('agenda_id', agenda.id)
          .maybeSingle(),
        database
          .from('public_attendance_summary')
          .select('agenda_id,tracked_houses,present_houses,excused_houses,absent_houses,attendance_percentage')
          .eq('agenda_id', agenda.id)
          .maybeSingle(),
        database
          .from('public_gallery_albums')
          .select('id,agenda_id,title,slug,description,photo_count,published_at')
          .eq('agenda_id', agenda.id)
          .order('published_at', { ascending: false, nullsFirst: false })
          .limit(1),
      ])

      if (minutesResult.error) throw serviceError(minutesResult.error, 'Notulen publik gagal dimuat.')
      if (attendanceResult.error) throw serviceError(attendanceResult.error, 'Rekap kehadiran gagal dimuat.')
      if (galleryResult.error) throw serviceError(galleryResult.error, 'Album kegiatan gagal dimuat.')

      const galleryRow = (galleryResult.data?.[0] ?? null) as GalleryRow | null
      return {
        agenda,
        minutes: minutesResult.data ? mapMinutes(minutesResult.data as unknown as MinutesRow) : null,
        attendance: attendanceResult.data
          ? mapAttendance(attendanceResult.data as unknown as AttendanceRow)
          : null,
        gallery: galleryRow ? mapGallery(galleryRow) : null,
      }
    },

    async submitCheckinRequest({
      slug,
      qrToken,
      houseNumber,
      honeypot,
    }: {
      slug: string
      qrToken: string
      houseNumber: string
      honeypot: string
    }): Promise<void> {
      const database = requireClient()
      const { error } = await database.rpc('submit_agenda_checkin_request', {
        p_agenda_slug: slug,
        p_qr_token: qrToken,
        p_house_number: houseNumber,
        p_honeypot: honeypot,
      })

      if (error) {
        throw new PublicAgendaServiceError(
          'Permintaan check-in tidak dapat diproses. Periksa kembali tautan dan nomor rumah.',
          error.code,
        )
      }
    },
  }
}

export const publicAgendaService = createPublicAgendaService()
