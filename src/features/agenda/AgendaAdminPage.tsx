import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { formatWibDateTime } from '../../lib/utils'
import { AgendaDeleteDialog } from './components/AgendaDeleteDialog'
import { AgendaDialog } from './components/AgendaDialog'
import { AgendaQrDialog } from './components/AgendaQrDialog'
import { MinutesDialog } from './components/MinutesDialog'
import { demoAgendaService } from './agendaDemoService'
import { formatAgendaStatus, getAgendaStatus } from './agendaDomain'
import { agendaService } from './agendaService'
import type { AgendaDataService, AgendaRecord, AgendaStatus } from './types'
import { useAgenda } from './useAgenda'
import './agenda-admin.css'

const INITIAL_AGENDA_CLOCK = new Date().getTime()

function formatDateTime(value: string) {
  return formatWibDateTime(value)
}

function statusIcon(status: AgendaStatus) {
  if (status === 'upcoming') return <CalendarClock size={17} />
  if (status === 'ongoing') return <Clock3 size={17} />
  return <CheckCircle2 size={17} />
}

export function AgendaAdminPage({ service }: { service?: AgendaDataService }) {
  const { can, isDemo } = useAuth()
  const activeService = service ?? (isDemo ? demoAgendaService : agendaService)
  const { snapshot, loading, saving, error, notice, reload, clearNotice, saveAgenda, deleteAgenda } = useAgenda(activeService)
  const [dialog, setDialog] = useState<AgendaRecord | 'new' | null>(null)
  const [minutesAgenda, setMinutesAgenda] = useState<AgendaRecord | null>(null)
  const [qrAgenda, setQrAgenda] = useState<AgendaRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AgendaRecord | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | AgendaStatus>('all')
  const [now, setNow] = useState(INITIAL_AGENDA_CLOCK)
  const canCreate = can('agenda.create')
  const canUpdate = can('agenda.update')
  const canDelete = can('agenda.delete')
  const canViewMinutes = can('minutes.view') || can('minutes.manage')
  const canManageMinutes = can('minutes.manage')
  const canIssueQr = canUpdate || can('attendance.manage')

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const counts = useMemo(() => snapshot.agendas.reduce<Record<AgendaStatus, number>>((total, agenda) => {
    total[getAgendaStatus(agenda, now)] += 1
    return total
  }, { upcoming: 0, ongoing: 0, completed: 0 }), [now, snapshot.agendas])

  const visibleAgendas = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('id-ID')
    return snapshot.agendas.filter((agenda) => {
      const status = getAgendaStatus(agenda, now)
      if (filter !== 'all' && status !== filter) return false
      return !term || [agenda.title, agenda.referenceCode, agenda.location, agenda.personInCharge]
        .some((value) => value.toLocaleLowerCase('id-ID').includes(term))
    })
  }, [filter, now, search, snapshot.agendas])

  if (loading) return <section aria-label="Memuat Agenda" className="agenda-admin agenda-loading"><div className="agenda-loading__heading" /><div className="agenda-loading__summary">{Array.from({ length: 3 }, (_, index) => <span key={index} />)}</div><div className="agenda-loading__panel" /></section>

  return (
    <section className="agenda-admin">
      <header className="agenda-heading">
        <div><span>Agenda & notulen</span><h2>Ritme kegiatan warga, tertata.</h2><p>Kelola jadwal, status otomatis, notulen, dan QR kehadiran tanpa membuka data pribadi warga.</p></div>
        <div className="agenda-heading__actions"><button aria-label="Muat ulang Agenda" className="agenda-icon-button" onClick={() => void reload()} type="button"><RefreshCw size={18} /></button>{canCreate ? <button className="agenda-button agenda-button--primary" onClick={() => setDialog('new')} type="button"><Plus size={18} /> Tambah agenda</button> : null}</div>
      </header>

      {error ? <div className="agenda-alert agenda-alert--error" role="alert"><AlertCircle size={18} /><span>{error}</span><button onClick={() => void reload()} type="button">Coba lagi</button></div> : null}
      {notice ? <div className="agenda-alert agenda-alert--success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup notifikasi" onClick={clearNotice} type="button"><X size={17} /></button></div> : null}

      <div className="agenda-summary-grid">
        <article><span className="agenda-summary-icon agenda-summary-icon--upcoming"><CalendarDays size={20} /></span><div><small>Akan datang</small><strong>{counts.upcoming}</strong><p>Agenda terjadwal</p></div></article>
        <article><span className="agenda-summary-icon agenda-summary-icon--ongoing"><Clock3 size={20} /></span><div><small>Berlangsung</small><strong>{counts.ongoing}</strong><p>Sedang berjalan</p></div></article>
        <article><span className="agenda-summary-icon agenda-summary-icon--completed"><CalendarCheck size={20} /></span><div><small>Selesai</small><strong>{counts.completed}</strong><p>Arsip kegiatan</p></div></article>
      </div>

      <div className="agenda-panel">
        <header className="agenda-panel__header"><div><span>Daftar agenda</span><h3>{visibleAgendas.length} agenda ditemukan</h3></div><div className="agenda-panel__tools"><label className="agenda-search"><Search size={16} /><input aria-label="Cari agenda" onChange={(event) => setSearch(event.target.value)} placeholder="Cari judul, kode, lokasi..." value={search} /></label><CustomSelect aria-label="Filter status agenda" onChange={(event) => setFilter(event.target.value as 'all' | AgendaStatus)} value={filter}><option value="all">Semua status</option><option value="upcoming">Akan datang</option><option value="ongoing">Berlangsung</option><option value="completed">Selesai</option></CustomSelect></div></header>
        {visibleAgendas.length ? <div className="agenda-card-list">{visibleAgendas.map((agenda) => {
          const status = getAgendaStatus(agenda, now)
          const minutes = snapshot.minutes.find((entry) => entry.agendaId === agenda.id) ?? null
          return <article className="agenda-card" key={agenda.id}><div className="agenda-card__rail"><span className={`agenda-status agenda-status--${status}`}>{statusIcon(status)} {formatAgendaStatus(status)}</span><code>{agenda.referenceCode}</code></div><div className="agenda-card__body"><div className="agenda-card__title"><div><h3>{agenda.title}</h3><p>{agenda.description || 'Tanpa deskripsi agenda.'}</p></div><span className={agenda.isPublic ? 'agenda-visibility agenda-visibility--public' : 'agenda-visibility'}>{agenda.isPublic ? <Eye size={15} /> : <EyeOff size={15} />}{agenda.isPublic ? 'Publik' : <><span>Khusus pengurus</span><span className="sr-only">Internal</span></>}</span></div><div className="agenda-card__meta"><span><CalendarClock size={16} /> {formatDateTime(agenda.startAt)} - {formatDateTime(agenda.endAt)}</span><span><MapPin size={16} /> {agenda.location}</span><span><UserRound size={16} /> {agenda.personInCharge}</span>{agenda.recurrence ? <span>Berulang setiap {agenda.recurrence.interval} {agenda.recurrence.frequency === 'weekly' ? 'minggu' : 'bulan'}</span> : null}</div><div className="agenda-card__footer"><div><span className={minutes?.content ? 'agenda-mini-state agenda-mini-state--ready' : 'agenda-mini-state'}><FileText size={15} /> {minutes?.content ? 'Notulen terbit' : minutes?.draftContent ? 'Draf notulen' : 'Belum ada notulen'}</span>{agenda.hasQrToken ? <span className="agenda-mini-state agenda-mini-state--ready"><QrCode size={15} /> QR aktif</span> : null}</div><div className="agenda-card__actions">{canViewMinutes ? <button aria-label={`Buka notulen ${agenda.title}`} onClick={() => setMinutesAgenda(agenda)} type="button"><FileText size={16} /> Notulen</button> : null}{canIssueQr ? <button aria-label={`Kelola QR ${agenda.title}`} onClick={() => setQrAgenda(agenda)} type="button"><QrCode size={16} /> QR</button> : null}<button aria-label={`Ubah ${agenda.title}`} disabled={!canUpdate} onClick={() => setDialog(agenda)} type="button"><Edit3 size={16} /></button><button aria-label={`Hapus ${agenda.title}`} className="agenda-action-danger" disabled={!canDelete} onClick={() => setDeleteTarget(agenda)} type="button"><Trash2 size={16} /></button></div></div></div></article>
        })}</div> : <div className="agenda-empty"><CalendarDays size={34} /><h3>Belum ada agenda yang cocok</h3><p>Ubah pencarian atau filter, atau tambahkan agenda baru bila kamu memiliki akses.</p></div>}
      </div>

      {!canCreate && !canUpdate && !canDelete && !canManageMinutes ? <p className="agenda-readonly"><ShieldCheck size={17} /> Akses hanya lihat. Perubahan agenda dan notulen memerlukan izin sesuai peran.</p> : null}

      {dialog ? <AgendaDialog agenda={dialog === 'new' ? null : dialog} onClose={() => setDialog(null)} onSubmit={(input) => saveAgenda(dialog === 'new' ? null : dialog.id, input)} saving={saving} /> : null}
      {minutesAgenda ? <MinutesDialog agenda={minutesAgenda} canManage={canManageMinutes} minutes={snapshot.minutes.find((entry) => entry.agendaId === minutesAgenda.id) ?? null} onChanged={reload} onClose={() => setMinutesAgenda(null)} service={activeService} /> : null}
      {qrAgenda ? <AgendaQrDialog agenda={qrAgenda} onClose={() => setQrAgenda(null)} onIssued={reload} service={activeService} /> : null}
      {deleteTarget ? <AgendaDeleteDialog onClose={() => setDeleteTarget(null)} onConfirm={async () => { if (await deleteAgenda(deleteTarget.id)) setDeleteTarget(null) }} saving={saving} title={deleteTarget.title} /> : null}
    </section>
  )
}
