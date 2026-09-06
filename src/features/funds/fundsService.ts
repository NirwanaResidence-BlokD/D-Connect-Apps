import type { Json } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import { applyFundTotals } from './fundsDomain'
import type {
  FundActivityInput,
  FundPaymentOverride,
  FundsDataService,
  FundTransaction,
  FundTransactionInput,
  FundTransferInput,
} from './types'

function requireSupabase() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi untuk Dana Kegiatan.')
  return supabase
}

function databaseError(error: { message: string } | null, fallback: string) {
  if (error) throw new Error(friendlyDatabaseError(error.message, fallback))
}

function toPaymentOverride(value: Json | null): FundPaymentOverride | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as FundPaymentOverride
    : null
}

function mapTransaction(row: {
  id: string
  fund_activity_id: string
  direction: 'income' | 'expense'
  amount: number
  description: string
  public_source_category: string | null
  receipt_media_id: string | null
  is_receipt_public: boolean
  internal_note: string | null
  transaction_at: string
  created_at: string
  updated_at: string
}): FundTransaction {
  return {
    id: row.id,
    activityId: row.fund_activity_id,
    direction: row.direction,
    amount: Number(row.amount),
    description: row.description,
    publicSourceCategory: row.public_source_category,
    receiptMediaId: row.receipt_media_id,
    isReceiptPublic: row.is_receipt_public,
    internalNote: row.internal_note,
    transactionAt: row.transaction_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function activityPayload(input: FundActivityInput, activityId?: string) {
  return {
    p_title: input.title.trim(),
    p_slug: input.slug.trim(),
    p_description: input.description.trim(),
    p_target_amount: input.targetAmount,
    p_deadline: input.deadline,
    p_payment_config_override: input.paymentConfigOverride as Json | null,
    p_is_public: input.isPublic,
    p_activity_id: activityId ?? null,
  }
}

function transactionPayload(input: FundTransactionInput, transactionId?: string) {
  return {
    p_activity_id: input.activityId,
    p_direction: input.direction,
    p_amount: input.amount,
    p_description: input.description.trim(),
    p_public_source_category: input.publicSourceCategory,
    p_receipt_media_id: input.receiptMediaId,
    p_is_receipt_public: Boolean(input.receiptMediaId && input.isReceiptPublic),
    p_internal_note: input.internalNote,
    p_transaction_at: input.transactionAt,
    p_transaction_id: transactionId ?? null,
  }
}

export const fundsService: FundsDataService = {
  async loadSnapshot() {
    const client = requireSupabase()
    const [activitiesResult, transactionsResult] = await Promise.all([
      client.from('fund_activities').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
      client.from('fund_transactions').select('*').is('deleted_at', null).order('transaction_at', { ascending: false }),
    ])
    databaseError(activitiesResult.error, 'Kegiatan dana gagal dimuat.')
    databaseError(transactionsResult.error, 'Transaksi dana gagal dimuat.')

    const transactions = (transactionsResult.data ?? []).map(mapTransaction)
    const activities = applyFundTotals(
      (activitiesResult.data ?? []).map((row) => ({
        id: row.id,
        kind: row.fund_kind,
        title: row.title,
        slug: row.slug,
        description: row.description,
        targetAmount: row.target_amount === null ? null : Number(row.target_amount),
        deadline: row.deadline,
        paymentConfigOverride: toPaymentOverride(row.payment_config_override),
        isPublic: row.is_public,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
      transactions,
    )
    return { activities, transactions }
  },

  async createActivity(input) {
    const { error } = await requireSupabase().rpc('save_fund_activity', activityPayload(input))
    databaseError(error, 'Kegiatan dana gagal dibuat.')
  },

  async updateActivity(activityId, input) {
    const { error } = await requireSupabase().rpc('save_fund_activity', activityPayload(input, activityId))
    databaseError(error, 'Kegiatan dana gagal diperbarui.')
  },

  async softDeleteActivity(activityId) {
    const { error } = await requireSupabase().rpc('soft_delete_fund_activity', { p_activity_id: activityId })
    databaseError(error, 'Kegiatan dana gagal dipindahkan ke Trash.')
  },

  async createTransaction(input) {
    const { error } = await requireSupabase().rpc('save_fund_transaction', transactionPayload(input))
    databaseError(error, 'Transaksi dana gagal dibuat.')
  },

  async updateTransaction(transactionId, input) {
    const { error } = await requireSupabase().rpc('save_fund_transaction', transactionPayload(input, transactionId))
    databaseError(error, 'Transaksi dana gagal diperbarui.')
  },

  async softDeleteTransaction(transactionId) {
    const { error } = await requireSupabase().rpc('soft_delete_fund_transaction', { p_transaction_id: transactionId })
    databaseError(error, 'Transaksi dana gagal dipindahkan ke Trash.')
  },

  async transferBalance(input: FundTransferInput) {
    const { error } = await requireSupabase().rpc('transfer_fund_balance', {
      p_source_activity_id: input.sourceActivityId,
      p_destination_activity_id: input.destination.kind === 'activity' ? input.destination.activityId : null,
      p_amount: input.amount,
      p_transaction_at: input.transactionAt,
      p_note: input.note,
    })
    databaseError(error, 'Saldo kegiatan gagal dipindahkan.')
  },
}
