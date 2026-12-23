import {
  AlertCircle,
  ArrowUpRight,
  CalendarPlus,
  CheckCircle2,
  CircleDollarSign,
  ClipboardCheck,
  Clock3,
  Megaphone,
  MessageSquareText,
  Plus,
  RefreshCw,
  TrendingUp,
  Users,
  WalletCards,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthProvider'
import { dashboardDemoService, dashboardLiveService } from '../../features/dashboard-live/dashboardLiveService'
import type { DashboardOverview } from '../../features/dashboard-live/types'
import { useDashboardOverview } from '../../features/dashboard-live/useDashboardOverview'
import { formatRupiah, formatWibDate, formatWibDateTime } from '../../lib/utils'

type Card = { label: string; value: string; change: string; icon: ComponentType<{ size?: number }>; tone: 'green' | 'orange' }

function overviewCards(overview: DashboardOverview): Card[] {
  const cards: Card[] = []
  if (overview.residents) cards.push({ label: 'Total rumah', value: String(overview.residents.totalHouses), change: `${overview.residents.occupiedHouses} dihuni`, icon: Users, tone: 'green' })
  if (overview.dues) cards.push({ label: 'Kas bulan ini', value: formatRupiah(overview.dues.totalAmount), change: `${overview.dues.paidHouses} rumah membayar kas`, icon: WalletCards, tone: 'orange' })
  if (overview.funds) cards.push({ label: 'Dana kegiatan', value: formatRupiah(overview.funds.balance), change: `${overview.funds.activeActivities} kegiatan aktif`, icon: CircleDollarSign, tone: 'green' })
  if (overview.newAspirations !== null) cards.push({ label: 'Aspirasi baru', value: String(overview.newAspirations), change: 'Perlu ditinjau pengurus', icon: MessageSquareText, tone: 'orange' })
  if (overview.activeAnnouncements !== null) cards.push({ label: 'Pengumuman aktif', value: String(overview.activeAnnouncements), change: 'Sedang tayang publik', icon: Megaphone, tone: 'green' })
  return cards
}

function activityText(action: string, module: string) {
  const normalized = action.toLowerCase()
  const verb = normalized === 'insert'
    ? 'membuat'
    : normalized === 'delete'
      ? 'menghapus permanen'
      : normalized === 'soft_delete'
        ? 'memindahkan ke data terhapus'
        : normalized === 'restore'
          ? 'memulihkan'
          : 'memperbarui'
  const labels: Record<string, string> = { residents: 'Data Warga', dues: 'Iuran Kas Warga', funds: 'Dana Kegiatan', agenda: 'Agenda', attendance: 'Absensi', minutes: 'Notulen', aspiration: 'Aspirasi', aspirations: 'Aspirasi', announcements: 'Pengumuman', gallery: 'Galeri', media: 'Media', history: 'Sejarah', access: 'hak akses', users: 'akun', roles: 'peran', permissions: 'hak akses', role_permissions: 'hak akses peran', user_roles: 'peran pengguna' }
  return `${verb} ${labels[module] ?? module}`
}

export function DashboardHomePage() {
  const { can, isDemo, isSuperadmin, user, roles } = useAuth()
  const { overview, loading, error, reload } = useDashboardOverview(isDemo ? dashboardDemoService : dashboardLiveService)
  const todayLabel = formatWibDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const displayName = isDemo ? 'Superadmin' : user?.email?.split('@')[0] || roles[0]?.name || 'Pengurus'
  const cards = overview ? overviewCards(overview) : []
  const agenda = overview?.nextAgenda ?? null

  if (loading) return <section aria-label="Memuat ringkasan dashboard" className="dashboard-inline-skeleton"><span /><span /><span /></section>

  return <><section className="dashboard-welcome"><div><span>{todayLabel}</span><h2>Selamat datang, {displayName}.</h2><p>Berikut ringkasan aktivitas Blok D sesuai hak akses Anda.</p></div>{can('agenda.create') ? <Link to="/dashboard/agenda" className="dashboard-primary-action"><Plus size={18} /> Tambah Agenda</Link> : null}</section>{error ? <div className="dashboard-live-alert" role="alert"><AlertCircle size={18} /><span>{error}</span><button onClick={() => void reload()} type="button"><RefreshCw size={16} /> Muat ulang</button></div> : null}<section className="dashboard-overview-grid">{cards.map((item) => { const Icon = item.icon; return <article className={`overview-card overview-card--${item.tone}`} key={item.label}><span className="overview-card__icon"><Icon size={22} /></span><div><span>{item.label}</span><strong>{item.value}</strong><small>{item.change}</small></div><ArrowUpRight size={18} /></article> })}</section><section className="dashboard-two-column"><div className="dashboard-panel"><div className="dashboard-panel__header"><div><span>Aktivitas</span><h2>Yang baru terjadi</h2></div>{isSuperadmin ? <Link to="/dashboard/audit-log">Lihat semua</Link> : null}</div><div className="activity-feed">{overview?.recentActivity.length ? overview.recentActivity.map((item) => <div className="activity-row" key={item.id}><span className="activity-row__icon"><TrendingUp size={17} /></span><div><p><strong>{item.actorDisplayName || item.actorEmail || 'Sistem'}</strong> {activityText(item.action, item.module)}</p><small>{formatWibDateTime(item.createdAt)}</small></div></div>) : <div className="dashboard-live-empty">Belum ada aktivitas terbaru untuk modul yang dapat Anda akses.</div>}</div></div><div className="dashboard-panel"><div className="dashboard-panel__header"><div><span>Akses cepat</span><h2>Mulai pekerjaan</h2></div></div><div className="quick-action-grid">{can('dues.manage') ? <Link to="/dashboard/iuran"><ClipboardCheck /><span>Checklist Iuran<small>Catat pembayaran warga</small></span></Link> : null}{can('funds.update') ? <Link to="/dashboard/dana-kegiatan"><CircleDollarSign /><span>Tambah Transaksi<small>Perbarui dana kegiatan</small></span></Link> : null}{can('announcements.manage') ? <Link to="/dashboard/pengumuman"><Megaphone /><span>Buat Pengumuman<small>Bagikan info warga</small></span></Link> : null}{can('agenda.create') ? <Link to="/dashboard/agenda"><CalendarPlus /><span>Tambah Agenda<small>Jadwalkan kegiatan baru</small></span></Link> : null}{can('gallery.manage') ? <Link to="/dashboard/galeri"><CheckCircle2 /><span>Upload Galeri<small>Arsipkan dokumentasi warga</small></span></Link> : null}</div></div></section>{can('agenda.view') || can('minutes.view') || can('minutes.manage') ? <section className="dashboard-panel dashboard-panel--agenda"><div className="dashboard-panel__header"><div><span>Agenda terdekat</span><h2>{agenda?.title ?? 'Belum ada agenda mendatang'}</h2></div><Link to="/dashboard/agenda">Kelola agenda <ArrowUpRight size={17} /></Link></div>{agenda ? <div className="upcoming-agenda"><div className="upcoming-agenda__date"><strong>{new Intl.DateTimeFormat('id-ID', { day: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(agenda.startAt))}</strong><span>{new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(agenda.startAt)).toUpperCase()}</span></div><div><span className="status-pill status-pill--soft">Mendatang</span><p><Clock3 size={16} /> {formatWibDateTime(agenda.startAt, { dateStyle: 'full', timeStyle: 'short' })}</p><p>{agenda.location} - {agenda.referenceCode}</p></div><div className="upcoming-agenda__attendance"><span>Durasi agenda</span><strong>{Math.max(0, Math.round((new Date(agenda.endAt).getTime() - new Date(agenda.startAt).getTime()) / 3_600_000 * 10) / 10)} jam</strong><small>Detail dan absensi tersedia di modul Agenda</small></div></div> : <div className="dashboard-live-empty">Agenda baru akan tampil otomatis setelah dibuat.</div>}</section> : null}</>
}
