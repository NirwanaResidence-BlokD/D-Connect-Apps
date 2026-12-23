import { supabase } from '../../lib/supabase'
import type {
  DuesCategory,
  DuesDataService,
  DuesHouse,
  DuesPaymentBatchInput,
  DuesPayment,
  DuesPeriodRate,
  DuesRateInput,
  DuesResidentContact,
} from './types'

type CategoryRow = {
  id: string
  type: DuesCategory['type']
  name: string
  default_amount: number | string
  active_from: string
  is_active: boolean
}

type RateRow = {
  id: string
  category_id: string
  period: string
  amount: number | string
}

type DirectoryRow = {
  house_id: string
  house_number: string
  status: DuesHouse['status']
  participates_waste_fee: boolean
  head_name: string | null
  whatsapp: string | null
}

type PaymentRow = {
  id: string
  house_id: string
  category_id: string
  period: string
  amount: number | string
  paid_at: string
  payment_method: DuesPayment['paymentMethod']
  note: string | null
  batch_id: string | null
}

function getClient() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi untuk memuat data iuran.')
  return supabase
}

function errorMessage(error: { message: string } | null, fallback: string) {
  return error ? `${fallback}: ${error.message}` : fallback
}

function mapCategory(row: CategoryRow): DuesCategory {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    defaultAmount: Number(row.default_amount),
    activeFrom: row.active_from,
    isActive: row.is_active,
  }
}

function mapRate(row: RateRow): DuesPeriodRate {
  return {
    id: row.id,
    categoryId: row.category_id,
    period: row.period,
    amount: Number(row.amount),
  }
}

function mapHouse(row: DirectoryRow): DuesHouse {
  return {
    id: row.house_id,
    houseNumber: row.house_number,
    status: row.status,
    participatesWasteFee: row.participates_waste_fee,
  }
}

function mapPayment(row: PaymentRow): DuesPayment {
  return {
    id: row.id,
    houseId: row.house_id,
    categoryId: row.category_id,
    period: row.period,
    amount: Number(row.amount),
    paidAt: row.paid_at,
    paymentMethod: row.payment_method,
    note: row.note,
    batchId: row.batch_id,
  }
}

function mapContact(row: DirectoryRow): DuesResidentContact {
  return {
    houseId: row.house_id,
    headName: row.head_name ?? row.house_number,
    whatsapp: row.whatsapp,
  }
}

export const duesService: DuesDataService = {
  async startCombined(amount, exemptIds) {
    const {error} = await getClient().rpc('start_combined_dues', {
      p_amount: amount, p_exempt: exemptIds, p_accept_advances: true,
    })
    if (error) throw new Error(error.message)
  },

  async loadSnapshot() {
    const client = getClient()
    const [categoryResult, rateResult, directoryResult, paymentResult, policy] = await Promise.all([
      client
        .from('dues_categories')
        .select('id,type,name,default_amount,active_from,is_active')
        .is('deleted_at', null)
        .eq('is_active', true)
        .order('type')
        .order('name'),
      client
        .from('dues_period_rates')
        .select('id,category_id,period,amount')
        .is('deleted_at', null)
        .order('period'),
      client.rpc('list_dues_house_directory'),
      client
        .from('dues_payments')
        .select('id,house_id,category_id,period,amount,paid_at,payment_method,note,batch_id')
        .is('deleted_at', null)
        .order('paid_at', { ascending: false }),
      client.rpc('combined_dues_exemptions'),
    ])

    if (categoryResult.error) throw new Error(errorMessage(categoryResult.error, 'Kategori iuran gagal dimuat'))
    if (rateResult.error) throw new Error(errorMessage(rateResult.error, 'Nominal per periode gagal dimuat'))
    if (directoryResult.error) throw new Error(errorMessage(directoryResult.error, 'Direktori rumah iuran gagal dimuat'))
    if (paymentResult.error) throw new Error(errorMessage(paymentResult.error, 'Pembayaran iuran gagal dimuat'))

    if (policy.error) throw new Error('Pengaturan kas gabungan gagal dimuat.')
    const directory = directoryResult.data as DirectoryRow[]
    return {
      combinedExemptIds: policy.data ?? undefined,
      categories: (categoryResult.data as CategoryRow[]).map(mapCategory),
      rates: (rateResult.data as RateRow[]).map(mapRate),
      houses: directory.map(mapHouse),
      contacts: directory.filter((row) => row.head_name || row.whatsapp).map(mapContact),
      payments: (paymentResult.data as PaymentRow[]).map(mapPayment),
    }
  },

  async markPaid(input: DuesPaymentBatchInput) {
    if (input.periods.length === 0) throw new Error('Pilih setidaknya satu periode pembayaran.')
    const client = getClient()
    const { error } = await client.rpc('record_dues_payments', {
      p_house_id: input.houseId,
      p_category_id: input.categoryId,
      p_periods: input.periods,
      p_paid_at: input.paidAt,
      p_payment_method: input.paymentMethod,
      p_note: input.note,
    })

    if (error) throw new Error(errorMessage(error, 'Pembayaran gagal dicatat'))
  },

  async markPaidBulk(input) {
    if (input.houseIds.length === 0) throw new Error('Pilih setidaknya satu rumah.')
    const client = getClient()
    const { error } = await client.rpc('record_dues_payments_bulk', {
      p_house_ids: input.houseIds,
      p_category_id: input.categoryId,
      p_period: input.period,
      p_paid_at: input.paidAt,
      p_payment_method: input.paymentMethod,
      p_note: input.note,
    })
    if (error) throw new Error(errorMessage(error, 'Pembayaran massal gagal dicatat'))
  },

  async correctPayment(paymentId: string) {
    const client = getClient()
    const { error } = await client.rpc('correct_dues_payment', {
      p_payment_id: paymentId,
    })

    if (error) throw new Error(errorMessage(error, 'Koreksi pembayaran gagal disimpan'))
  },

  async setPeriodRate(input: DuesRateInput) {
    const client = getClient()
    const { error } = await client.rpc('set_dues_period_rate', {
      p_category_id: input.categoryId,
      p_period: input.period,
      p_amount: input.amount,
    })
    if (error) throw new Error(errorMessage(error, 'Nominal iuran gagal diperbarui'))
  },
}
