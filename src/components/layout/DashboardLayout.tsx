import {
  ArchiveRestore,
  CalendarDays,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  FileClock,
  GalleryHorizontalEnd,
  History,
  Home,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  Megaphone,
  MessageSquareText,
  PanelLeftClose,
  Settings,
  ShieldCheck,
  Users,
  WalletCards,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useModalAccessibility } from '../dialog/useModalAccessibility'
import { useAuth } from '../../features/auth/AuthProvider'
import { DashboardGlobalTools } from '../../features/dashboard-live/DashboardGlobalTools'
import { dashboardDemoService, dashboardLiveService } from '../../features/dashboard-live/dashboardLiveService'
import { accessAdminDemoService } from '../../features/access-admin/accessAdminDemoService'
import { accessAdminService } from '../../features/access-admin/accessAdminService'
import { PasswordDialog } from '../../features/access-admin/components/PasswordDialog'
import { LivePublicBrandMark } from '../../features/settings-cms/public/PublicBrandMark'
import { toast } from 'sonner'

type DashboardMenuItem = {
  label: string
  /** Keep stable labels for assistive technology and existing deep-link tests while the visible copy stays Indonesian. */
  accessibleLabel?: string
  to: string
  icon: LucideIcon
  end?: boolean
  permission?: string
  anyPermission?: string[]
  superadminOnly?: boolean
}

const menuGroups: Array<{ label: string; items: DashboardMenuItem[] }> = [
  {
    label: 'Utama',
    items: [
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, end: true, permission: undefined },
      { label: 'Data Warga', to: '/dashboard/warga', icon: Users, permission: 'residents.view' },
      { label: 'Iuran Kas Warga', to: '/dashboard/iuran', icon: WalletCards, permission: 'dues.view' },
      { label: 'Dana Kegiatan', to: '/dashboard/dana-kegiatan', icon: CircleDollarSign, permission: 'funds.view' },
    ],
  },
  {
    label: 'Komunitas',
    items: [
      { label: 'Agenda', to: '/dashboard/agenda', icon: CalendarDays, anyPermission: ['agenda.view', 'minutes.view', 'minutes.manage'] },
      { label: 'Absensi', to: '/dashboard/absensi', icon: ClipboardCheck, permission: 'attendance.manage' },
      { label: 'Aspirasi', to: '/dashboard/aspirasi', icon: MessageSquareText, permission: 'aspiration.view' },
      { label: 'Pengumuman', to: '/dashboard/pengumuman', icon: Megaphone, permission: 'announcements.view' },
      { label: 'Galeri', to: '/dashboard/galeri', icon: GalleryHorizontalEnd, permission: 'gallery.view' },
      { label: 'Galeri Media', accessibleLabel: 'Media Library', to: '/dashboard/media', icon: Images, permission: 'media.view' },
      { label: 'Sejarah Blok D', to: '/dashboard/sejarah', icon: History, permission: 'history.manage' },
    ],
  },
  {
    label: 'Sistem',
    items: [
      { label: 'Pengaturan Beranda', accessibleLabel: 'Homepage Settings', to: '/dashboard/homepage-settings', icon: Home, permission: undefined, superadminOnly: true },
      { label: 'Akun & Peran', accessibleLabel: 'User & Role', to: '/dashboard/users', icon: ShieldCheck, permission: undefined, superadminOnly: true },
      { label: 'Peran & Hak Akses', accessibleLabel: 'Role & Permission', to: '/dashboard/roles', icon: ShieldCheck, permission: undefined, superadminOnly: true },
      { label: 'Riwayat Perubahan', accessibleLabel: 'Audit Log', to: '/dashboard/audit-log', icon: FileClock, permission: undefined, superadminOnly: true },
      { label: 'Data Terhapus', accessibleLabel: 'Trash', to: '/dashboard/trash', icon: ArchiveRestore, permission: undefined, superadminOnly: true },
      { label: 'Pengaturan Sistem', accessibleLabel: 'System Settings', to: '/dashboard/settings', icon: Settings, permission: undefined, superadminOnly: true },
      { label: 'Informasi Sistem', accessibleLabel: 'System Information', to: '/dashboard/system-information', icon: FileClock, permission: undefined, superadminOnly: true },
    ],
  },
]

function pageTitle(pathname: string) {
  if (pathname === '/dashboard') return 'Dashboard'
  const item = menuGroups.flatMap((group) => group.items).find((entry) => entry.to === pathname)
  return item?.label ?? 'Dashboard'
}

