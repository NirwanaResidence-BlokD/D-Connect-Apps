import { describe, expect, it } from 'vitest'
import migration from '../../../supabase/migrations/20260811000500_restore_core_security_guards.sql?raw'

describe('dashboard session and access safety migration', () => {
  it('enforces an absolute eight-hour session in the common account guard', () => {
    expect(migration).toContain('create or replace function public.is_dashboard_session_current()')
    expect(migration).toContain("sessions.created_at > now() - interval '8 hours'")
    expect(migration).toContain('select public.is_dashboard_session_current()')
    expect(migration).toContain('grant execute on function public.is_dashboard_session_current() to authenticated')
  })

  it('prevents removal of the final active Superadmin and protects system roles', () => {
    expect(migration).toContain('create or replace function public.protect_last_active_superadmin()')
    expect(migration).toContain('protect_last_superadmin_profile_update')
    expect(migration).toContain('protect_last_superadmin_role_delete')
    expect(migration).toContain('Minimal satu Superadmin aktif harus tetap tersedia.')
    expect(migration).toContain('create or replace function public.protect_system_role_identity()')
    expect(migration).toContain('create trigger protect_system_role_identity')
  })

  it('restores documented role and realtime maintenance helpers', () => {
    expect(migration).toContain('create or replace function public.assign_staff_role(')
    expect(migration).toContain('create or replace function public.revoke_staff_role(')
    expect(migration).toContain('create or replace function public.cleanup_public_change_events(')
  })
})
