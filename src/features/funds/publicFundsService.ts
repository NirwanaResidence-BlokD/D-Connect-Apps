import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'

type PublicFundActivityRow = Database['public']['Views']['public_fund_activities']['Row']
type PublicFundTransactionRow = Database['public']['Views']['public_fund_transactions']['Row']

export type PublicFundActivity = {
  id: string
  kind: 'activity' | 'general_public'
  title: string
  slug: string
  description: string
  targetAmount: number | null
  deadline: string | null
  totalIncome: number
  totalExpense: number
  balance: number
  paymentConfig: Json
  createdAt: string
  updatedAt: string
}

export type PublicFundTransaction = {
  id: string
  fundActivityId: string
  direction: 'income' | 'expense'
  amount: number
  description: string
  publicSourceCategory: string | null
  receiptMediaId: string | null
  transactionAt: string
  createdAt: string
  updatedAt: string
}

export type PublicFundDetail = {
  activity: PublicFundActivity
  transactions: PublicFundTransaction[]
}

const activitySelect = [
  'id',
  'title',
  'slug',
  'description',
  'target_amount',
  'deadline',
  'total_income',
  'total_expense',
  'balance',
  'payment_config',
  'created_at',
  'updated_at',
  'fund_kind',
].join(',')

const transactionSelect = [
  'id',
  'fund_activity_id',
  'direction',
  'amount',
  'description',
  'public_source_category',
  'receipt_media_id',
  'transaction_at',
  'created_at',
  'updated_at',
].join(',')

export class PublicFundsServiceError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message)
    this.name = 'PublicFundsServiceError'
  }
}

function amount(value: unknown) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function mapActivity(row: PublicFundActivityRow): PublicFundActivity {
  return {
    id: row.id,
    kind: row.fund_kind,
    title: row.title,
    slug: row.slug,
    description: row.description,
    targetAmount: row.target_amount === null ? null : amount(row.target_amount),
    deadline: row.deadline,
    totalIncome: amount(row.total_income),
    totalExpense: amount(row.total_expense),
    balance: amount(row.balance),
    paymentConfig: row.payment_config,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapTransaction(row: PublicFundTransactionRow): PublicFundTransaction {
  return {
    id: row.id,
    fundActivityId: row.fund_activity_id,
    direction: row.direction,
    amount: amount(row.amount),
    description: row.description,
    publicSourceCategory: row.public_source_category,
    receiptMediaId: row.receipt_media_id,
    transactionAt: row.transaction_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function serviceError(error: { code?: string; message?: string } | null, fallback: string) {
  return new PublicFundsServiceError(
    friendlyDatabaseError(error?.message ?? error?.code, fallback, { audience: 'public' }),
    error?.code,
  )
}

export function createPublicFundsService(client: SupabaseClient<Database> | null = supabase) {
  function requireClient() {
    if (!client) {
      throw new PublicFundsServiceError(
        'Dana kegiatan belum dapat dimuat. Silakan coba kembali beberapa saat lagi.',
        'SUPABASE_NOT_CONFIGURED',
      )
    }
    return client
  }

  return {
    async list(): Promise<PublicFundActivity[]> {
      const database = requireClient()
      const { data, error } = await database
        .from('public_fund_activities')
        .select(activitySelect)
        .order('created_at', { ascending: false })

      if (error) throw serviceError(error, 'Dana kegiatan gagal dimuat.')
      return ((data ?? []) as unknown as PublicFundActivityRow[]).map(mapActivity)
    },

    async getBySlug(slug: string): Promise<PublicFundDetail | null> {
      const database = requireClient()
      const { data: activityData, error: activityError } = await database
        .from('public_fund_activities')
        .select(activitySelect)
        .eq('slug', slug)
        .maybeSingle()

      if (activityError) throw serviceError(activityError, 'Rincian dana kegiatan gagal dimuat.')
      if (!activityData) return null

      const activity = mapActivity(activityData as unknown as PublicFundActivityRow)
      const { data: transactionData, error: transactionError } = await database
        .from('public_fund_transactions')
        .select(transactionSelect)
        .eq('fund_activity_id', activity.id)
        .order('transaction_at', { ascending: false })

      if (transactionError) throw serviceError(transactionError, 'Riwayat transaksi gagal dimuat.')
      return {
        activity,
        transactions: ((transactionData ?? []) as unknown as PublicFundTransactionRow[]).map(mapTransaction),
      }
    },
  }
}

export const publicFundsService = createPublicFundsService()
