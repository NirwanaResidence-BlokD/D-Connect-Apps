import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const migration = readFileSync(resolve(process.cwd(), 'supabase/migrations/20260906000300_public_dues_totals.sql'), 'utf8')

describe('public dues totals migration', () => {
  it('exposes only period aggregates while keeping individual payment data private', () => {
    expect(migration).toContain('cash_total')
    expect(migration).toContain('waste_total')
    expect(migration).toContain('payment_totals as')
    expect(migration).toContain("sum(payment.amount) filter (where category.type = 'monthly_cash')")
    expect(migration).toContain("sum(payment.amount) filter (where category.type = 'waste')")
    expect(migration).toContain('left join payment_totals')
    expect(migration).not.toMatch(/select[\s\S]*head_name/i)
    expect(migration).not.toMatch(/select[\s\S]*paid_at/i)
  })
})
