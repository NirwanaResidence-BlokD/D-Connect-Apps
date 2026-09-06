import { describe, expect, it } from 'vitest'
import { buildResidentsCsv } from './residentsExport'
import type { ResidentRecord } from './types'

describe('residents export', () => {
  it('includes private household fields only for the selected records', () => {
    const record: ResidentRecord = {
      houseId: 'house-d26',
      houseNumber: 'D26',
      status: 'occupied',
      participatesWasteFee: true,
      household: {
        id: 'household-d26',
        headName: 'Azriel Akbar Firmansyah',
        whatsapp: '085155053882',
        emergencyContact: '085718085711',
        spouseCount: 1,
        spouseData: [],
        childrenCount: 2,
        familyData: {},
        activeFrom: '2026-08-15',
        activeUntil: null,
        isActive: true,
      },
      history: [],
      historyCount: 0,
      updatedAt: '2026-08-15T00:00:00Z',
    }

    const csv = buildResidentsCsv([record])
    expect(csv).toContain('D26,Dihuni,Azriel Akbar Firmansyah,085155053882,085718085711,1,2,4,Ya')
  })
})
