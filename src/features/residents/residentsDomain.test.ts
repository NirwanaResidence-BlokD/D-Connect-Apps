import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { residentFormSchema } from './residentSchema'
import { createResidentsRepository, mapResidentRow, sortResidents } from './residentsService'
import type { ResidentRecord } from './types'

describe('resident domain', () => {
  it('requires an active household for occupied and rented houses', () => {
    const result = residentFormSchema.safeParse({
      houseNumber: 'd 12',
      status: 'occupied',
      participatesWasteFee: true,
      headName: '',
      whatsapp: '',
      emergencyContact: '',
      spouseCount: 0,
      spouseName: '',
      childrenCount: 0,
      familyNotes: '',
      activeFrom: '2026-08-10',
      recordAsReplacement: false,
    })

    expect(result.success).toBe(false)
    expect(result.error?.flatten().fieldErrors.headName).toContain(
      'Nama kepala keluarga wajib untuk rumah yang dihuni atau disewakan.',
    )
  })

  it('normalizes the house number and allows vacant houses without a household', () => {
    const result = residentFormSchema.parse({
      houseNumber: 'd 12',
      status: 'vacant',
      participatesWasteFee: false,
      headName: '',
      whatsapp: '',
      emergencyContact: '',
      spouseCount: 0,
      spouseName: '',
      childrenCount: 0,
      familyNotes: '',
      activeFrom: '2026-08-10',
      recordAsReplacement: false,
    })

    expect(result.houseNumber).toBe('D12')
  })

  it('keeps inactive households as history while selecting one active household', () => {
    const record = mapResidentRow({
      id: 'house-2',
      house_number: 'D2',
      status: 'occupied',
      participates_waste_fee: true,
      updated_at: '2026-08-10T08:00:00Z',
      resident_households: [
        {
          id: 'old',
          head_name: 'Penghuni Lama',
          whatsapp: null,
          emergency_contact: null,
          spouse_count: 0,
          spouse_data: [],
          children_count: 0,
          family_data: {},
          active_from: '2024-01-01',
          active_until: '2025-12-31',
          is_active: false,
          deleted_at: null,
        },
        {
          id: 'current',
          head_name: 'Penghuni Baru',
          whatsapp: '081234567890',
          emergency_contact: null,
          spouse_count: 1,
          spouse_data: [{ name: 'Pasangan' }],
          children_count: 2,
          family_data: {},
          active_from: '2026-01-01',
          active_until: null,
          is_active: true,
          deleted_at: null,
        },
      ],
    })

    expect(record.household?.headName).toBe('Penghuni Baru')
    expect(record.history).toHaveLength(1)
    expect(record.history[0].headName).toBe('Penghuni Lama')
  })

  it('sorts house numbers numerically instead of lexicographically', () => {
    const minimal = (houseNumber: string): ResidentRecord => ({
      houseId: houseNumber,
      houseNumber,
      status: 'vacant',
      participatesWasteFee: false,
      household: null,
      history: [],
      historyCount: 0,
      updatedAt: '',
    })

    expect(sortResidents([minimal('D10'), minimal('D2'), minimal('D1')]).map((record) => record.houseNumber))
      .toEqual(['D1', 'D2', 'D10'])
  })

  it('routes all writes through the atomic resident RPCs', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: {}, error: null })
    const repository = createResidentsRepository({ rpc } as unknown as SupabaseClient)
    const values = residentFormSchema.parse({
      houseNumber: 'D7',
      status: 'occupied',
      participatesWasteFee: true,
      headName: 'Bapak Danu',
      whatsapp: '081234567890',
      emergencyContact: '',
      spouseCount: 1,
      spouseName: 'Ibu Dina',
      childrenCount: 2,
      familyNotes: '',
      activeFrom: '2026-08-10',
      recordAsReplacement: false,
    })
    const record: ResidentRecord = {
      houseId: 'house-7',
      houseNumber: 'D7',
      status: 'occupied',
      participatesWasteFee: true,
      household: {
        id: 'household-7',
        headName: 'Bapak Lama',
        whatsapp: null,
        emergencyContact: null,
        spouseCount: 0,
        spouseData: [],
        childrenCount: 0,
        familyData: {},
        activeFrom: '2025-01-01',
        activeUntil: null,
        isActive: true,
      },
      history: [],
      historyCount: 0,
      updatedAt: '',
    }

    await repository.create(values)
    await repository.update(record, { ...values, recordAsReplacement: true })
    await repository.softDelete(record)

    expect(rpc).toHaveBeenNthCalledWith(1, 'save_resident_house', expect.objectContaining({
      p_house_id: null,
      p_household_id: null,
      p_house_number: 'D7',
    }))
    expect(rpc).toHaveBeenNthCalledWith(2, 'save_resident_house', expect.objectContaining({
      p_house_id: 'house-7',
      p_household_id: 'household-7',
      p_record_replacement: true,
    }))
    expect(rpc).toHaveBeenNthCalledWith(3, 'soft_delete_resident_house', { p_house_id: 'house-7' })
  })

  it('sends validated import rows through one atomic RPC call', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: { imported_count: 2, house_ids: ['house-1', 'house-2'] },
      error: null,
    })
    const repository = createResidentsRepository({ rpc } as unknown as SupabaseClient)
    const rows = [
      {
        house_number: 'D1',
        status: 'occupied' as const,
        participates_waste_fee: true,
        head_name: 'Bapak Ahmad',
        whatsapp: null,
        emergency_contact: null,
        spouse_count: 0,
        spouse_data: [],
        children_count: 0,
        family_data: {},
        active_from: '2026-08-10',
      },
      {
        house_number: 'D2',
        status: 'vacant' as const,
        participates_waste_fee: false,
        head_name: null,
        whatsapp: null,
        emergency_contact: null,
        spouse_count: 0,
        spouse_data: [],
        children_count: 0,
        family_data: {},
        active_from: '2026-08-10',
      },
    ]

    await expect(repository.importRows(rows)).resolves.toEqual({
      importedCount: 2,
      houseIds: ['house-1', 'house-2'],
    })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('import_resident_houses', { p_rows: rows })
  })
})
