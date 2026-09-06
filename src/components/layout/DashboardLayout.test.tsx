import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DashboardLayout } from './DashboardLayout'

const auth = vi.hoisted(() => ({
  isSuperadmin: false,
  permissions: new Set<string>(),
}))

vi.mock('../../features/auth/AuthProvider', () => ({
  useAuth: () => ({
    can: (permission?: string) => !permission || auth.permissions.has(permission),
    isDemo: false,
    isSuperadmin: auth.isSuperadmin,
    roles: [{ key: 'secretary', name: 'Sekretaris' }],
    signOut: vi.fn(async () => undefined),
    user: { email: 'pengurus@example.test' },
  }),
}))

vi.mock('../../features/dashboard-live/DashboardGlobalTools', () => ({
  DashboardGlobalTools: () => <span>Global tools</span>,
}))

vi.mock('../../features/settings-cms/public/PublicBrandMark', () => ({
  LivePublicBrandMark: () => <span>D-Connect</span>,
}))

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<div>Dashboard content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('DashboardLayout', () => {
  beforeEach(() => {
    auth.isSuperadmin = false
    auth.permissions = new Set()
    document.title = 'Masuk Pengurus | D-Connect'
  })

  it('hides exclusive settings navigation from non-Superadmin users', () => {
    renderLayout()

    expect(screen.queryByRole('link', { name: 'Homepage Settings' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'System Settings' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'System Information' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'User & Role' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Role & Permission' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Audit Log' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Trash' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it('shows exclusive settings navigation to Superadmin', () => {
    auth.isSuperadmin = true
    renderLayout()

    expect(screen.getByRole('link', { name: 'Homepage Settings' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'System Settings' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'System Information' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'User & Role' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Role & Permission' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Audit Log' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Trash' })).toBeInTheDocument()
  })

  it.each(['agenda.view', 'minutes.view', 'minutes.manage'])(
    'shows Agenda when the role only has %s',
    (permission) => {
      auth.permissions = new Set([permission])
      renderLayout()

      expect(screen.getByRole('link', { name: 'Agenda' })).toBeInTheDocument()
    },
  )

  it('replaces the public/login title when the dashboard mounts', () => {
    renderLayout()

    expect(document.title).toBe('Dashboard | D-Connect Admin')
  })

  it('contains mobile navigation focus and restores it after Escape', () => {
    const { container } = renderLayout()
    const trigger = screen.getByRole('button', { name: 'Buka navigasi dashboard' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Navigasi dashboard seluler' })
    const close = within(dialog).getByRole('button', { name: 'Tutup menu' })
    const logout = within(dialog).getByRole('button', { name: 'Keluar' })
    expect(close).toHaveFocus()
    expect(document.body).toHaveStyle({ overflow: 'hidden' })
    expect(container.querySelector('.dashboard-main')).toHaveAttribute('inert')

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(logout).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Navigasi dashboard seluler' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(document.body).not.toHaveStyle({ overflow: 'hidden' })
    expect(container.querySelector('.dashboard-main')).not.toHaveAttribute('inert')
  })

  it('opens the password dialog from the profile button on every dashboard page', () => {
    renderLayout()

    fireEvent.click(screen.getByTitle('Ganti password saya'))

    expect(screen.getByRole('dialog', { name: 'Ganti password saya' })).toBeInTheDocument()
    expect(screen.getByText('Keamanan akun')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tutup dialog' }))
    expect(screen.queryByRole('dialog', { name: 'Ganti password saya' })).not.toBeInTheDocument()
  })
})
