import { describe, expect, it } from 'vitest'
import migrationSql from '../../../supabase/migrations/20260811000200_custom_role_permission_dependencies.sql?raw'

describe('custom role permission dependency migration', () => {
  it('derives module view dependencies and the extra resident import dependency', () => {
    expect(migrationSql).toContain("split_part(p_permission_key, '.', 1) || '.view'")
    expect(migrationSql).toContain("where split_part(p_permission_key, '.', 2) <> 'view'")
    expect(migrationSql).toContain("select 'residents.create'")
    expect(migrationSql).toContain("where p_permission_key = 'residents.import'")
  })

  it('repairs existing roles and enforces the invariant for direct table writes', () => {
    expect(migrationSql).toContain('insert into public.role_permissions (role_id, permission_id)')
    expect(migrationSql).toContain("and role.key <> 'superadmin'")
    expect(migrationSql).toContain('create constraint trigger enforce_role_permission_dependencies')
    expect(migrationSql).toContain('deferrable initially deferred')
    expect(migrationSql).toContain('perform public.assert_role_permission_dependencies(old.role_id)')
    expect(migrationSql).toContain('perform public.assert_role_permission_dependencies(new.role_id)')
  })

  it('rejects incomplete selections inside the role RPC while preserving Superadmin-only authority', () => {
    expect(migrationSql).toContain('create or replace function public.save_access_role(')
    expect(migrationSql).toContain('if not public.is_superadmin() then')
    expect(migrationSql).toContain("if target_role.key <> 'superadmin' then")
    expect(migrationSql).toContain('perform public.assert_role_permission_selection(normalized_permissions)')
    expect(migrationSql).not.toContain('create or replace function public.has_permission')
    expect(migrationSql).not.toContain('enforce_superadmin_only_role_permission')
  })
})
