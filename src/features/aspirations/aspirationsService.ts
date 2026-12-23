import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import { optimizeMediaFile } from '../media/mediaPipeline'
import type {
  Aspiration,
  AspirationModerationInput,
  AspirationsAdminService,
  PublicAspirationFilter,
  PublicAspirationsService,
  PublicAspirationSort,
} from './types'

type AspirationRow = {
  id: string
  content: string
  attachment_media_id: string | null
  reporter_house_number?: string | null
  reporter_name?: string | null
  status: 'new' | 'completed' | 'closed'
  is_public?: boolean
  official_response: string | null
  responded_at: string | null
  vote_score: number
  upvotes: number
  downvotes: number
  created_at: string
  updated_at: string
}

function requireSupabase(publicFacing = false) {
  if (!supabase) {
    throw new Error(publicFacing ? 'Aspirasi Warga belum dapat digunakan. Silakan coba kembali beberapa saat lagi.' : 'Supabase belum dikonfigurasi untuk Aspirasi Warga.')
  }
  return supabase
}

function checkError(error: { message: string; code?: string } | null, fallback: string, publicFacing = false) {
  if (!error) return
  if (error.code === '23505') throw new Error('Perangkat ini sudah mengirim aspirasi hari ini. Silakan kembali besok.')
  throw new Error(friendlyDatabaseError(
    error.message,
    fallback,
    publicFacing ? { audience: 'public' } : undefined,
  ))
}

function mapAspiration(row: AspirationRow): Aspiration {
  return {
    id: row.id,
    content: row.content,
    attachmentMediaId: row.attachment_media_id,
    reporterHouseNumber: row.reporter_house_number ?? null,
    reporterName: row.reporter_name ?? null,
    status: row.status,
    isPublic: row.is_public ?? true,
    officialResponse: row.official_response,
    respondedAt: row.responded_at,
    voteScore: Number(row.vote_score),
    upvotes: Number(row.upvotes),
    downvotes: Number(row.downvotes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export const aspirationsAdminService: AspirationsAdminService = {
  async list() {
    const { data, error } = await requireSupabase().rpc('list_aspirations_admin')
    checkError(error, 'Daftar aspirasi gagal dimuat.')
    return ((data ?? []) as AspirationRow[]).map(mapAspiration)
  },

  async moderate(id: string, input: AspirationModerationInput) {
    const { error } = await requireSupabase().rpc('moderate_aspiration', {
      p_aspiration_id: id,
      p_status: input.status,
      p_is_public: input.isPublic,
      p_official_response: input.officialResponse,
    })
    checkError(error, 'Aspirasi gagal diperbarui.')
  },

  async softDelete(id: string) {
    const { error } = await requireSupabase().rpc('soft_delete_aspiration', { p_aspiration_id: id })
    checkError(error, 'Aspirasi gagal dipindahkan ke Trash.')
  },
}

function publicQuery(sort: PublicAspirationSort, filter: PublicAspirationFilter) {
  let query = requireSupabase(true).from('public_aspirations').select('*')
  if (filter !== 'all') query = query.eq('status', filter)
  return sort === 'popular'
    ? query.order('vote_score', { ascending: false }).order('created_at', { ascending: false })
    : query.order('created_at', { ascending: false })
}

export const publicAspirationsService: PublicAspirationsService = {
  async list(sort, filter) {
    const { data, error } = await publicQuery(sort, filter)
    checkError(error, 'Aspirasi publik gagal dimuat.', true)
    return ((data ?? []) as AspirationRow[]).map(mapAspiration)
  },

  async submit(input) {
    const database = requireSupabase(true)
    const body = new FormData()
    body.append('content', input.content.trim())
    body.append('house_number', input.houseNumber)
    body.append('anonymous_token', input.anonymousToken)
    body.append('honeypot', input.honeypot)
    if (input.attachmentFile) {
      const optimized = await optimizeMediaFile(input.attachmentFile)
      body.append('source_size', String(input.attachmentFile.size))
      body.append('original_filename', input.attachmentFile.name)
      body.append('width', String(optimized.width))
      body.append('height', String(optimized.height))
      body.append('thumbnail', optimized.variants.thumbnail, 'thumbnail.webp')
      body.append('medium', optimized.variants.medium, 'medium.webp')
      body.append('large', optimized.variants.large, 'large.webp')
    }
    const result = await database.functions.invoke('submit-aspiration', { body })
    const response = result.data as { id?: string; error?: string } | null
    if (result.error) {
      const context = result.error.context
      if (context instanceof Response && context.status === 409) {
        const detail = await context.json().catch(() => null)
        if (detail?.code === 'DAILY_LIMIT') {
          throw new Error('Perangkat ini sudah mengirim aspirasi hari ini. Aspirasi baru belum terkirim. Silakan kembali besok.')
        }
      }
      throw new Error(friendlyDatabaseError(
        response?.error,
        'Aspirasi gagal dikirim. Silakan coba kembali.',
        { audience: 'public' },
      ))
    }
    if (!response?.id) {
      throw new Error(friendlyDatabaseError(
        response?.error,
        'Aspirasi gagal dikirim.',
        { audience: 'public' },
      ))
    }
    return response.id
  },

  async vote(input) {
    const { data, error } = await requireSupabase(true).rpc('cast_aspiration_vote', {
      p_aspiration_id: input.aspirationId,
      p_anonymous_token: input.anonymousToken,
      p_vote: input.vote,
    })
    checkError(error, 'Vote gagal disimpan.', true)
    return Number(data ?? 0)
  },
}