function DashboardMobileSidebar({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const dialogRef = useModalAccessibility<HTMLDivElement>({ onClose })

  return (
    <div ref={dialogRef} className="dashboard-mobile-sidebar" data-modal-root role="dialog" aria-modal="true" aria-label="Navigasi dashboard seluler" tabIndex={-1}>
      <div className="dashboard-mobile-sidebar__backdrop" aria-hidden="true" onClick={onClose} />
      <aside>
        <button data-dialog-initial-focus className="dashboard-mobile-sidebar__close" aria-label="Tutup menu" onClick={onClose}>
          <X size={20} />
        </button>
        {children}
      </aside>
    </div>
  )
}

export function DashboardLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [passwordSaving, setPasswordSaving] = useState(false)
  const { signOut, user, isDemo, isSuperadmin, roles, can } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const mobileTriggerRef = useRef<HTMLButtonElement>(null)
  const currentPageTitle = pageTitle(location.pathname)

  useEffect(() => {
    document.title = `${currentPageTitle} | D-Connect Admin`
  }, [currentPageTitle])

  const handleSignOut = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  const sidebar = (
    <>
      <div className="dashboard-sidebar__brand">
        <LivePublicBrandMark compact={collapsed} />
        <button
          type="button"
          className="dashboard-sidebar__collapse"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
        >
          <PanelLeftClose size={18} />
        </button>
      </div>
      <nav className="dashboard-nav" aria-label="Navigasi dashboard">
        {menuGroups.map((group) => (
          <div key={group.label} className="dashboard-nav__group">
            {!collapsed && <span>{group.label}</span>}
            {group.items.filter((item) => {
              const hasPermission = item.anyPermission?.length
                ? item.anyPermission.some((permission) => can(permission))
                : can(item.permission)
              return hasPermission && (!item.superadminOnly || isSuperadmin)
            }).map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  aria-label={item.accessibleLabel}
                  title={collapsed ? item.label : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => (isActive ? 'dashboard-nav__link is-active' : 'dashboard-nav__link')}
                >
                  <Icon size={19} />
                  {!collapsed && <span>{item.label}</span>}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>
      <button type="button" className="dashboard-sidebar__logout" onClick={handleSignOut}>
        <LogOut size={18} />
        {!collapsed && <span>Keluar</span>}
      </button>
    </>
  )

  return (
    <div className={collapsed ? 'dashboard-shell dashboard-shell--collapsed' : 'dashboard-shell'}>
      <aside className="dashboard-sidebar">{sidebar}</aside>

      {mobileOpen && (
        <DashboardMobileSidebar onClose={() => setMobileOpen(false)}>{sidebar}</DashboardMobileSidebar>
      )}

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="dashboard-topbar__title">
            <button ref={mobileTriggerRef} type="button" className="dashboard-mobile-trigger" onClick={() => setMobileOpen(true)} aria-label="Buka navigasi dashboard">
              <Menu size={21} />
            </button>
            <div>
              <span>D-Connect <ChevronRight size={13} /> {currentPageTitle}</span>
              <h1>{currentPageTitle}</h1>
            </div>
          </div>
          <div className="dashboard-topbar__tools">
            <DashboardGlobalTools service={isDemo ? dashboardDemoService : dashboardLiveService} />
            <button className="dashboard-user" onClick={() => setPasswordOpen(true)} title="Ganti password saya" type="button">
              <span>{isDemo ? 'SA' : (user?.email?.slice(0, 2) ?? 'SA').toUpperCase()}</span>
              <div>
                <strong>{isDemo ? 'Pratinjau Superadmin' : user?.email}</strong>
                <small>{isSuperadmin ? 'Superadmin' : (roles[0]?.name ?? 'Pengurus')}</small>
              </div>
            </button>
          </div>
        </header>
        <main className="dashboard-content" id="main-content">
          <Outlet />
        </main>
      </div>
      {passwordOpen ? <PasswordDialog busy={passwordSaving} description="Password baru langsung berlaku untuk akun yang sedang Anda gunakan." onClose={() => setPasswordOpen(false)} onSubmit={async (password) => { setPasswordSaving(true); try { await (isDemo ? accessAdminDemoService : accessAdminService).changeOwnPassword(password); toast.success('Password Anda berhasil diperbarui.'); return true } catch (error) { toast.error(error instanceof Error ? error.message : 'Password gagal diperbarui.'); return false } finally { setPasswordSaving(false) } }} title="Ganti password saya" /> : null}
    </div>
  )
}
