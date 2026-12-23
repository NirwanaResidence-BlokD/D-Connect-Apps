import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { Database } from '../../lib/database.types'
import { createPublicDuesService, PublicDuesServiceError } from './publicDuesService'

function clientReturning(data: unknown[] | null, error: { code?: string; message?: string } | null = null) {
  const select = vi.fn().mockResolvedValue({ data, error })
  const from = vi.fn(() => ({ select }))

  return {
    client: { from } as unknown as SupabaseClient<Database>,
    from,
    select,
  }
}

describe('public dues service', () => {
  it('requests only public-safe fields and sorts house numbers naturally', async () => {
    const { client, from, select } = clientReturning([
      { house_number: 'D10', period: '2026-09-01', waste_eligible: true, cash_paid: false, waste_paid: true, cash_total: 30000, waste_total: 25000 },
      { house_number: 'D2', period: '2026-09-01', waste_eligible: false, cash_paid: true, waste_paid: false, cash_total: 30000, waste_total: 25000 },
    ])

    await expect(createPublicDuesService(client).list()).resolves.toEqual([
      { houseNumber: 'D2', period: '2026-09-01', wasteEligible: false, cashPaid: true, wastePaid: false, cashTotal: 30000, wasteTotal: 25000 },
      { houseNumber: 'D10', period: '2026-09-01', wasteEligible: true, cashPaid: false, wastePaid: true, cashTotal: 30000, wasteTotal: 25000 },
    ])
    expect(from).toHaveBeenCalledWith('public_dues_status')
    expect(select).toHaveBeenCalledWith('house_number,period,waste_eligible,cash_paid,waste_paid,cash_total,waste_total,cash_policy')
  })

  it('returns a safe public error when Supabase is unavailable', async () => {
    await expect(createPublicDuesService(null).list()).rejects.toMatchObject({
      name: 'PublicDuesServiceError',
      code: 'SUPABASE_NOT_CONFIGURED',
    })
  })

  it('wraps database failures without leaking the service response shape', async () => {
    const { client } = clientReturning(null, { code: '42501', message: 'permission denied for private table' })

    await expect(createPublicDuesService(client).list()).rejects.toBeInstanceOf(PublicDuesServiceError)
  })
})
