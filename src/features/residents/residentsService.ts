import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import {
  statusNeedsHousehold,
  type HouseStatus,
  type ResidentFormValues,
  type ResidentHousehold,
  type ResidentRecord,
} from './types'
import type { ResidentImportPayloadRow } from './residentImport'

type HouseholdRow = {
  id: string
  head_name: string
  whatsapp: string | null
  emergency_contact: string | null
  spouse_count: number
  spouse_data: unknown
  children_count: number
  family_data: unknown
  active_from: string
  active_until: string | null
  is_active: boolean
  deleted_at: string | null
}

type HouseRow = {
  id: string
  house_number: string
  status: HouseStatus
  participates_waste_fee: boolean
  updated_at: string
  resident_households: HouseholdRow[] | HouseholdRow | null
}

const residentSelect = `
  id,
  house_number,
  status,
  participates_waste_fee,
  updated_at,
  resident_households (
    id,
    head_name,
    whatsapp,
    emergency_contact,
    spouse_count,
    spouse_data,
    children_count,
    family_data,
    active_from,
    active_until,
    is_active,
    deleted_at
  )
`

export class ResidentsServiceError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message)
    this.name = 'ResidentsServiceError'
  }
}

export type ResidentImportRpcResult = {
  importedCount: number
  houseIds: string[]
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function asSpouseData(value: unknown): Array<{ name?: string }> {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is { name?: string } => Boolean(item && typeof item === 'object'))
}

function mapHousehold(row: HouseholdRow): ResidentHousehold {
  return {
    id: row.id,
    headName: row.head_name,
    whatsapp: row.whatsapp,
    emergencyContact: row.emergency_contact,
    spouseCount: row.spouse_count,
    spouseData: asSpouseData(row.spouse_data),
    childrenCount: row.children_count,
    familyData: asObject(row.family_data),
    activeFrom: row.active_from,
    activeUntil: row.active_until,
    isActive: row.is_active,
  }
}

export function mapResidentRow(row: HouseRow): ResidentRecord {
  const households = (Array.isArray(row.resident_households)
    ? row.resident_households
    : row.resident_households ? [row.resident_households] : [])
    .filter((household) => !household.deleted_at)
    .sort((left, right) => right.active_from.localeCompare(left.active_from))
  const activeHousehold = households.find((household) => household.is_active) ?? null
  const history = households.filter((household) => !household.is_active).map(mapHousehold)

  return {
    houseId: row.id,
    houseNumber: row.house_number,
    status: row.status,
    participatesWasteFee: row.participates_waste_fee,
    household: activeHousehold ? mapHousehold(activeHousehold) : null,
    history,
    historyCount: history.length,
    updatedAt: row.updated_at,
  }
}

export function sortResidents(records: ResidentRecord[]) {
  return [...records].sort((left, right) => {
    const leftNumber = Number(left.houseNumber.slice(1))
    const rightNumber = Number(right.houseNumber.slice(1))
    return leftNumber - rightNumber
  })
}

function cleanOptional(value: string) {
  const clean = value.trim()
  return clean || null
}

function householdPayload(values: ResidentFormValues) {
  return {
    head_name: values.headName.trim(),
    whatsapp: cleanOptional(values.whatsapp),
    emergency_contact: cleanOptional(values.emergencyContact),
    spouse_count: values.spouseCount,
    spouse_data: values.spouseName.trim() ? [{ name: values.spouseName.trim() }] : [],
    children_count: values.childrenCount,
    family_data: values.familyNotes.trim() ? { notes: values.familyNotes.trim() } : {},
    active_from: values.activeFrom,
    active_until: null,
    is_active: true,
  }
}

