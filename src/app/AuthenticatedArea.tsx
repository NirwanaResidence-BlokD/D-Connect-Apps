import { Outlet } from 'react-router-dom'
import { AuthProvider } from '../features/auth/AuthProvider'

export function AuthenticatedArea() {
  return <AuthProvider><Outlet /></AuthProvider>
}
