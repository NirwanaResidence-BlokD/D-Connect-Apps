import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { PublicLayout } from '../components/layout/PublicLayout'
import { PublicExperience } from '../components/loading/PublicExperience'
import { PublicMaintenanceGate } from '../features/settings-cms/public/PublicMaintenanceGate'
import { HomePage } from '../pages/public/HomePage'

const FundsPage = lazy(() => import('../pages/public/FundsPage').then((module) => ({ default: module.FundsPage })))
const DataWargaPage = lazy(() => import('../pages/public/DataWargaPage').then((module) => ({ default: module.DataWargaPage })))
const AgendaPage = lazy(() => import('../pages/public/AgendaPage').then((module) => ({ default: module.AgendaPage })))
const AspirationsPage = lazy(() => import('../pages/public/AspirationsPage').then((module) => ({ default: module.AspirationsPage })))
const LegalPage = lazy(() => import('../pages/public/LegalPage').then((module) => ({ default: module.LegalPage })))
const AnnouncementsPage = lazy(() => import('../pages/public/AnnouncementsPage').then((module) => ({ default: module.AnnouncementsPage })))
const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage').then((module) => ({ default: module.NotFoundPage })))
const PublicGalleryPage = lazy(() => import('../features/gallery/PublicGalleryPage').then((module) => ({ default: module.PublicGalleryPage })))
const PublicHistoryPage = lazy(() => import('../features/history/PublicHistoryPage').then((module) => ({ default: module.PublicHistoryPage })))
const SystemInformationPublicPage = lazy(() => import('../features/settings-cms/public/SystemInformationPublicPage').then((module) => ({ default: module.SystemInformationPublicPage })))
const LoginPage = lazy(() => import('../pages/LoginPage').then((module) => ({ default: module.LoginPage })))
const AuthenticatedArea = lazy(() => import('./AuthenticatedArea').then((module) => ({ default: module.AuthenticatedArea })))
const DashboardApplication = lazy(() => import('./DashboardApplication').then((module) => ({ default: module.DashboardApplication })))

function PublicChunk({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="public-route-loading" aria-busy="true"><img src="/brand/d-connect-icon.webp" alt="" width="48" height="48" /><span>Memuat halaman...</span></div>}>
      {children}
    </Suspense>
  )
}

function DashboardAuthChunk({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div aria-label="Memeriksa sesi dashboard" className="dashboard-inline-skeleton" role="status"><span /><span /><span /></div>}>
      {children}
    </Suspense>
  )
}

export function App() {
  return (
    <Routes>
      <Route element={<PublicExperience />}>
        <Route element={<PublicChunk><PublicMaintenanceGate><PublicLayout /></PublicMaintenanceGate></PublicChunk>}>
          <Route index element={<PublicChunk><HomePage /></PublicChunk>} />
          <Route path="transparansi-dana" element={<PublicChunk><FundsPage /></PublicChunk>} />
          <Route path="transparansi-dana/:slug" element={<PublicChunk><FundsPage detail /></PublicChunk>} />
          <Route path="data-warga" element={<PublicChunk><DataWargaPage /></PublicChunk>} />
          <Route path="agenda" element={<PublicChunk><AgendaPage /></PublicChunk>} />
          <Route path="agenda/arsip" element={<PublicChunk><AgendaPage archive /></PublicChunk>} />
          <Route path="agenda/:slug" element={<PublicChunk><AgendaPage detail /></PublicChunk>} />
          <Route path="aspirasi" element={<PublicChunk><AspirationsPage /></PublicChunk>} />
          <Route path="pengumuman" element={<PublicChunk><AnnouncementsPage /></PublicChunk>} />
          <Route path="pengumuman/arsip" element={<PublicChunk><AnnouncementsPage archive /></PublicChunk>} />
          <Route path="pengumuman/:slug" element={<PublicChunk><AnnouncementsPage detail /></PublicChunk>} />
          <Route path="galeri" element={<PublicChunk><PublicGalleryPage /></PublicChunk>} />
          <Route path="galeri/:slug" element={<PublicChunk><PublicGalleryPage detail /></PublicChunk>} />
          <Route path="tentang" element={<PublicChunk><PublicHistoryPage /></PublicChunk>} />
          <Route path="system-information" element={<PublicChunk><SystemInformationPublicPage /></PublicChunk>} />
          <Route path="kebijakan-privasi" element={<PublicChunk><LegalPage type="privacy" /></PublicChunk>} />
          <Route path="ketentuan-penggunaan" element={<PublicChunk><LegalPage type="terms" /></PublicChunk>} />
          <Route path="*" element={<PublicChunk><NotFoundPage /></PublicChunk>} />
        </Route>
        <Route element={<PublicChunk><AuthenticatedArea /></PublicChunk>}>
          <Route path="login" element={<PublicChunk><LoginPage /></PublicChunk>} />
        </Route>
      </Route>

      <Route element={<DashboardAuthChunk><AuthenticatedArea /></DashboardAuthChunk>}>
        <Route path="dashboard/*" element={<DashboardAuthChunk><DashboardApplication /></DashboardAuthChunk>} />
      </Route>

      <Route path="/masuk" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}
