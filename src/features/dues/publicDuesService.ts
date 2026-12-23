import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'

type PublicDuesStatusRow = Database['public']['Views']['public_dues_status']['Row']

export type PublicDuesStatus = {
  policy?: string
  houseNumber: string
  period: string
  wasteEligible: boolean
  cashPaid: boolean
  wastePaid: boolean
  cashTotal: number
  wasteTotal: number
}

export class PublicDuesServiceError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message)
    this.name = 'PublicDuesServiceError'
  }
}

function serviceError(error: { code?: string; message?: string } | null) {
  return new PublicDuesServiceError(
    friendlyDatabaseError(error?.message ?? error?.code, 'Data pembayaran warga gagal dimuat.', { audience: 'public' }),
    error?.code,
  )
}

function mapRow(row: PublicDuesStatusRow): PublicDuesStatus {
  return {
    ...(row.cash_policy ? {policy:row.cash_policy} : {}),
    houseNumber: row.house_number ?? '',
    period: row.period ?? '',
    wasteEligible: Boolean(row.waste_eligible),
    cashPaid: Boolean(row.cash_paid),
    wastePaid: Boolean(row.waste_paid),
    cashTotal: Number(row.cash_total ?? 0),
    wasteTotal: Number(row.waste_total ?? 0),
  }
}

export function createPublicDuesService(client: SupabaseClient<Database> | null = supabase) {
  return {
    async list(): Promise<PublicDuesStatus[]> {
      if (!client) {
        throw new PublicDuesServiceError(
          'Data pembayaran warga belum dapat dimuat. Silakan coba kembali beberapa saat lagi.',
          'SUPABASE_NOT_CONFIGURED',
        )
      }

      const { data, error } = await client
        .from('public_dues_status')
        .select('house_number,period,waste_eligible,cash_paid,waste_paid,cash_total,waste_total,cash_policy')

      if (error) throw serviceError(error)
      return ((data ?? []) as unknown as PublicDuesStatusRow[])
        .map(mapRow)
        .sort((left, right) => left.houseNumber.localeCompare(right.houseNumber, 'id', { numeric: true }))
    },
  }
}

export const publicDuesService = createPublicDuesService()
