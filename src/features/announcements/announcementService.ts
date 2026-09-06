import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import type {
  Announcement,
  AnnouncementAdminService,
  AnnouncementInput,
  PublicAnnouncement,
  PublicAnnouncementService,
} from './types'

type DatabaseError = { message: string; code?: string }
type Result = { data: unknown; error: DatabaseError | null }
type Query = PromiseLike<Result> & {
  select: (columns?: string) => Query
  is: (column: string, value: null) => Query
  eq: (column: string, value: unknown) => Query
  order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => Query
  maybeSingle: () => Promise<Result>
}
type Client = { from: (table: string) => Query; rpc: (name: string, args: Record<string, unknown>) => Promise<Result> }

type AdminRow = {
  id: string
  title: string
  slug: string
  content: string
  attachment_media_id: string | null
  is_pinned: boolean
  is_published: boolean
  publish_from: string | null
  publish_until: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}

type PublicRow = Omit<AdminRow, 'is_published'> & { is_archived: boolean; is_active: boolean }

function client(publicFacing = false) {
  if (!supabase) {
    throw new Error(publicFacing ? 'Info Warga belum dapat dimuat. Silakan coba kembali beberapa saat lagi.' : 'Supabase belum dikonfigurasi untuk Pengumuman.')
  }
  return supabase as unknown as Client
}

function check(result: Result, fallback: string, publicFacing = false) {
  if (!result.error) return result.data
  if (result.error.code === '23505') throw new Error('Slug pengumuman sudah digunakan.')
  throw new Error(friendlyDatabaseError(
    result.error.message,
    fallback,
    publicFacing ? { audience: 'public' } : undefined,
  ))
}

function mapAdmin(row: AdminRow): Announcement {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    content: row.content,
    attachmentMediaId: row.attachment_media_id,
    isPinned: row.is_pinned,
    isPublished: row.is_published,
    publishFrom: row.publish_from,
    publishUntil: row.publish_until,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapPublic(row: PublicRow): PublicAnnouncement {
  return { ...mapAdmin({ ...row, is_published: true }), isArchived: row.is_archived, isActive: row.is_active }
}

function payload(input: AnnouncementInput, id: string | null) {
  return {
    p_title: input.title.trim(),
    p_slug: input.slug.trim(),
    p_content: input.content.trim(),
    p_attachment_media_id: input.attachmentMediaId,
    p_is_pinned: input.isPinned,
    p_is_published: input.isPublished,
    p_publish_from: input.publishFrom,
    p_publish_until: input.publishUntil,
    p_announcement_id: id,
  }
}

export const announcementAdminService: AnnouncementAdminService = {
  async list() {
    const result = await client().from('announcements').select('*').is('deleted_at', null).order('created_at', { ascending: false })
    return ((check(await result, 'Pengumuman gagal dimuat.') ?? []) as AdminRow[]).map(mapAdmin)
  },
  async save(id, input) {
    check(await client().rpc('save_announcement', payload(input, id)), 'Pengumuman gagal disimpan.')
  },
  async softDelete(id) {
    check(await client().rpc('soft_delete_announcement', { p_announcement_id: id }), 'Pengumuman gagal dipindahkan ke Trash.')
  },
  async archiveBulk(ids) {
    if (ids.length === 0) throw new Error('Pilih setidaknya satu pengumuman.')
    check(await client().rpc('archive_announcements_bulk', { p_announcement_ids: ids }), 'Pengumuman gagal diarsipkan.')
  },
}

export const publicAnnouncementService: PublicAnnouncementService = {
  async list(archive) {
    let query = client(true).from('public_announcements').select('*').eq(archive ? 'is_archived' : 'is_active', true)
    query = query.order('is_pinned', { ascending: false }).order('published_at', { ascending: false, nullsFirst: false })
    const result = await query
    return ((check(result, 'Info Warga gagal dimuat.', true) ?? []) as PublicRow[]).map(mapPublic)
  },
  async getBySlug(slug) {
    const result = await client(true).from('public_announcements').select('*').eq('slug', slug).maybeSingle()
    const data = check(result, 'Detail Info Warga gagal dimuat.', true) as PublicRow | null
    return data ? mapPublic(data) : null
  },
}
