import type { Session } from '@supabase/supabase-js'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from './AuthProvider'

const supabaseMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  rpc: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  unsubscribe: vi.fn(),
}))

vi.mock('../../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: supabaseMocks.getSession,
      onAuthStateChange: supabaseMocks.onAuthStateChange,
      signInWithPassword: supabaseMocks.signInWithPassword,
      signOut: supabaseMocks.signOut,
    },
    rpc: supabaseMocks.rpc,
  },
}))

const activeAccess = {
  data: {
    is_active: true,
    is_superadmin: false,
    roles: [{ key: 'korling', name: 'Korling' }],
    permissions: ['residents.view'],
  },
  error: null,
}

const inactiveAccess = {
  data: {
    is_active: false,
    is_superadmin: false,
    roles: [],
    permissions: [],
  },
  error: null,
}

function session(): Session {
  return {
    access_token: 'access-token',
    refresh_token: 'refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: 'user-1',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'korling@example.test',
      last_sign_in_at: '2026-08-15T03:00:00.000Z',
      app_metadata: {},
      user_metadata: {},
      identities: [],
      created_at: '2026-08-15T03:00:00.000Z',
    },
  } as Session
}

function Probe() {
  const { accessLoading, isActive, permissions } = useAuth()
  return (
    <div>
      <span data-testid="access-loading">{String(accessLoading)}</span>
      <span data-testid="active">{String(isActive)}</span>
      <span data-testid="permissions">{permissions.join(',')}</span>
    </div>
  )
}

function setVisibility(value: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value,
  })
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((next) => {
    resolve = next
  })
  return { promise, resolve }
}

async function renderProvider() {
  const rendered = render(<AuthProvider><Probe /></AuthProvider>)
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0)
  })
  return rendered
}

describe('AuthProvider access lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-15T03:00:00.000Z'))
    localStorage.clear()
    sessionStorage.clear()
    setVisibility('visible')
    Object.values(supabaseMocks).forEach((mock) => mock.mockReset())
    supabaseMocks.getSession.mockResolvedValue({ data: { session: session() } })
    supabaseMocks.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: supabaseMocks.unsubscribe } },
    })
    supabaseMocks.rpc.mockResolvedValue(activeAccess)
    supabaseMocks.signOut.mockResolvedValue({ error: null })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    localStorage.clear()
    sessionStorage.clear()
    delete (document as unknown as Record<string, unknown>).visibilityState
  })

  it('refreshes on focus, visible return, and polling without overlapping or flashing loading', async () => {
    await renderProvider()

    expect(supabaseMocks.rpc).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('active')).toHaveTextContent('true')
    expect(screen.getByTestId('permissions')).toHaveTextContent('residents.view')

    const focusRefresh = deferred<typeof inactiveAccess>()
    supabaseMocks.rpc.mockReturnValueOnce(focusRefresh.promise)
    act(() => {
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(supabaseMocks.rpc).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('access-loading')).toHaveTextContent('false')
    expect(screen.getByTestId('active')).toHaveTextContent('true')

    await act(async () => {
      focusRefresh.resolve(inactiveAccess)
      await focusRefresh.promise
    })
    expect(screen.getByTestId('active')).toHaveTextContent('false')

    supabaseMocks.rpc.mockResolvedValue(activeAccess)
    setVisibility('hidden')
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    expect(supabaseMocks.rpc).toHaveBeenCalledTimes(2)

    setVisibility('visible')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await Promise.resolve()
    })
    expect(supabaseMocks.rpc).toHaveBeenCalledTimes(3)
    expect(screen.getByTestId('active')).toHaveTextContent('true')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(supabaseMocks.rpc).toHaveBeenCalledTimes(4)
  })

  it('does not flash access loading when the same user refreshes its token', async () => {
    await renderProvider()

    const authStateListener = supabaseMocks.onAuthStateChange.mock.calls[0]?.[0] as (
      event: string,
      nextSession: Session | null,
    ) => void
    expect(authStateListener).toBeTypeOf('function')
    expect(screen.getByTestId('access-loading')).toHaveTextContent('false')

    const refreshedSession = { ...session(), access_token: 'refreshed-access-token' }
    act(() => authStateListener('TOKEN_REFRESHED', refreshedSession))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    expect(screen.getByTestId('access-loading')).toHaveTextContent('false')
    expect(screen.getByTestId('active')).toHaveTextContent('true')
    expect(supabaseMocks.rpc).toHaveBeenCalledTimes(1)
  })

  it('removes access listeners and polling, and tolerates an in-flight refresh after unmount', async () => {
    const { unmount } = await renderProvider()
    const lateRefresh = deferred<typeof activeAccess>()
    supabaseMocks.rpc.mockReturnValueOnce(lateRefresh.promise)
    act(() => window.dispatchEvent(new Event('focus')))
    expect(supabaseMocks.rpc).toHaveBeenCalledTimes(2)

    unmount()
    expect(supabaseMocks.unsubscribe).toHaveBeenCalledOnce()

    await act(async () => {
      lateRefresh.resolve(activeAccess)
      await lateRefresh.promise
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(120_000)
    })

    expect(supabaseMocks.rpc).toHaveBeenCalledTimes(2)
  })
})
