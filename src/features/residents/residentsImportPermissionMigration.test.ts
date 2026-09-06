import { describe, expect, it } from 'vitest'
import migration from '../../../supabase/migrations/20260811000300_residents_import_permission.sql?raw'

describe('Data Warga import permission migration', () => {
  it('adds an assignable import permission without granting it to a default role', () => {
    expect(migration).toContain("('residents.import', 'Mengimpor Data Warga secara massal')")
    expect(migration).not.toContain("roles.key = 'korling'")
    expect(migration).not.toContain('insert into public.role_permissions')
  })

  it('guards the atomic import RPC with granular permissions', () => {
    expect(migration.trimStart()).toMatch(/^begin;/i)
    expect(migration.trimEnd()).toMatch(/commit;$/i)
    expect(migration).toContain("not public.has_permission('residents.import')")
    expect(migration).toContain("not public.has_permission('residents.create')")
    expect(migration).not.toContain("not public.is_superadmin()")
  })
})
