import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'

const authState = vi.hoisted(() => ({
  accessError: null as string | null,
  accessLoading: false,
  can: vi.fn(() => true),
  configured: true,
  enterDemo: vi.fn(),
  isActive: true,
  isDemo: false,
  isSuperadmin: false,
  loading: false,
  permissions: [] as string[],
  refreshAccess: vi.fn(async () => undefined),
  roles: [] as Array<{ key: string; name: string }>,
  signIn: vi.fn(),
  signOut: vi.fn(),
  user: null as { email?: string } | null,
}))

vi.mock('../features/auth/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => authState,
}))

vi.mock('../features/settings-cms/public/PublicBrandMark', () => ({
  LivePublicBrandMark: () => <span>D-Connect</span>,
}))

class PendingBrandImage {
  src = ''

  decode() {
    return new Promise<void>(() => undefined)
  }
}

describe('App route loading experience', () => {
  beforeEach(() => {
    authState.accessError = null
    authState.loading = false
    authState.accessLoading = false
    authState.isActive = true
    authState.isDemo = false
    authState.user = null
    vi.stubGlobal('Image', PendingBrandImage)
  })

  it('uses the brand icon preloader on the public login route', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>,
    )

    expect(screen.getByRole('status')).toHaveClass('public-preloader')
    expect(screen.getByText('Menyiapkan ruang warga')).toBeInTheDocument()
    expect(screen.getByRole('status').querySelector('img')).toHaveAttribute(
      'src',
      '/brand/d-connect-icon.webp',
    )
    expect(document.querySelector('.public-app')).toHaveAttribute('aria-hidden', 'true')
    expect(document.querySelector('.public-app')).toHaveAttribute('inert')
  })

  it('does not mount the global brand preloader while checking a dashboard session', () => {
    authState.loading = true

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App />
      </MemoryRouter>,
    )

    expect(screen.getByRole('status', { name: 'Memeriksa sesi dashboard' })).toHaveClass('dashboard-inline-skeleton')
    expect(document.querySelector('.public-preloader')).not.toBeInTheDocument()
    expect(document.querySelector('img[src="/brand/d-connect-icon.webp"]')).not.toBeInTheDocument()
  })

  it('renders the dashboard-specific 404 for an unknown dashboard route', async () => {
    authState.isDemo = true

    render(
      <MemoryRouter initialEntries={['/dashboard/rute-tidak-dikenal']}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole(
      'heading',
      { name: 'Halaman tidak ditemukan.' },
      { timeout: 5_000 },
    )).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Kembali ke dashboard/ })).toHaveAttribute('href', '/dashboard')
    expect(document.querySelector('.public-preloader')).not.toBeInTheDocument()
  })
})
