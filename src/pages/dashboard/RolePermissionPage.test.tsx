import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccessAdminService, AccessAdminSnapshot } from '../../features/access-admin/types'
import { RolePermissionPage } from './RolePermissionPage'

const authState = vi.hoisted(() => ({
  permissions: ['roles.manage', 'permissions.manage'],
}))

vi.mock('../../features/auth/AuthProvider', () => ({
  useAuth: () => ({
    can: (permission?: string) => !permission || authState.permissions.includes(permission),
    isDemo: false,
    isSuperadmin: true,
  }),
}))

function createFixture() {
  const snapshot: AccessAdminSnapshot = {
    activeSuperadminCount: 1,
    profiles: [],
    permissions: [
      { id: 'permission-residents', key: 'residents.view', description: 'Melihat data warga' },
      { id: 'permission-residents-create', key: 'residents.create', description: 'Menambah data warga' },
      { id: 'permission-residents-import', key: 'residents.import', description: 'Mengimpor data warga' },
      { id: 'permission-dues', key: 'dues.manage', description: 'Mengelola iuran' },
      { id: 'permission-users', key: 'users.manage', description: 'Mengelola akun' },
    ],
    roles: [
      { id: 'role-superadmin', key: 'superadmin', name: 'Superadmin', description: 'Akses penuh.', isSystem: true, permissionIds: [], memberCount: 1 },
      { id: 'role-korling', key: 'korling', name: 'Korling', description: 'Data lingkungan.', isSystem: true, permissionIds: ['permission-residents'], memberCount: 1 },
      { id: 'role-event', key: 'event', name: 'Panitia Acara', description: 'Role temporer.', isSystem: false, permissionIds: ['permission-dues'], memberCount: 0 },
      { id: 'role-assigned', key: 'assigned', name: 'Role Terpakai', description: 'Masih digunakan.', isSystem: false, permissionIds: [], memberCount: 2 },
    ],
  }
  const service: AccessAdminService = {
    loadSnapshot: vi.fn(async () => snapshot),
    createStaff: vi.fn(async () => undefined),
    resetStaffPassword: vi.fn(async () => undefined),
    setAccountActive: vi.fn(async () => undefined),
    setStaffRoles: vi.fn(async () => undefined),
    saveRole: vi.fn(async () => undefined),
    deleteRole: vi.fn(async () => undefined),
    changeOwnPassword: vi.fn(async () => undefined),
  }
  return { service }
}

async function renderPage(service: AccessAdminService) {
  render(<RolePermissionPage service={service} />)
  await screen.findByRole('heading', { name: 'Superadmin' })
}

describe('RolePermissionPage', () => {
  beforeEach(() => {
    authState.permissions = ['roles.manage', 'permissions.manage']
  })

  it('selects and edits a role, then reviews added and removed permissions', async () => {
    const { service } = createFixture()
    await renderPage(service)
    fireEvent.click(screen.getByRole('button', { name: /^Korling/ }))
    expect(screen.getByRole('heading', { name: 'Korling' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Edit role' }))

    const dialog = screen.getByRole('dialog', { name: 'Edit Korling' })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /residents\.view/ }))
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /dues\.manage/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau perubahan' }))
    expect(within(dialog).getByText('+ dues.manage')).toBeInTheDocument()
    expect(within(dialog).getByText('- residents.view')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, simpan perubahan' }))

    await waitFor(() => expect(service.saveRole).toHaveBeenCalledWith({
      id: 'role-korling',
      key: 'korling',
      name: 'Korling',
      description: 'Data lingkungan.',
      permissionIds: ['permission-dues'],
    }))
  })

  it('requires confirmation before deleting an unused custom role', async () => {
    const { service } = createFixture()
    await renderPage(service)
    fireEvent.click(screen.getByRole('button', { name: /^Panitia Acara/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Hapus' }))

    const dialog = screen.getByRole('dialog', { name: 'Hapus role Panitia Acara?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, lanjutkan' }))
    await waitFor(() => expect(service.deleteRole).toHaveBeenCalledWith('role-event'))
  })

  it('does not offer deletion for system roles and disables it for assigned custom roles', async () => {
    const { service } = createFixture()
    await renderPage(service)
    fireEvent.click(screen.getByRole('button', { name: /^Korling/ }))
    expect(screen.queryByRole('button', { name: 'Hapus' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Role Terpakai/ }))
    expect(screen.getByRole('button', { name: 'Hapus' })).toBeDisabled()
  })

  it('keeps permission checkboxes read-only without permissions.manage', async () => {
    authState.permissions = ['roles.manage']
    const { service } = createFixture()
    await renderPage(service)
    fireEvent.click(screen.getByRole('button', { name: /^Korling/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit role' }))

    const dialog = screen.getByRole('dialog', { name: 'Edit Korling' })
    expect(within(dialog).getByRole('checkbox', { name: /residents\.view/ })).toBeDisabled()
    expect(within(dialog).getByText(/permissions.manage/)).toBeInTheDocument()
  })

  it('automatically selects and cascades resident import dependencies', async () => {
    const { service } = createFixture()
    await renderPage(service)
    fireEvent.click(screen.getByRole('button', { name: 'Buat role' }))

    const dialog = screen.getByRole('dialog', { name: 'Buat role baru' })
    const importPermission = within(dialog).getByRole('checkbox', { name: /residents\.import/ })
    const createPermission = within(dialog).getByRole('checkbox', { name: /residents\.create/ })
    const viewPermission = within(dialog).getByRole('checkbox', { name: /residents\.view/ })

    fireEvent.click(importPermission)
    expect(importPermission).toBeChecked()
    expect(createPermission).toBeChecked()
    expect(viewPermission).toBeChecked()
    expect(within(dialog).getByText('Memerlukan: residents.view, residents.create')).toBeInTheDocument()

    fireEvent.click(viewPermission)
    expect(importPermission).not.toBeChecked()
    expect(createPermission).not.toBeChecked()
    expect(viewPermission).not.toBeChecked()
  })
})
