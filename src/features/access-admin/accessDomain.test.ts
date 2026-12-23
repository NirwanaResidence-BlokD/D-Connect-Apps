import { describe, expect, it } from 'vitest'
import {
  groupPermissions,
  isLastActiveSuperadmin,
  normalizePermissionSelection,
  permissionChangeSummary,
  permissionDependencyKeys,
  togglePermissionSelection,
  wouldRemoveLastSuperadminRole,
} from './accessDomain'
import type { AccessAdminSnapshot } from './types'

const snapshot: AccessAdminSnapshot = {
  activeSuperadminCount: 1,
  profiles: [
    {
      id: 'user-admin',
      email: 'admin@example.com',
      displayName: 'Admin',
      isActive: true,
      createdAt: '2026-08-10T00:00:00.000Z',
      updatedAt: '2026-08-10T00:00:00.000Z',
      roleIds: ['role-superadmin'],
    },
  ],
  roles: [
    {
      id: 'role-superadmin',
      key: 'superadmin',
      name: 'Superadmin',
      description: 'Akses penuh.',
      isSystem: true,
      permissionIds: [],
      memberCount: 1,
    },
    {
      id: 'role-korling',
      key: 'korling',
      name: 'Korling',
      description: 'Data lingkungan.',
      isSystem: true,
      permissionIds: ['permission-residents'],
      memberCount: 1,
    },
  ],
  permissions: [
    { id: 'permission-audit', key: 'audit.view', description: 'Lihat audit' },
    { id: 'permission-dues', key: 'dues.manage', description: 'Kelola iuran' },
    { id: 'permission-homepage', key: 'homepage.manage', description: 'Kelola homepage' },
    { id: 'permission-permissions', key: 'permissions.manage', description: 'Kelola permission' },
    { id: 'permission-residents', key: 'residents.view', description: 'Lihat warga' },
    { id: 'permission-settings', key: 'settings.manage', description: 'Kelola pengaturan sistem' },
    { id: 'permission-system-info', key: 'system_info.manage', description: 'Kelola informasi sistem' },
    { id: 'permission-trash', key: 'trash.manage', description: 'Kelola trash' },
    { id: 'permission-users', key: 'users.manage', description: 'Kelola akun' },
    { id: 'permission-roles', key: 'roles.manage', description: 'Kelola role' },
  ],
}

describe('accessDomain', () => {
  it('detects the last active Superadmin only when all guard conditions match', () => {
    expect(isLastActiveSuperadmin(snapshot, snapshot.profiles[0])).toBe(true)
    expect(isLastActiveSuperadmin(
      { ...snapshot, activeSuperadminCount: 2 },
      snapshot.profiles[0],
    )).toBe(false)
    expect(isLastActiveSuperadmin(
      snapshot,
      { ...snapshot.profiles[0], isActive: false },
    )).toBe(false)
  })

  it('blocks removing the Superadmin role from the last active Superadmin', () => {
    expect(wouldRemoveLastSuperadminRole(snapshot, snapshot.profiles[0], ['role-korling'])).toBe(true)
    expect(wouldRemoveLastSuperadminRole(snapshot, snapshot.profiles[0], ['role-superadmin', 'role-korling'])).toBe(false)
  })

  it('groups permissions by module and summarizes additions and removals', () => {
    expect(groupPermissions(snapshot.permissions).map((group) => ({
      key: group.key,
      label: group.label,
      permissionKeys: group.permissions.map((permission) => permission.key),
    }))).toEqual([
      { key: 'residents', label: 'Data Warga', permissionKeys: ['residents.view'] },
      { key: 'dues', label: 'Iuran Kas Warga', permissionKeys: ['dues.manage'] },
    ])

    const changes = permissionChangeSummary(
      snapshot.roles[1],
      ['permission-dues'],
      snapshot.permissions,
    )
    expect(changes.added.map((permission) => permission.key)).toEqual(['dues.manage'])
    expect(changes.removed.map((permission) => permission.key)).toEqual(['residents.view'])
  })

  it('does not expose Superadmin-only modules as assignable role permissions', () => {
    const permissionKeys = groupPermissions(snapshot.permissions)
      .flatMap((group) => group.permissions.map((permission) => permission.key))

    expect(permissionKeys).not.toContain('homepage.manage')
    expect(permissionKeys).not.toContain('settings.manage')
    expect(permissionKeys).not.toContain('system_info.manage')
    expect(permissionKeys).not.toContain('users.manage')
    expect(permissionKeys).not.toContain('roles.manage')
    expect(permissionKeys).not.toContain('permissions.manage')
    expect(permissionKeys).not.toContain('audit.view')
    expect(permissionKeys).not.toContain('trash.manage')
  })

  it('adds matching view permissions and the extra create dependency for resident import', () => {
    const permissions = [
      { id: 'residents-view', key: 'residents.view', description: 'Lihat warga' },
      { id: 'residents-create', key: 'residents.create', description: 'Tambah warga' },
      { id: 'residents-update', key: 'residents.update', description: 'Ubah warga' },
      { id: 'residents-import', key: 'residents.import', description: 'Impor warga' },
      { id: 'history-manage', key: 'history.manage', description: 'Kelola sejarah' },
    ]

    expect(permissionDependencyKeys('residents-update', permissions)).toEqual(['residents.view'])
    expect(permissionDependencyKeys('residents-import', permissions)).toEqual([
      'residents.view',
      'residents.create',
    ])
    expect(permissionDependencyKeys('history-manage', permissions)).toEqual([])
    expect(normalizePermissionSelection(['residents-import'], permissions)).toEqual([
      'residents-import',
      'residents-view',
      'residents-create',
    ])
  })

  it('removes dependent actions when a required permission is deselected', () => {
    const permissions = [
      { id: 'residents-view', key: 'residents.view', description: 'Lihat warga' },
      { id: 'residents-create', key: 'residents.create', description: 'Tambah warga' },
      { id: 'residents-update', key: 'residents.update', description: 'Ubah warga' },
      { id: 'residents-import', key: 'residents.import', description: 'Impor warga' },
    ]
    const selected = normalizePermissionSelection(
      ['residents-update', 'residents-import'],
      permissions,
    )

    expect(togglePermissionSelection(selected, 'residents-create', permissions)).toEqual([
      'residents-update',
      'residents-view',
    ])
    expect(togglePermissionSelection(selected, 'residents-view', permissions)).toEqual([])
  })
})
