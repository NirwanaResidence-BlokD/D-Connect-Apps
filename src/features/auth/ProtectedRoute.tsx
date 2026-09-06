import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'

type ProtectedRouteProps = {
  children: ReactNode
  permission?: string
  anyPermission?: string[]
  superadminOnly?: boolean
}

export function ProtectedRoute({ children, permission, anyPermission, superadminOnly = false }: ProtectedRouteProps) {
  const { user, isDemo, isActive, isSuperadmin, accessError, loading, accessLoading, can, refreshAccess, signOut } = useAuth()
  const location = useLocation()
  const requiredPermissions = [...(permission ? [permission] : []), ...(anyPermission ?? [])]
  const hasRequiredPermission = requiredPermissions.length === 0 || requiredPermissions.some((candidate) => can(candidate))

  if (loading || accessLoading) {
    return (
      <div aria-label="Memeriksa sesi dashboard" aria-busy="true" className="dashboard-inline-skeleton" role="status">
        <span />
        <span />
        <span />
      </div>
    )
  }

  if (!user && !isDemo) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (accessError && !isDemo) {
    return (
      <main className="dashboard-access-denied">
        <div>
          <strong>Akses belum dapat diperiksa</strong>
          <p>{accessError}</p>
          <button className="dashboard-primary-action" onClick={() => void refreshAccess()} type="button">Coba lagi</button>
        </div>
      </main>
    )
  }

  if (!isActive && !isDemo) {
    return (
      <main className="dashboard-access-denied">
        <div>
          <strong>Akun dinonaktifkan</strong>
          <p>Hubungi Superadmin jika akun ini perlu digunakan kembali.</p>
          <button className="dashboard-primary-action" onClick={() => void signOut()} type="button">Keluar</button>
        </div>
      </main>
    )
  }

  if ((superadminOnly && !isSuperadmin) || !hasRequiredPermission) {
    return (
      <main className="dashboard-access-denied">
        <div>
          <strong>Akses tidak tersedia</strong>
          <p>{superadminOnly ? 'Modul ini hanya tersedia untuk Superadmin.' : 'Akun Anda tidak memiliki hak akses untuk membuka modul ini.'}</p>
        </div>
      </main>
    )
  }

  return children
}
