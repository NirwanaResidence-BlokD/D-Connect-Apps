import { describe, expect, it } from 'vitest'
import migration from '../../../supabase/migrations/20260815000100_release_gate_security_consistency.sql?raw'

describe('release gate security consistency migration', () => {
  it('keeps homepage and system media management exclusive to Superadmin', () => {
    expect(migration).toContain("when 'homepage' then public.is_superadmin()")
    expect(migration).toContain("when 'settings' then public.is_superadmin()")
    expect(migration).toContain("when 'system' then public.is_superadmin()")
    expect(migration).toContain("when 'system_assets' then public.is_superadmin()")
  })

  it('makes permission administration non-delegable', () => {
    expect(migration).toContain("'users.manage', 'roles.manage', 'permissions.manage'")
    expect(migration).toContain("permission.key = 'permissions.manage'")
    expect(migration).toContain('create trigger enforce_superadmin_only_role_permission')
  })

  it('prevents a role revocation from leaving an account without a role', () => {
    expect(migration).toContain('create or replace function public.revoke_staff_role(')
    expect(migration).toContain('for update;')
    expect(migration).toContain('if role_count <= 1 then')
    expect(migration).toContain('Akun pengurus harus memiliki minimal satu role.')
  })

  it('requires a current active account for direct access metadata reads', () => {
    expect(migration.match(/public\.is_active_account\(\)/g)?.length).toBeGreaterThanOrEqual(5)
    expect(migration).toContain('create policy profiles_select_own_or_superadmin')
    expect(migration).toContain('create policy user_roles_select_own_or_superadmin')
  })
})

