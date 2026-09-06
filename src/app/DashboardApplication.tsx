import { lazy, Suspense, type ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import { DashboardLayout } from '../components/layout/DashboardLayout'
import { ProtectedRoute } from '../features/auth/ProtectedRoute'

const DashboardHomePage = lazy(() => import('../pages/dashboard/DashboardHomePage').then((module) => ({ default: module.DashboardHomePage })))
const DuesPage = lazy(() => import('../pages/dashboard/DuesPage').then((module) => ({ default: module.DuesPage })))
const ResidentsPage = lazy(() => import('../features/residents/ResidentsPage').then((module) => ({ default: module.ResidentsPage })))
const FundsAdminPage = lazy(() => import('../features/funds/FundsAdminPage').then((module) => ({ default: module.FundsAdminPage })))
const AgendaAdminPage = lazy(() => import('../features/agenda/AgendaAdminPage').then((module) => ({ default: module.AgendaAdminPage })))
const AttendanceAdminPage = lazy(() => import('../features/agenda/AttendanceAdminPage').then((module) => ({ default: module.AttendanceAdminPage })))
const AspirationsAdminPage = lazy(() => import('../features/aspirations/AspirationsAdminPage').then((module) => ({ default: module.AspirationsAdminPage })))
const UserRolePage = lazy(() => import('../pages/dashboard/UserRolePage').then((module) => ({ default: module.UserRolePage })))
const RolePermissionPage = lazy(() => import('../pages/dashboard/RolePermissionPage').then((module) => ({ default: module.RolePermissionPage })))
const AuditLogPage = lazy(() => import('../pages/dashboard/AuditLogPage').then((module) => ({ default: module.AuditLogPage })))
const TrashPage = lazy(() => import('../pages/dashboard/TrashPage').then((module) => ({ default: module.TrashPage })))
const AnnouncementsAdminPage = lazy(() => import('../features/announcements/AnnouncementsAdminPage').then((module) => ({ default: module.AnnouncementsAdminPage })))
const GalleryAdminPage = lazy(() => import('../features/gallery/GalleryAdminPage').then((module) => ({ default: module.GalleryAdminPage })))
const MediaLibraryPage = lazy(() => import('../features/media/MediaLibraryPage').then((module) => ({ default: module.MediaLibraryPage })))
const HistoryAdminPage = lazy(() => import('../features/history/HistoryAdminPage').then((module) => ({ default: module.HistoryAdminPage })))
const HomepageSettingsPage = lazy(() => import('../features/settings-cms/HomepageSettingsPage').then((module) => ({ default: module.HomepageSettingsPage })))
const SystemSettingsPage = lazy(() => import('../features/settings-cms/SystemSettingsPage').then((module) => ({ default: module.SystemSettingsPage })))
const SystemInformationAdminPage = lazy(() => import('../features/settings-cms/SystemInformationAdminPage').then((module) => ({ default: module.SystemInformationAdminPage })))
const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage').then((module) => ({ default: module.NotFoundPage })))

function DashboardChunk({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="dashboard-inline-skeleton" aria-busy="true"><span /><span /><span /></div>}>
      {children}
    </Suspense>
  )
}

export function DashboardApplication() {
  return (
    <Routes>
      <Route element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<DashboardChunk><DashboardHomePage /></DashboardChunk>} />
        <Route path="warga" element={<ProtectedRoute permission="residents.view"><DashboardChunk><ResidentsPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="iuran" element={<ProtectedRoute permission="dues.view"><DashboardChunk><DuesPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="dana-kegiatan" element={<ProtectedRoute permission="funds.view"><DashboardChunk><FundsAdminPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="agenda" element={<ProtectedRoute anyPermission={['agenda.view', 'minutes.view', 'minutes.manage']}><DashboardChunk><AgendaAdminPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="absensi" element={<ProtectedRoute permission="attendance.manage"><DashboardChunk><AttendanceAdminPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="aspirasi" element={<ProtectedRoute permission="aspiration.view"><DashboardChunk><AspirationsAdminPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="pengumuman" element={<ProtectedRoute permission="announcements.view"><DashboardChunk><AnnouncementsAdminPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="users" element={<ProtectedRoute superadminOnly><DashboardChunk><UserRolePage /></DashboardChunk></ProtectedRoute>} />
        <Route path="roles" element={<ProtectedRoute superadminOnly><DashboardChunk><RolePermissionPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="audit-log" element={<ProtectedRoute superadminOnly><DashboardChunk><AuditLogPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="trash" element={<ProtectedRoute superadminOnly><DashboardChunk><TrashPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="galeri" element={<ProtectedRoute permission="gallery.view"><DashboardChunk><GalleryAdminPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="media" element={<ProtectedRoute permission="media.view"><DashboardChunk><MediaLibraryPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="sejarah" element={<ProtectedRoute permission="history.manage"><DashboardChunk><HistoryAdminPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="homepage-settings" element={<ProtectedRoute superadminOnly><DashboardChunk><HomepageSettingsPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="settings" element={<ProtectedRoute superadminOnly><DashboardChunk><SystemSettingsPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="system-information" element={<ProtectedRoute superadminOnly><DashboardChunk><SystemInformationAdminPage /></DashboardChunk></ProtectedRoute>} />
        <Route path="*" element={<DashboardChunk><NotFoundPage dashboard /></DashboardChunk>} />
      </Route>
    </Routes>
  )
}
