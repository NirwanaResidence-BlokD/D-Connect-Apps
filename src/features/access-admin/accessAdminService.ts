import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import type {
  AccessAdminService,
  AccessAdminSnapshot,
  CreateStaffInput,
  SaveRoleInput,
} from './types'

type RawSnapshot = {
  profiles?: Array<{
    id: string
    email: string
    display_name: string
    is_active: boolean
    created_at: string
    updated_at: string
    role_ids?: string[]
  }>
  roles?: Array<{
    id: string
    key: string
    name: string
    description: string | null
    is_system: boolean
    permission_ids?: string[]
    member_count?: number
  }>
  permissions?: Array<{ id: string; key: string; description: string }>
  active_superadmin_count?: number
}

function client() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi untuk administrasi akses.')
  return supabase as unknown as SupabaseClient
}

function message(error: { message: string } | null, fallback: string) {
  return friendlyDatabaseError(error?.message, fallback)
}

export function mapAccessSnapshot(raw: RawSnapshot | null): AccessAdminSnapshot {
  return {
    profiles: (raw?.profiles ?? []).map((profile) => ({
      id: profile.id,
      email: profile.email,
      displayName: profile.display_name,
      isActive: profile.is_active,
      createdAt: profile.created_at,
      updatedAt: profile.updated_at,
      roleIds: profile.role_ids ?? [],
    })),
    roles: (raw?.roles ?? []).map((role) => ({
      id: role.id,
      key: role.key,
      name: role.name,
      description: role.description ?? '',
      isSystem: role.is_system,
      permissionIds: role.permission_ids ?? [],
      memberCount: role.member_count ?? 0,
    })),
    permissions: raw?.permissions ?? [],
    activeSuperadminCount: raw?.active_superadmin_count ?? 0,
  }
}

async function invokeAdminUsers(body: Record<string, unknown>) {
  const { data, error } = await client().functions.invoke('admin-users', { body })
  if (error) throw new Error(message(error, 'Operasi akun gagal'))
  const payload = data as { error?: string } | null
  if (payload?.error) throw new Error(payload.error)
}

export const accessAdminService: AccessAdminService = {
  async loadSnapshot() {
    const { data, error } = await client().rpc('access_admin_snapshot')
    if (error) throw new Error(message(error, 'Data akun dan role gagal dimuat'))
    return mapAccessSnapshot(data as RawSnapshot | null)
  },
  async createStaff(input: CreateStaffInput) {
    await invokeAdminUsers({
      action: 'create',
      email: input.email,
      display_name: input.displayName,
      password: input.password,
      role_ids: input.roleIds,
    })
  },
  async resetStaffPassword(userId, password) {
    await invokeAdminUsers({ action: 'reset_password', user_id: userId, password })
  },
  async setAccountActive(userId, isActive) {
    const { error } = await client().rpc('set_staff_account_active', {
      p_user_id: userId,
      p_is_active: isActive,
    })
    if (error) throw new Error(message(error, 'Status akun gagal diperbarui'))
  },
  async setStaffRoles(userId, roleIds) {
    const { error } = await client().rpc('set_staff_roles', {
      p_user_id: userId,
      p_role_ids: roleIds,
    })
    if (error) throw new Error(message(error, 'Role akun gagal diperbarui'))
  },
  async saveRole(input: SaveRoleInput) {
    const { error } = await client().rpc('save_access_role', {
      p_role_id: input.id,
      p_key: input.key,
      p_name: input.name,
      p_description: input.description,
      p_permission_ids: input.permissionIds,
    })
    if (error) throw new Error(message(error, 'Role dan permission gagal disimpan'))
  },
  async deleteRole(roleId) {
    const { error } = await client().rpc('delete_access_role', { p_role_id: roleId })
    if (error) throw new Error(message(error, 'Role gagal dihapus'))
  },
  async changeOwnPassword(password) {
    const { error } = await client().auth.updateUser({ password })
    if (error) throw new Error(message(error, 'Password Anda gagal diperbarui'))
  },
}
