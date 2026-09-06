import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import type { DashboardLiveService, DashboardOverview, DashboardSearchResult, DashboardNotification } from './types'

type Result = { data: unknown; error: { message: string } | null }
type Client = { rpc: (name: string, args?: Record<string, unknown>) => Promise<Result> }

function client() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi untuk dashboard live.')
  return supabase as unknown as Client
}

function data(result: Result, fallback: string) {
  if (result.error) throw new Error(friendlyDatabaseError(result.error.message, fallback))
  return result.data
}

function numberValue(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function mapOverview(value: unknown): DashboardOverview {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
  const residents = raw.residents as Record<string, unknown> | undefined
  const dues = raw.dues as Record<string, unknown> | undefined
  const funds = raw.funds as Record<string, unknown> | undefined
  const agenda = raw.next_agenda as Record<string, unknown> | undefined
  const activity = Array.isArray(raw.recent_activity) ? raw.recent_activity as Record<string, unknown>[] : []
  return {
    residents: residents ? { totalHouses: numberValue(residents.total_houses), occupiedHouses: numberValue(residents.occupied_houses) } : null,
    dues: dues ? { paidHouses: numberValue(dues.paid_houses), totalAmount: numberValue(dues.total_amount), period: String(dues.period ?? '') } : null,
    funds: funds ? { activeActivities: numberValue(funds.active_activities), balance: numberValue(funds.balance) } : null,
    nextAgenda: agenda ? { id: String(agenda.id), referenceCode: String(agenda.reference_code), title: String(agenda.title), slug: String(agenda.slug), location: String(agenda.location), startAt: String(agenda.start_at), endAt: String(agenda.end_at) } : null,
    newAspirations: raw.new_aspirations === undefined ? null : numberValue(raw.new_aspirations),
    activeAnnouncements: raw.active_announcements === undefined ? null : numberValue(raw.active_announcements),
    recentActivity: activity.map((item) => ({ id: numberValue(item.id), action: String(item.action), module: String(item.module), entityId: item.entity_id ? String(item.entity_id) : null, actorDisplayName: item.actor_display_name ? String(item.actor_display_name) : null, actorEmail: item.actor_email ? String(item.actor_email) : null, createdAt: String(item.created_at) })),
  }
}

export const dashboardLiveService: DashboardLiveService = {
  async overview() {
    return mapOverview(data(await client().rpc('dashboard_overview'), 'Ringkasan dashboard gagal dimuat.'))
  },
  async search(query) {
    const rows = (data(await client().rpc('dashboard_global_search', { p_query: query, p_limit: 20 }), 'Pencarian dashboard gagal.') ?? []) as Array<Record<string, unknown>>
    return rows.map((row): DashboardSearchResult => ({ module: String(row.module), entityId: String(row.entity_id), title: String(row.title), subtitle: String(row.subtitle), path: String(row.path), occurredAt: String(row.occurred_at) }))
  },
  async notifications() {
    const rows = (data(await client().rpc('dashboard_notifications', { p_limit: 20 }), 'Notifikasi gagal dimuat.') ?? []) as Array<Record<string, unknown>>
    return rows.map((row): DashboardNotification => ({ id: String(row.notification_id), module: String(row.module), title: String(row.title), message: String(row.message), path: String(row.path), createdAt: String(row.created_at) }))
  },
}

export const dashboardDemoService: DashboardLiveService = {
  async overview() {
    return { residents: { totalHouses: 40, occupiedHouses: 37 }, dues: { paidHouses: 32, totalAmount: 960_000, period: '2026-08-01' }, funds: { activeActivities: 1, balance: 4_850_000 }, nextAgenda: { id: 'agenda-demo', referenceCode: 'NRBD-RAPAT-10-08-2026', title: 'Rapat Persiapan HUT RI', slug: 'rapat-persiapan-hut-ri', location: 'Pos Warga Blok D', startAt: '2026-08-12T12:30:00Z', endAt: '2026-08-12T14:00:00Z' }, newAspirations: 7, activeAnnouncements: 3, recentActivity: [] }
  },
  async search() { return [] },
  async notifications() { return [] },
}
