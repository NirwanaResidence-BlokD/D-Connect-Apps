import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccessAdminService, AccessAdminSnapshot } from '../../features/access-admin/types'
import { UserRolePage } from './UserRolePage'

const authState = vi.hoisted(() => ({
  permissions: ['users.manage', 'roles.manage'],
  userId: 'user-admin',
}))

vi.mock('../../features/auth/AuthProvider', () => ({
  useAuth: () => ({
    can: (permission?: string) => !permission || authState.permissions.includes(permission),
    isDemo: false,
    isSuperadmin: true,
    user: { id: authState.userId, email: 'admin@example.com' },
  }),
}))

function createFixture() {
  const snapshot: AccessAdminSnapshot = {
    activeSuperadminCount: 1,
    permissions: [],
    roles: [
      { id: 'role-superadmin', key: 'superadmin', name: 'Superadmin', description: 'Akses penuh.', isSystem: true, permissionIds: [], memberCount: 1 },
      { id: 'role-korling', key: 'korling', name: 'Korling', description: 'Kelola warga.', isSystem: true, permissionIds: [], memberCount: 1 },
      { id: 'role-bendahara', key: 'bendahara', name: 'Bendahara', description: 'Kelola dana.', isSystem: true, permissionIds: [], memberCount: 0 },
    ],
    profiles: [
      { id: 'user-admin', email: 'admin@example.com', displayName: 'Admin Utama', isActive: true, createdAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z', roleIds: ['role-superadmin'] },
      { id: 'user-korling', email: 'korling@example.com', displayName: 'Korling Blok D', isActive: true, createdAt: '2026-08-02T00:00:00.000Z', updatedAt: '2026-08-02T00:00:00.000Z', roleIds: ['role-korling'] },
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
  return { service, snapshot }
}

async function renderPage(service: AccessAdminService) {
  render(<UserRolePage service={service} />)
  await screen.findByText('Korling Blok D')
}

describe('UserRolePage', () => {
  beforeEach(() => {
    authState.permissions = ['users.manage', 'roles.manage']
    authState.userId = 'user-admin'
  })

  it('creates a staff account with its final password and initial role', async () => {
    const { service } = createFixture()
    await renderPage(service)

    fireEvent.click(screen.getByRole('button', { name: 'Tambah akun' }))
    const dialog = screen.getByRole('dialog', { name: 'Tambah akun baru' })
    fireEvent.change(within(dialog).getByLabelText('Nama pengurus'), { target: { value: 'Sekretaris D' } })
    fireEvent.change(within(dialog).getByLabelText('Email'), { target: { value: 'sekretaris@example.com' } })
    fireEvent.change(within(dialog).getByLabelText('Password final'), { target: { value: 'aman12345' } })
    fireEvent.change(within(dialog).getByLabelText('Konfirmasi password'), { target: { value: 'aman12345' } })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Korling/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau akun' }))

    expect(service.createStaff).not.toHaveBeenCalled()
    expect(within(dialog).getByText('Konfirmasi akun pengurus')).toBeInTheDocument()
    expect(within(dialog).getByText('Nama: Sekretaris D')).toBeInTheDocument()
    expect(within(dialog).getByText('Email: sekretaris@example.com')).toBeInTheDocument()
    expect(within(dialog).getByText('Role awal: Korling.')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, buat akun' }))

    await waitFor(() => expect(service.createStaff).toHaveBeenCalledWith({
      displayName: 'Sekretaris D',
      email: 'sekretaris@example.com',
      password: 'aman12345',
      roleIds: ['role-korling'],
    }))
  })

  it('contains focus, closes with Escape, and restores focus to the trigger', async () => {
    const { service } = createFixture()
    await renderPage(service)

    const trigger = screen.getByRole('button', { name: 'Tambah akun' })
    trigger.focus()
    fireEvent.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Tambah akun baru' })
    const buttons = within(dialog).getAllByRole('button')

    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    expect(document.body.style.overflow).toBe('hidden')

    buttons.at(-1)?.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(buttons[0]).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tambah akun baru' })).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
    expect(document.body.style.overflow).toBe('')
  })

  it('requires confirmation before deactivating an account', async () => {
    const { service } = createFixture()
    await renderPage(service)
    const row = screen.getByText('Korling Blok D').closest('tr')
    expect(row).not.toBeNull()

    fireEvent.click(within(row!).getByRole('button', { name: 'Nonaktifkan' }))
    const dialog = screen.getByRole('dialog', { name: 'Nonaktifkan akun?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, lanjutkan' }))

    await waitFor(() => expect(service.setAccountActive).toHaveBeenCalledWith('user-korling', false))
  })

  it('disables deactivation and role removal for the last active Superadmin', async () => {
    const { service } = createFixture()
    await renderPage(service)
    const row = screen.getByText('Admin Utama').closest('tr')
    expect(row).not.toBeNull()
    expect(within(row!).getByRole('button', { name: 'Nonaktifkan' })).toBeDisabled()

    fireEvent.click(within(row!).getByRole('button', { name: 'Atur role' }))
    const dialog = screen.getByRole('dialog', { name: 'Atur role pengurus' })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Superadmin/ }))
    expect(within(dialog).getByText(/tidak dapat dicabut/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Tinjau perubahan' })).toBeDisabled()
  })

  it('shows a role review before applying assignments', async () => {
    const { service } = createFixture()
    await renderPage(service)
    const row = screen.getByText('Korling Blok D').closest('tr')
    expect(row).not.toBeNull()

    fireEvent.click(within(row!).getByRole('button', { name: 'Atur role' }))
    const dialog = screen.getByRole('dialog', { name: 'Atur role pengurus' })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Bendahara/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau perubahan' }))
    expect(within(dialog).getByText(/Korling, Bendahara/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, simpan role' }))

    await waitFor(() => expect(service.setStaffRoles).toHaveBeenCalledWith(
      'user-korling',
      ['role-korling', 'role-bendahara'],
    ))
  })

  it('sorts and paginates filtered staff accounts', async () => {
    const { service, snapshot } = createFixture()
    vi.mocked(service.loadSnapshot).mockResolvedValue({
      ...snapshot,
      profiles: [
        ...snapshot.profiles,
        ...Array.from({ length: 10 }, (_, index) => ({
          id: `user-staff-${index + 1}`,
          email: `staff${index + 1}@example.com`,
          displayName: `Staf ${String(index + 1).padStart(2, '0')}`,
          isActive: index % 2 === 0,
          createdAt: `2026-08-${String(index + 3).padStart(2, '0')}T00:00:00.000Z`,
          updatedAt: `2026-08-${String(index + 3).padStart(2, '0')}T00:00:00.000Z`,
          roleIds: ['role-korling'],
        })),
      ],
    })
    await renderPage(service)

    const table = screen.getByRole('table')
    expect(screen.getByText('Halaman 1 dari 2 - 12 akun')).toBeInTheDocument()
    expect(within(table).queryByText('Staf 10')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Halaman akun berikutnya' }))
    expect(within(table).getByText('Staf 10')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('combobox', { name: 'Urutkan akun pengurus' }), { target: { value: 'created_desc' } })
    expect(screen.getByText('Halaman 1 dari 2 - 12 akun')).toBeInTheDocument()
    expect(within(table).getByText('Staf 10')).toBeInTheDocument()
  })

  it('supports resetting another account password and changing the current password', async () => {
    const { service } = createFixture()
    await renderPage(service)
    const row = screen.getByText('Korling Blok D').closest('tr')
    expect(row).not.toBeNull()

    fireEvent.click(within(row!).getByRole('button', { name: 'Reset password' }))
    let dialog = screen.getByRole('dialog', { name: 'Reset password pengurus' })
    fireEvent.change(within(dialog).getByLabelText('Password baru'), { target: { value: 'password-baru' } })
    fireEvent.change(within(dialog).getByLabelText('Konfirmasi password'), { target: { value: 'password-baru' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau perubahan' }))
    expect(service.resetStaffPassword).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ya, simpan password baru' }))
    await waitFor(() => expect(service.resetStaffPassword).toHaveBeenCalledWith('user-korling', 'password-baru'))

    const selfPasswordButton = await screen.findByRole('button', { name: 'Ganti password saya' })
    fireEvent.click(selfPasswordButton)
    dialog = screen.getByRole('dialog', { name: 'Ganti password saya' })
    fireEvent.change(within(dialog).getByLabelText('Password baru'), { target: { value: 'password-sendiri' } })
    fireEvent.change(within(dialog).getByLabelText('Konfirmasi password'), { target: { value: 'password-sendiri' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau perubahan' }))
    expect(service.changeOwnPassword).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ya, simpan password baru' }))
    await waitFor(() => expect(service.changeOwnPassword).toHaveBeenCalledWith('password-sendiri'))
  })
})
