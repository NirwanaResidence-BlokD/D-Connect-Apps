import { describe, expect, it } from 'vitest'
import migrationSql from '../../../supabase/migrations/20260810001400_prd_access_statistics_consistency.sql?raw'

describe('settings access and statistics migration', () => {
  it('keeps the three settings modules exclusive to Superadmin at database level', () => {
    expect(migrationSql).toContain('select public.is_active_account()')
    expect(migrationSql).toContain("'users.manage', 'roles.manage', 'audit.view', 'trash.manage'")
    expect(migrationSql).toContain("'homepage.manage', 'settings.manage', 'system_info.manage'")
    expect(migrationSql).toContain('create trigger enforce_superadmin_only_role_permission')
    expect(migrationSql).toContain('if not public.is_superadmin() then')
    expect(migrationSql).toContain('create or replace function public.list_audit_logs_admin')
    expect(migrationSql).toContain('create or replace function public.restore_trash_item')
  })

  it('counts rented houses as occupied on public and dashboard statistics', () => {
    expect(migrationSql.match(/status in \('occupied', 'rented'\)/g)).toHaveLength(2)
  })

  it('upserts changed defaults into the current effective dues period without rewriting history', () => {
    expect(migrationSql).toContain("effective_period date := date_trunc('month', now() at time zone 'Asia/Jakarta')::date")
    expect(migrationSql).toContain('insert into public.dues_period_rates (category_id, period, amount, created_by)')
    expect(migrationSql).toContain('on conflict (category_id, period) where deleted_at is null do update')
    expect(migrationSql).not.toContain('delete from public.dues_period_rates')
  })
})
