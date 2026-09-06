import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProtectedRoute } from './ProtectedRoute'

const authState = vi.hoisted(() => ({
  accessError: null as string | null,
  accessLoading: false,
  can: vi.fn<(permission?: string) => boolean>(() => true),
  isActive: false,
  isDemo: false,
  isSuperadmin: false,
  loading: false,
  refreshAccess: vi.fn(async () => undefined),
  signOut: vi.fn(async () => undefined),
  user: null as object | null,
}))

vi.mock('./AuthProvider', () => ({
  useAuth: () => authState,
}))

function LoginDestination() {
  const location = useLocation()
  return <div>Login dari {(location.state as { from?: string } | null)?.from}</div>
}

function renderProtectedRoute(permission?: string, superadminOnly = false, anyPermission?: string[]) {
  return render(
    <MemoryRouter initialEntries={['/dashboard/agenda']}>
      <Routes>
        <Route
          path="/dashboard/agenda"
          element={
            <ProtectedRoute anyPermission={anyPermission} permission={permission} superadminOnly={superadminOnly}>
              <div>Agenda privat</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<LoginDestination />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    authState.accessError = null
    authState.isDemo = false
    authState.isSuperadmin = false
    authState.isActive = false
    authState.accessLoading = false
    authState.can.mockReturnValue(true)
    authState.loading = false
    authState.user = null
  })

  it('redirects unauthenticated visitors and preserves their requested path', async () => {
    renderProtectedRoute()

    expect(await screen.findByText('Login dari /dashboard/agenda')).toBeInTheDocument()
    expect(screen.queryByText('Agenda privat')).not.toBeInTheDocument()
  })

  it('uses an inline dashboard skeleton while access is being checked', () => {
    authState.loading = true
    renderProtectedRoute()

    expect(screen.getByRole('status', { name: 'Memeriksa sesi dashboard' })).toHaveClass('dashboard-inline-skeleton')
    expect(document.querySelector('.dashboard-auth-check')).not.toBeInTheDocument()
  })

  it('renders protected content for a valid user session', () => {
    authState.user = {}
    authState.isActive = true
    renderProtectedRoute()

    expect(screen.getByText('Agenda privat')).toBeInTheDocument()
  })

  it('renders protected content for the development preview session', () => {
    authState.isDemo = true
    renderProtectedRoute()

    expect(screen.getByText('Agenda privat')).toBeInTheDocument()
  })

  it('rejects an authenticated user without the required permission', () => {
    authState.user = {}
    authState.isActive = true
    authState.can.mockReturnValue(false)
    renderProtectedRoute('agenda.view')

    expect(screen.getByText('Akses tidak tersedia')).toBeInTheDocument()
    expect(screen.queryByText('Agenda privat')).not.toBeInTheDocument()
  })

  it('allows direct access when one alternative permission is available', () => {
    authState.user = {}
    authState.isActive = true
    authState.can.mockImplementation((permission) => permission === 'minutes.view')
    renderProtectedRoute(undefined, false, ['agenda.view', 'minutes.view', 'minutes.manage'])

    expect(screen.getByText('Agenda privat')).toBeInTheDocument()
  })

  it('rejects direct access when no alternative permission is available', () => {
    authState.user = {}
    authState.isActive = true
    authState.can.mockReturnValue(false)
    renderProtectedRoute(undefined, false, ['agenda.view', 'minutes.view', 'minutes.manage'])

    expect(screen.getByText('Akses tidak tersedia')).toBeInTheDocument()
    expect(screen.queryByText('Agenda privat')).not.toBeInTheDocument()
  })

  it('rejects a non-Superadmin even when generic permission checks pass', () => {
    authState.user = {}
    authState.isActive = true
    renderProtectedRoute(undefined, true)

    expect(screen.getByText('Modul ini hanya tersedia untuk Superadmin.')).toBeInTheDocument()
    expect(screen.queryByText('Agenda privat')).not.toBeInTheDocument()
  })

  it('renders Superadmin-only content for an active Superadmin', () => {
    authState.user = {}
    authState.isActive = true
    authState.isSuperadmin = true
    renderProtectedRoute(undefined, true)

    expect(screen.getByText('Agenda privat')).toBeInTheDocument()
  })

  it('blocks an authenticated account that has been deactivated', () => {
    authState.user = {}
    renderProtectedRoute()

    expect(screen.getByText('Akun dinonaktifkan')).toBeInTheDocument()
    expect(screen.queryByText('Agenda privat')).not.toBeInTheDocument()
  })

  it('fails closed when the access context cannot be verified', () => {
    authState.user = {}
    authState.accessError = 'Hak akses belum dapat diverifikasi.'
    renderProtectedRoute()

    expect(screen.getByText('Akses belum dapat diperiksa')).toBeInTheDocument()
    expect(screen.queryByText('Agenda privat')).not.toBeInTheDocument()
  })
})
