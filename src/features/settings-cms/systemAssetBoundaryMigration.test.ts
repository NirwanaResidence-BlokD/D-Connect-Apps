import { describe, expect, it } from 'vitest'
import migrationSql from '../../../supabase/migrations/20260811000100_system_settings_asset_boundary.sql?raw'

describe('System Settings system-asset boundary migration', () => {
  it('limits selectable media to active public images in dconnect-system', () => {
    expect(migrationSql).toContain('create or replace function public.list_settings_media_choices()')
    expect(migrationSql).toContain("media.storage_bucket = 'dconnect-system'")
    expect(migrationSql).toContain("media.mime_type like 'image/%'")
    expect(migrationSql).toContain('media.deleted_at is null')
    expect(migrationSql).toContain('media.is_public')
  })

  it('validates logo and QRIS in both the save RPC and a table trigger', () => {
    expect(migrationSql).toContain('create or replace function public.assert_system_settings_media_asset')
    expect(migrationSql).toContain("perform public.assert_system_settings_media_asset(p_logo_media_id, 'Logo')")
    expect(migrationSql).toContain("perform public.assert_system_settings_media_asset(p_default_qris_media_id, 'QRIS')")
    expect(migrationSql).toContain('create trigger enforce_system_settings_media_boundary')
    expect(migrationSql).toContain("perform public.assert_system_settings_media_asset(new.logo_media_id, 'Logo')")
    expect(migrationSql).toContain("perform public.assert_system_settings_media_asset(new.default_qris_media_id, 'QRIS')")
  })

  it('preserves the Superadmin and current-period dues safeguards from the prior RPC', () => {
    expect(migrationSql).toContain('if not public.is_superadmin() then')
    expect(migrationSql).toContain("effective_period date := date_trunc('month', now() at time zone 'Asia/Jakarta')::date")
    expect(migrationSql).toContain('insert into public.dues_period_rates (category_id, period, amount, created_by)')
    expect(migrationSql).toContain('on conflict (category_id, period) where deleted_at is null do update')
  })

  it('does not disguise legacy public-bucket objects as system assets', () => {
    expect(migrationSql).toContain('set logo_media_id = null')
    expect(migrationSql).toContain('set default_qris_media_id = null')
    expect(migrationSql).not.toMatch(/set\s+storage_bucket\s*=\s*'dconnect-system'/i)
  })
})