function saveRpcPayload(values: ResidentFormValues, record?: ResidentRecord) {
  const household = householdPayload(values)
  return {
    p_house_number: values.houseNumber,
    p_status: values.status,
    p_participates_waste_fee: values.participatesWasteFee,
    p_house_id: record?.houseId ?? null,
    p_household_id: record?.household?.id ?? null,
    p_head_name: statusNeedsHousehold(values.status) ? household.head_name : null,
    p_whatsapp: household.whatsapp,
    p_emergency_contact: household.emergency_contact,
    p_spouse_count: household.spouse_count,
    p_spouse_data: household.spouse_data,
    p_children_count: household.children_count,
    p_family_data: household.family_data,
    p_active_from: values.activeFrom,
    p_record_replacement: values.recordAsReplacement,
  }
}

function serviceError(error: { message: string; code?: string } | null, fallback: string) {
  if (!error) return new ResidentsServiceError(fallback)
  if (error.code === '23505') {
    return new ResidentsServiceError('Nomor rumah tersebut sudah terdaftar.', error.code)
  }
  if (error.code === '42501') {
    return new ResidentsServiceError('Akun ini tidak memiliki izin untuk melakukan tindakan tersebut.', error.code)
  }
  if (error.code === 'PGRST202' || error.code === 'PGRST205' || error.code === '42P01') {
    return new ResidentsServiceError('API Data Warga belum tersedia. Terapkan seluruh migration Supabase terlebih dahulu.', error.code)
  }
  return new ResidentsServiceError(error.message || fallback, error.code)
}

function importServiceError(error: { message: string; code?: string } | null) {
  if (error?.code === '23505') {
    const message = error.message.includes('Nomor rumah')
      ? error.message
      : 'Satu atau beberapa nomor rumah sudah tersedia atau muncul lebih dari sekali.'
    return new ResidentsServiceError(message, error.code)
  }
  return serviceError(error, 'Data warga gagal diimpor.')
}

export function createResidentsRepository(client: SupabaseClient | null = supabase) {
  function requireClient() {
    if (!client) {
      throw new ResidentsServiceError(
        'Supabase belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY untuk memuat Data Warga.',
        'SUPABASE_NOT_CONFIGURED',
      )
    }
    return client
  }

  return {
    async list(): Promise<ResidentRecord[]> {
      const database = requireClient()
      const { data, error } = await database
        .from('houses')
        .select(residentSelect)
        .is('deleted_at', null)

      if (error) throw serviceError(error, 'Data warga gagal dimuat.')
      return sortResidents(((data ?? []) as unknown as HouseRow[]).map(mapResidentRow))
    },

    async create(values: ResidentFormValues): Promise<void> {
      const database = requireClient()
      const { error } = await database.rpc('save_resident_house', saveRpcPayload(values))
      if (error) throw serviceError(error, 'Data warga gagal ditambahkan.')
    },

    async update(record: ResidentRecord, values: ResidentFormValues): Promise<void> {
      const database = requireClient()
      const { error } = await database.rpc('save_resident_house', saveRpcPayload(values, record))
      if (error) throw serviceError(error, 'Data warga gagal diperbarui.')
    },

    async softDelete(record: ResidentRecord): Promise<void> {
      const database = requireClient()
      const { error } = await database.rpc('soft_delete_resident_house', { p_house_id: record.houseId })
      if (error) throw serviceError(error, 'Data rumah gagal dipindahkan ke Trash.')
    },

    async importRows(rows: ResidentImportPayloadRow[]): Promise<ResidentImportRpcResult> {
      const database = requireClient()
      const { data, error } = await database.rpc('import_resident_houses', { p_rows: rows })
      if (error) throw importServiceError(error)

      const result = (Array.isArray(data) ? data[0] : data) as {
        imported_count?: unknown
        house_ids?: unknown
      } | null
      return {
        importedCount: typeof result?.imported_count === 'number' ? result.imported_count : rows.length,
        houseIds: Array.isArray(result?.house_ids)
          ? result.house_ids.filter((value): value is string => typeof value === 'string')
          : [],
      }
    },
  }
}

export const residentsRepository = createResidentsRepository()
