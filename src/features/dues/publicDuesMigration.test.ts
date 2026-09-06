import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const migration = readFileSync(resolve(process.cwd(), 'supabase/migrations/20260906000100_public_dues_period_filter.sql'), 'utf8')

describe('public dues status migration', () => {
  it('projects three WIB periods without exposing private resident fields', () => {
    expect(migration).toContain("date_trunc('month', now() at time zone 'Asia/Jakarta')::date")
    expect(migration).toContain('generate_series(1, 56)')
    expect(migration).toContain("current_period.period - interval '1 month'")
    expect(migration).toContain("current_period.period + interval '1 month'")
    expect(migration).toContain('where number <> 13')
    expect(migration).toContain('create view public.public_dues_status')
    expect(migration).not.toMatch(/select[\s\S]*head_name/i)
    expect(migration).not.toMatch(/select[\s\S]*amount/i)
    expect(migration).not.toMatch(/select[\s\S]*paid_at/i)
  })
})
