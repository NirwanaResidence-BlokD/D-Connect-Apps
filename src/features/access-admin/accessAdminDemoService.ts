import type { AccessAdminService, AccessAdminSnapshot } from './types'

const snapshot: AccessAdminSnapshot = {
  permissions: [
    { id: 'perm-users', key: 'users.manage', description: 'Mengelola akun pengurus' },
    { id: 'perm-roles', key: 'roles.manage', description: 'Mengelola role' },
    { id: 'perm-permissions', key: 'permissions.manage', description: 'Mengelola permission role' },
    { id: 'perm-residents', key: 'residents.view', description: 'Melihat data warga' },
    { id: 'perm-dues', key: 'dues.view', description: 'Melihat iuran warga' },
    { id: 'perm-funds', key: 'funds.view', description: 'Melihat dana kegiatan' },
    { id: 'perm-agenda', key: 'agenda.view', description: 'Melihat agenda' },
  ],
  roles: [
    { id: 'role-superadmin', key: 'superadmin', name: 'Superadmin', description: 'Akses penuh sistem.', isSystem: true, permissionIds: [], memberCount: 1 },
    { id: 'role-korling', key: 'korling', name: 'Korling', description: 'Administrasi warga dan iuran.', isSystem: true, permissionIds: ['perm-residents', 'perm-dues'], memberCount: 1 },
    { id: 'role-bendahara', key: 'bendahara', name: 'Bendahara', description: 'Administrasi dana kegiatan.', isSystem: true, permissionIds: ['perm-funds'], memberCount: 1 },
  ],
  profiles: [
    { id: 'demo-admin', email: 'admin@d-connect.local', displayName: 'Superadmin Preview', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), roleIds: ['role-superadmin'] },
    { id: 'demo-korling', email: 'korling@d-connect.local', displayName: 'Korling Blok D', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), roleIds: ['role-korling'] },
    { id: 'demo-bendahara', email: 'bendahara@d-connect.local', displayName: 'Bendahara Blok D', isActive: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), roleIds: ['role-bendahara'] },
  ],
  activeSuperadminCount: 1,
}

function copy() {
  const result = structuredClone(snapshot)
  const superadminRole = result.roles.find((role) => role.key === 'superadmin')
  result.activeSuperadminCount = superadminRole
    ? result.profiles.filter((profile) => profile.isActive && profile.roleIds.includes(superadminRole.id)).length
    : 0
  return result
}

export const accessAdminDemoService: AccessAdminService = {
  async loadSnapshot() { return copy() },
  async createStaff(input) {
    const id = crypto.randomUUID()
    snapshot.profiles.push({ id, email: input.email, displayName: input.displayName, isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), roleIds: input.roleIds })
    snapshot.roles.forEach((role) => { if (input.roleIds.includes(role.id)) role.memberCount += 1 })
  },
  async resetStaffPassword() { return undefined },
  async setAccountActive(userId, isActive) {
    const profile = snapshot.profiles.find((item) => item.id === userId)
    if (!profile) throw new Error('Akun demo tidak ditemukan.')
    profile.isActive = isActive
  },
  async setStaffRoles(userId, roleIds) {
    const profile = snapshot.profiles.find((item) => item.id === userId)
    if (!profile) throw new Error('Akun demo tidak ditemukan.')
    snapshot.roles.forEach((role) => {
      if (profile.roleIds.includes(role.id)) role.memberCount -= 1
      if (roleIds.includes(role.id)) role.memberCount += 1
    })
    profile.roleIds = roleIds
  },
  async saveRole(input) {
    const existing = snapshot.roles.find((role) => role.id === input.id)
    if (existing) Object.assign(existing, { key: input.key, name: input.name, description: input.description, permissionIds: input.permissionIds })
    else snapshot.roles.push({ id: crypto.randomUUID(), key: input.key, name: input.name, description: input.description, isSystem: false, permissionIds: input.permissionIds, memberCount: 0 })
  },
  async deleteRole(roleId) {
    const roleIndex = snapshot.roles.findIndex((role) => role.id === roleId)
    if (roleIndex >= 0) snapshot.roles.splice(roleIndex, 1)
  },
  async changeOwnPassword() { return undefined },
}
