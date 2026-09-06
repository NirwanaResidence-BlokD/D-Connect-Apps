import { describe, expect, it } from 'vitest'
import migrationSql from '../../../supabase/migrations/20260810001500_public_general_fund.sql?raw'

describe('public general fund migration', () => {
  it('creates or resolves the public general fund inside the atomic transfer RPC', () => {
    expect(migrationSql).toContain("fund_kind in ('activity', 'general_public')")
    expect(migrationSql).toContain("pg_advisory_xact_lock(hashtextextended('dconnect:general-public-fund', 0))")
    expect(migrationSql).toContain('destination_activity_id := coalesce(')
    expect(migrationSql).toContain('public.ensure_general_public_fund()')
    expect(migrationSql).toContain("'general_public',\n      'Kas Umum Publik'")
    expect(migrationSql).toContain('auth.uid()')
    expect(migrationSql).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i)
  })

  it('keeps transfer bookkeeping, public visibility, and system fund protection together', () => {
    expect(migrationSql).toContain("fund_kind = 'activity'\n    and public.has_permission('funds.create')")
    expect(migrationSql.match(/insert into public\.fund_transactions/g)).toHaveLength(2)
    expect(migrationSql).toContain("new.is_public is distinct from true")
    expect(migrationSql).toContain("else 'kegiatan internal'")
    expect(migrationSql).toContain("'Transfer saldo dari ' || source_public_label")
    expect(migrationSql).toContain("'Rute transfer: ' || source_activity.title || ' -> ' || destination_activity.title")
    expect(migrationSql).toContain('activities.fund_kind')
    expect(migrationSql).toContain('grant select on table public.public_fund_activities to anon, authenticated')
    expect(migrationSql).toContain("'destination_kind', destination_activity.fund_kind")
  })

  it('does not count Kas Umum as an active activity on the dashboard', () => {
    expect(migrationSql).toContain('create or replace function public.dashboard_overview()')
    expect(migrationSql).toContain("count(*) filter (where activity_balance.fund_kind = 'activity')")
    expect(migrationSql).toContain('coalesce(sum(activity_balance.balance), 0)')
  })
})
