import type { AccessAdminSnapshot, AccessPermission, AccessProfile, AccessRole } from './types'

export function roleNames(profile: AccessProfile, roles: AccessRole[]) {
  const names = profile.roleIds
    .map((roleId) => roles.find((role) => role.id === roleId)?.name)
    .filter((name): name is string => Boolean(name))
  return names.length ? names.join(', ') : 'Belum memiliki peran'
}

export function hasSuperadminRole(profile: AccessProfile, roles: AccessRole[]) {
  const superadmin = roles.find((role) => role.key === 'superadmin')
  return Boolean(superadmin && profile.roleIds.includes(superadmin.id))
}

export function isLastActiveSuperadmin(
  snapshot: AccessAdminSnapshot,
  profile: AccessProfile,
) {
  return profile.isActive
    && hasSuperadminRole(profile, snapshot.roles)
    && snapshot.activeSuperadminCount <= 1
}

export function wouldRemoveLastSuperadminRole(
  snapshot: AccessAdminSnapshot,
  profile: AccessProfile,
  nextRoleIds: string[],
) {
  const superadmin = snapshot.roles.find((role) => role.key === 'superadmin')
  return Boolean(
    superadmin
    && isLastActiveSuperadmin(snapshot, profile)
    && !nextRoleIds.includes(superadmin.id),
  )
}

export type PermissionGroup = {
  key: string
  label: string
  permissions: AccessPermission[]
}

const superadminOnlyPermissions = new Set([
  'users.manage',
  'roles.manage',
  'permissions.manage',
  'audit.view',
  'trash.manage',
  'homepage.manage',
  'settings.manage',
  'system_info.manage',
])

const groupLabels: Record<string, string> = {
  residents: 'Data Warga',
  dues: 'Iuran Kas Warga',
  funds: 'Dana Kegiatan',
  agenda: 'Agenda',
  attendance: 'Absensi',
  minutes: 'Notulen',
  aspiration: 'Aspirasi',
  announcements: 'Pengumuman',
  gallery: 'Galeri',
  history: 'Sejarah',
  media: 'Media',
  users: 'Akun Pengurus',
  roles: 'Peran',
  permissions: 'Hak akses',
  homepage: 'Beranda',
  settings: 'Pengaturan sistem',
  system_info: 'Informasi sistem',
  audit: 'Riwayat perubahan',
  trash: 'Data terhapus',
}

const explicitPermissionDependencies: Record<string, string[]> = {
  'residents.import': ['residents.create'],
}

function permissionById(permissions: AccessPermission[]) {
  return new Map(permissions.map((permission) => [permission.id, permission]))
}

export function permissionDependencyKeys(
  permissionId: string,
  permissions: AccessPermission[],
) {
  const permission = permissions.find((item) => item.id === permissionId)
  if (!permission) return []

  const [module, action] = permission.key.split('.')
  const availableKeys = new Set(permissions.map((item) => item.key))
  const candidates = [
    ...(action !== 'view' ? [`${module}.view`] : []),
    ...(explicitPermissionDependencies[permission.key] ?? []),
  ]

  return [...new Set(candidates)].filter((key) => availableKeys.has(key))
}

export function normalizePermissionSelection(
  permissionIds: string[],
  permissions: AccessPermission[],
) {
  const selected = new Set(permissionIds)
  const byId = permissionById(permissions)
  const byKey = new Map(permissions.map((permission) => [permission.key, permission]))
  let changed = true

  while (changed) {
    changed = false
    for (const permissionId of selected) {
      if (!byId.has(permissionId)) continue
      for (const dependencyKey of permissionDependencyKeys(permissionId, permissions)) {
        const dependencyId = byKey.get(dependencyKey)?.id
        if (dependencyId && !selected.has(dependencyId)) {
          selected.add(dependencyId)
          changed = true
        }
      }
    }
  }

  return [...selected]
}

export function togglePermissionSelection(
  permissionIds: string[],
  permissionId: string,
  permissions: AccessPermission[],
) {
  if (!permissionIds.includes(permissionId)) {
    return normalizePermissionSelection([...permissionIds, permissionId], permissions)
  }

  const selected = new Set(permissionIds.filter((id) => id !== permissionId))
  const byKey = new Map(permissions.map((permission) => [permission.key, permission]))
  let changed = true

  while (changed) {
    changed = false
    for (const selectedId of selected) {
      const missingDependency = permissionDependencyKeys(selectedId, permissions)
        .some((dependencyKey) => {
          const dependencyId = byKey.get(dependencyKey)?.id
          return dependencyId ? !selected.has(dependencyId) : false
        })
      if (missingDependency) {
        selected.delete(selectedId)
        changed = true
      }
    }
  }

  return [...selected]
}

export function groupPermissions(permissions: AccessPermission[]) {
  const groups = new Map<string, AccessPermission[]>()
  permissions.filter((permission) => !superadminOnlyPermissions.has(permission.key)).forEach((permission) => {
    const group = permission.key.split('.')[0]
    groups.set(group, [...(groups.get(group) ?? []), permission])
  })
  return [...groups.entries()]
    .map<PermissionGroup>(([key, items]) => ({
      key,
      label: groupLabels[key] ?? key,
      permissions: items.sort((left, right) => left.key.localeCompare(right.key)),
    }))
    .sort((left, right) => left.label.localeCompare(right.label, 'id'))
}

export function permissionChangeSummary(
  role: AccessRole,
  nextPermissionIds: string[],
  permissions: AccessPermission[],
) {
  const previous = new Set(role.permissionIds)
  const next = new Set(nextPermissionIds)
  return {
    added: permissions.filter((permission) => next.has(permission.id) && !previous.has(permission.id)),
    removed: permissions.filter((permission) => previous.has(permission.id) && !next.has(permission.id)),
  }
}
