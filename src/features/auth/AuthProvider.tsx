/* eslint-disable react-refresh/only-export-components */
import type { Session, User } from '@supabase/supabase-js'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'
import { localizeSignInError } from './authErrors'

const SESSION_LIMIT_MS = 8 * 60 * 60 * 1000
const ACCESS_REFRESH_INTERVAL_MS = 60_000
const SESSION_STARTED_KEY = 'd-connect-session-started-at'
const DEMO_SESSION_KEY = 'd-connect-demo-session'

type AccessRefreshRequest = {
  userId: string
  foregroundRequested: boolean
  promise: Promise<void>
}

type AuthContextValue = {
  user: User | null
  loading: boolean
  accessLoading: boolean
  configured: boolean
  isDemo: boolean
  isActive: boolean
  isSuperadmin: boolean
  accessError: string | null
  roles: Array<{ key: string; name: string }>
  permissions: string[]
  can: (permission?: string) => boolean
  refreshAccess: () => Promise<void>
  signIn: (email: string, password: string) => Promise<{ error?: string }>
  enterDemo: () => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function sessionExpired() {
  const startedAt = Number(localStorage.getItem(SESSION_STARTED_KEY) ?? 0)
  return Boolean(startedAt && Date.now() - startedAt >= SESSION_LIMIT_MS)
}

function ensureSessionStart(session: Session) {
  if (localStorage.getItem(SESSION_STARTED_KEY)) return
  const lastSignIn = session.user.last_sign_in_at
  const startedAt = lastSignIn ? Date.parse(lastSignIn) : Date.now()
  localStorage.setItem(SESSION_STARTED_KEY, String(Number.isNaN(startedAt) ? Date.now() : startedAt))
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [accessLoading, setAccessLoading] = useState(false)
  const [roles, setRoles] = useState<Array<{ key: string; name: string }>>([])
  const [permissions, setPermissions] = useState<string[]>([])
  const [isActive, setIsActive] = useState(false)
  const [isSuperadmin, setIsSuperadmin] = useState(false)
  const [accessError, setAccessError] = useState<string | null>(null)
  const [isDemo, setIsDemo] = useState(
    import.meta.env.DEV && sessionStorage.getItem(DEMO_SESSION_KEY) === 'active',
  )
  const authenticatedUserId = session?.user.id ?? null
  const mountedRef = useRef(true)
  // Keep the last auth session available synchronously for auth events. Supabase
  // emits token refresh events with a new session object for the same user.
  const sessionRef = useRef<Session | null>(null)
  const accessIdentityRef = useRef<string | null>(null)
  const accessRefreshRequestRef = useRef<AccessRefreshRequest | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      sessionRef.current = null
      accessIdentityRef.current = null
      accessRefreshRequestRef.current = null
    }
  }, [])

  useEffect(() => {
    accessIdentityRef.current = isDemo ? DEMO_SESSION_KEY : session?.user.id ?? null
  }, [isDemo, session])

  const clearLocalSession = useCallback(() => {
    accessIdentityRef.current = null
    accessRefreshRequestRef.current = null
    localStorage.removeItem(SESSION_STARTED_KEY)
    sessionStorage.removeItem(DEMO_SESSION_KEY)
    setSession(null)
    sessionRef.current = null
    setIsDemo(false)
    setRoles([])
    setPermissions([])
    setIsActive(false)
    setIsSuperadmin(false)
    setAccessError(null)
    setAccessLoading(false)
  }, [])

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut()
    clearLocalSession()
  }, [clearLocalSession])

  useEffect(() => {
    if (!supabase) return

    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      sessionRef.current = data.session
      accessIdentityRef.current = data.session?.user.id ?? null
      if (data.session) ensureSessionStart(data.session)
      if (data.session && !sessionExpired()) {
        setAccessLoading(true)
        setSession(data.session)
      }
      else if (data.session) void signOut()
      setLoading(false)
    })

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const previousUserId = sessionRef.current?.user.id ?? null
      const nextUserId = nextSession?.user.id ?? null
      const userChanged = previousUserId !== nextUserId

      sessionRef.current = nextSession
      accessIdentityRef.current = nextSession?.user.id ?? null
      if (!nextSession) accessRefreshRequestRef.current = null
      if (nextSession) ensureSessionStart(nextSession)
      // Token refreshes happen when a tab becomes active again. They must not
      // unmount the current dashboard page or discard an unfinished form.
      if (userChanged) setAccessLoading(Boolean(nextSession))
      else if (!nextSession) setAccessLoading(false)
      setSession(nextSession)
      setLoading(false)
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [signOut])

  useEffect(() => {
    if (!session && !isDemo) return
    const timer = window.setInterval(() => {
      if (sessionExpired()) void signOut()
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [isDemo, session, signOut])

  const runAccessRefresh = useCallback((foreground: boolean) => {
    if (isDemo || !authenticatedUserId || !supabase) return Promise.resolve()

    const userId = authenticatedUserId
    const currentRequest = accessRefreshRequestRef.current
    if (currentRequest?.userId === userId) {
      if (foreground && !currentRequest.foregroundRequested) {
        currentRequest.foregroundRequested = true
        setAccessLoading(true)
        setAccessError(null)
      }
      return currentRequest.promise
    }

    if (foreground) {
      setAccessLoading(true)
      setAccessError(null)
    }

    const request: AccessRefreshRequest = {
      userId,
      foregroundRequested: foreground,
      promise: Promise.resolve(),
    }
    const isCurrentRequest = () => (
      mountedRef.current
      && accessIdentityRef.current === userId
      && accessRefreshRequestRef.current === request
    )

    request.promise = (async () => {
      const { data, error } = await supabase.rpc('my_access_context')
      if (!isCurrentRequest()) return

      if (error) {
        if (request.foregroundRequested) {
          setRoles([])
          setPermissions([])
          setIsActive(false)
          setIsSuperadmin(false)
          setAccessError('Hak akses akun belum dapat diverifikasi. Periksa koneksi lalu coba lagi.')
          setAccessLoading(false)
        }
        return
      }

      const value = (Array.isArray(data) ? data[0] : data) as {
        is_active?: boolean
        is_superadmin?: boolean
        roles?: Array<{ key: string; name: string }>
        permissions?: string[]
      } | null
      setRoles(value?.roles ?? [])
      setPermissions(value?.permissions ?? [])
      setIsActive(Boolean(value?.is_active))
      setIsSuperadmin(Boolean(value?.is_active && value?.is_superadmin))
      setAccessError(null)
      setAccessLoading(false)
    })().finally(() => {
      if (accessRefreshRequestRef.current === request) accessRefreshRequestRef.current = null
    })
    accessRefreshRequestRef.current = request
    return request.promise
  }, [authenticatedUserId, isDemo])

  const refreshAccess = useCallback(() => runAccessRefresh(true), [runAccessRefresh])

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshAccess(), 0)
    return () => window.clearTimeout(timer)
  }, [refreshAccess])

  useEffect(() => {
    if (isDemo || !authenticatedUserId || !supabase) return

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void runAccessRefresh(false)
    }
    const timer = window.setInterval(refreshWhenVisible, ACCESS_REFRESH_INTERVAL_MS)
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)

    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [authenticatedUserId, isDemo, runAccessRefresh])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: 'Supabase belum dikonfigurasi.' }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { error: localizeSignInError(error) }
    localStorage.setItem(SESSION_STARTED_KEY, String(Date.now()))
    return {}
  }, [])

  const enterDemo = useCallback(() => {
    if (!import.meta.env.DEV) return
    accessIdentityRef.current = DEMO_SESSION_KEY
    accessRefreshRequestRef.current = null
    sessionStorage.setItem(DEMO_SESSION_KEY, 'active')
    localStorage.setItem(SESSION_STARTED_KEY, String(Date.now()))
    setIsDemo(true)
  }, [])

  const can = useCallback(
    (permission?: string) => {
      if (isDemo) return true
      if (!isActive) return false
      return !permission || isSuperadmin || permissions.includes(permission)
    },
    [isActive, isDemo, isSuperadmin, permissions],
  )

  const value = useMemo<AuthContextValue>(
    () => {
      const contextRoles = isDemo ? [{ key: 'superadmin', name: 'Superadmin' }] : session ? roles : []
      const contextPermissions = isDemo || !session ? [] : permissions
      return {
        user: session?.user ?? null,
        loading,
        accessLoading: Boolean(session && !isDemo && accessLoading),
        configured: isSupabaseConfigured,
        isDemo,
        isActive: isDemo || Boolean(session && isActive),
        isSuperadmin: isDemo || Boolean(session && isSuperadmin),
        accessError,
        roles: contextRoles,
        permissions: contextPermissions,
        can,
        refreshAccess,
        signIn,
        enterDemo,
        signOut,
      }
    },
    [accessError, accessLoading, can, enterDemo, isActive, isDemo, isSuperadmin, loading, permissions, refreshAccess, roles, session, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth harus digunakan di dalam AuthProvider.')
  return context
}
