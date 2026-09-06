import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Filter,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  UserCheck,
  UserRoundCheck,
  UserRoundX,
  X,
  XCircle,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import { useAuth } from '../auth/AuthProvider'
import { formatWibDateTime } from '../../lib/utils'
import { demoAgendaService, demoAttendanceService } from './agendaDemoService'
import { ATTENDANCE_LABELS, summarizeAttendance } from './agendaDomain'
import { agendaService, attendanceService } from './agendaService'
import type { AgendaDataService, AttendanceDataService, AttendanceInput, AttendanceStatus, CheckinRequest } from './types'
import { useAgenda } from './useAgenda'
import { useAttendance } from './useAttendance'
import './agenda-admin.css'

type Confirmation =
  | { kind: 'save' }
  | { kind: 'review'; request: CheckinRequest; accept: boolean }
  | { kind: 'switch-agenda'; agendaId: string }
type AttendanceSortOrder = 'house_asc' | 'head_asc' | 'status'
type AttendanceStatusFilter = AttendanceStatus | 'all'
const PAGE_SIZE = 10

function formatDateTime(value: string) {
  return formatWibDateTime(value)
}

function normalizeAttendanceNote(note: string | null) {
  return note?.trim() || null
}

function AttendanceConfirmationDialog({ confirmation, summary, agendaTitle, changeCount, nextAgendaTitle, saving, onClose, onConfirm }: {
  confirmation: Confirmation
  summary: { present: number; excused: number; absent: number }
  agendaTitle?: string
  changeCount: number
  nextAgendaTitle?: string
  saving: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })
  const title = confirmation.kind === 'save'
    ? 'Simpan perubahan absensi?'
    : confirmation.kind === 'switch-agenda'
      ? 'Ganti agenda dan batalkan perubahan?'
      : `${confirmation.accept ? 'Terima' : 'Tolak'} request ${confirmation.request.houseNumber}?`
  const note = confirmation.kind === 'save'
    ? `${changeCount} perubahan rumah akan disimpan untuk ${agendaTitle ?? 'agenda ini'}. Rekap setelah perubahan: ${summary.present} hadir, ${summary.excused} izin, dan ${summary.absent} belum hadir.`
    : confirmation.kind === 'switch-agenda'
      ? `Perubahan absensi yang belum disimpan untuk ${agendaTitle ?? 'agenda aktif'} akan dibatalkan. Lanjut ke ${nextAgendaTitle ?? 'agenda yang dipilih'}?`
      : confirmation.accept
        ? 'Rumah akan ditandai Hadir dengan sumber QR setelah pengurus menerima request.'
        : 'Request akan ditandai Ditolak dan tidak mengubah status absensi rumah.'
  const confirmLabel = confirmation.kind === 'save'
    ? 'Ya, simpan absensi'
    : confirmation.kind === 'switch-agenda'
      ? 'Ya, ganti agenda'
      : confirmation.accept
        ? 'Ya, terima sebagai hadir'
        : 'Ya, tolak request'
  const destructive = confirmation.kind === 'switch-agenda' || (confirmation.kind === 'review' && !confirmation.accept)

  return <div className="agenda-dialog-backdrop" data-modal-root role="presentation"><section aria-labelledby="attendance-confirm-title" aria-modal="true" className="agenda-dialog agenda-dialog--compact" ref={dialogRef} role="alertdialog" tabIndex={-1}><header className="agenda-dialog__header"><div><span>Konfirmasi absensi</span><h2 id="attendance-confirm-title">{title}</h2></div><button aria-label="Tutup konfirmasi" className="agenda-icon-button" disabled={saving} onClick={onClose} type="button"><X size={20} /></button></header><div className="agenda-review"><p className="agenda-review__note"><ShieldCheck size={18} /> {note}</p><footer className="agenda-dialog__actions"><button className="agenda-button agenda-button--secondary" disabled={saving} onClick={onClose} type="button">Batal</button><button className={`agenda-button ${destructive ? 'agenda-button--danger' : 'agenda-button--primary'}`} disabled={saving} onClick={onConfirm} type="button">{saving ? 'Memproses...' : confirmLabel}</button></footer></div></section></div>
}

export function AttendanceAdminPage({ agendaDataService, service }: { agendaDataService?: AgendaDataService; service?: AttendanceDataService }) {
  const { can, isDemo } = useAuth()
  const activeAgendaService = agendaDataService ?? (isDemo ? demoAgendaService : agendaService)
  const activeAttendanceService = service ?? (isDemo ? demoAttendanceService : attendanceService)
  const agendaState = useAgenda(activeAgendaService)
  const canManage = can('attendance.manage')
  const [selectedAgendaId, setSelectedAgendaId] = useState('')
  const effectiveAgendaId = selectedAgendaId || agendaState.snapshot.agendas[0]?.id || ''
  const attendanceState = useAttendance(canManage ? effectiveAgendaId : '', activeAttendanceService)
  const [changes, setChanges] = useState<Record<string, AttendanceInput>>({})
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<AttendanceStatusFilter>('all')
  const [sortOrder, setSortOrder] = useState<AttendanceSortOrder>('house_asc')
  const [page, setPage] = useState(1)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const selectedAgenda = agendaState.snapshot.agendas.find((agenda) => agenda.id === effectiveAgendaId)

  const effectiveChanges = useMemo(() => {
    const baselineByHouseId = new Map(attendanceState.snapshot.rows.map((row) => [row.houseId, row]))
    return Object.fromEntries(Object.entries(changes).flatMap(([houseId, change]) => {
      const baseline = baselineByHouseId.get(houseId)
      if (!baseline) return []
      const normalizedChange = { ...change, note: normalizeAttendanceNote(change.note) }
      if (
        baseline.status === normalizedChange.status
        && normalizeAttendanceNote(baseline.note) === normalizedChange.note
      ) return []
      return [[houseId, normalizedChange]]
    })) as Record<string, AttendanceInput>
  }, [attendanceState.snapshot.rows, changes])

  const mergedRows = useMemo(() => attendanceState.snapshot.rows.map((row) => {
    const changed = changes[row.houseId]
    return changed ? { ...row, status: changed.status, note: changed.note ?? '' } : row
  }), [attendanceState.snapshot.rows, changes])
  const summary = useMemo(() => summarizeAttendance(mergedRows), [mergedRows])
  const filteredRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('id-ID')
    const matches = mergedRows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false
      return !term || row.houseNumber.toLocaleLowerCase('id-ID').includes(term) || row.headName?.toLocaleLowerCase('id-ID').includes(term)
    })
    const statusOrder: Record<AttendanceStatus, number> = { present: 0, excused: 1, absent: 2 }
    return [...matches].sort((left, right) => {
      const byHouse = left.houseNumber.localeCompare(right.houseNumber, 'id-ID', { numeric: true })
      if (sortOrder === 'head_asc') return (left.headName ?? '').localeCompare(right.headName ?? '', 'id-ID') || byHouse
      if (sortOrder === 'status') return statusOrder[left.status] - statusOrder[right.status] || byHouse
      return byHouse
    })
  }, [mergedRows, search, sortOrder, statusFilter])
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
  const activePage = Math.min(page, pageCount)
  const visibleRows = filteredRows.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE)
  const pendingRequests = attendanceState.snapshot.requests.filter((request) => request.status === 'pending')
  const dirty = Object.keys(effectiveChanges).length > 0

  function updateRow(houseId: string, status: AttendanceStatus, note: string) {
    const baseline = attendanceState.snapshot.rows.find((row) => row.houseId === houseId)
    if (!baseline) return
    const nextNote = note || null

    setChanges((current) => {
      if (baseline.status === status && (baseline.note || null) === nextNote) {
        if (!current[houseId]) return current
        const next = { ...current }
        delete next[houseId]
        return next
      }
      return { ...current, [houseId]: { houseId, status, note: nextNote } }
    })
  }

  function switchAgenda(agendaId: string) {
    setSelectedAgendaId(agendaId)
    setChanges({})
    setSearch('')
    setStatusFilter('all')
    setPage(1)
  }

  function requestAgendaSwitch(agendaId: string) {
    if (agendaId === effectiveAgendaId) return
    if (dirty) {
      setConfirmation({ kind: 'switch-agenda', agendaId })
      return
    }
    switchAgenda(agendaId)
  }

  async function confirmAction() {
    if (!confirmation) return
    if (confirmation.kind === 'save') {
      const success = await attendanceState.saveBulk(Object.values(effectiveChanges))
      if (success) setChanges({})
    } else if (confirmation.kind === 'review') {
      await attendanceState.reviewRequest(confirmation.request.id, confirmation.accept)
    } else {
      switchAgenda(confirmation.agendaId)
    }
    setConfirmation(null)
  }

  if (agendaState.loading) return <section aria-label="Memuat Absensi" className="agenda-admin agenda-loading"><div className="agenda-loading__heading" /><div className="agenda-loading__summary">{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div><div className="agenda-loading__panel" /></section>

  return <section className="agenda-admin attendance-admin"><header className="agenda-heading"><div><span>Absensi per rumah</span><h2>Validasi manusia tetap yang utama.</h2><p>Catat Hadir, Izin, atau Belum hadir dari Data Warga. QR hanya mengirim permintaan untuk diperiksa pengurus.</p></div><button aria-label="Muat ulang Absensi" className="agenda-icon-button" disabled={!effectiveAgendaId} onClick={() => void attendanceState.reload()} type="button"><RefreshCw size={18} /></button></header>

    {agendaState.error ? <div className="agenda-alert agenda-alert--error" role="alert"><AlertCircle size={18} /><span>{agendaState.error}</span><button onClick={() => void agendaState.reload()} type="button">Coba lagi</button></div> : null}
    {attendanceState.error ? <div className="agenda-alert agenda-alert--error" role="alert"><AlertCircle size={18} /><span>{attendanceState.error}</span><button onClick={() => void attendanceState.reload()} type="button">Coba lagi</button></div> : null}
    {attendanceState.notice ? <div className="agenda-alert agenda-alert--success" role="status"><CheckCircle2 size={18} /><span>{attendanceState.notice}</span><button aria-label="Tutup notifikasi" onClick={attendanceState.clearNotice} type="button"><X size={17} /></button></div> : null}

    <div className="attendance-agenda-picker"><label><span>Pilih agenda</span><CustomSelect aria-label="Pilih agenda absensi" onChange={(event) => requestAgendaSwitch(event.target.value)} value={effectiveAgendaId}><option disabled value="">{agendaState.snapshot.agendas.length ? 'Pilih agenda...' : 'Belum ada agenda'}</option>{agendaState.snapshot.agendas.map((agenda) => <option key={agenda.id} value={agenda.id}>{agenda.referenceCode} · {agenda.title}</option>)}</CustomSelect></label>{selectedAgenda ? <div><strong>{selectedAgenda.title}</strong><span>{formatDateTime(selectedAgenda.startAt)} · {selectedAgenda.location}</span></div> : null}</div>

    {!canManage ? <p className="agenda-readonly"><ShieldCheck size={17} /> Hak akses pengelolaan absensi diperlukan untuk membuka direktori rumah dan mengelola absensi.<code className="sr-only">attendance.manage</code></p> : !effectiveAgendaId ? <div className="agenda-empty"><ClipboardCheck size={34} /><h3>Belum ada agenda</h3><p>Buat agenda terlebih dahulu sebelum mencatat absensi.</p></div> : attendanceState.loading ? <div className="agenda-panel agenda-inline-loading"><RefreshCw className="agenda-spin" size={25} /><span>Memuat direktori rumah...</span></div> : <>
      <div className="attendance-summary-grid"><article><span><UserCheck size={20} /></span><div><small>Total rumah</small><strong>{summary.total}</strong></div></article><article className="attendance-summary--present"><span><UserRoundCheck size={20} /></span><div><small>Hadir</small><strong>{summary.present}</strong></div></article><article className="attendance-summary--excused"><span><Clock3 size={20} /></span><div><small>Izin</small><strong>{summary.excused}</strong></div></article><article className="attendance-summary--absent"><span><UserRoundX size={20} /></span><div><small>Belum hadir</small><strong>{summary.absent}</strong></div></article><article className="attendance-summary--percentage"><div><small>Persentase hadir</small><strong>{summary.percentage}%</strong><span><i style={{ width: `${summary.percentage}%` }} /></span></div></article></div>

      {pendingRequests.length ? <section className="attendance-request-panel"><header><div><span>Permintaan kehadiran via QR</span><h3>{pendingRequests.length} rumah perlu divalidasi</h3></div><ShieldCheck size={22} /></header><div>{pendingRequests.map((request) => <article key={request.id}><span className="attendance-house-avatar">{request.houseNumber}</span><div><strong>{request.headName || 'Kepala keluarga belum tersedia'}</strong><small>Dikirim {formatDateTime(request.requestedAt)}</small></div><div><button aria-label={`Tolak request ${request.houseNumber}`} className="attendance-reject" onClick={() => setConfirmation({ kind: 'review', request, accept: false })} type="button"><XCircle size={16} /> Tolak</button><button aria-label={`Terima request ${request.houseNumber}`} className="attendance-accept" onClick={() => setConfirmation({ kind: 'review', request, accept: true })} type="button"><CheckCircle2 size={16} /> Terima hadir</button></div></article>)}</div></section> : null}

      <section className="agenda-panel attendance-table-panel">
        <header className="agenda-panel__header">
          <div><span>Daftar rumah aktif</span><h3>{filteredRows.length} rumah</h3></div>
          <div className="agenda-panel__tools">
            <label className="agenda-search"><Search size={16} /><input aria-label="Cari rumah atau kepala keluarga" onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Cari D26 atau nama..." value={search} /></label>
            <label className="agenda-search"><Filter size={16} /><CustomSelect aria-label="Filter status absensi" onChange={(event) => { setStatusFilter(event.target.value as AttendanceStatusFilter); setPage(1) }} value={statusFilter}><option value="all">Semua status</option><option value="present">Hadir</option><option value="excused">Izin</option><option value="absent">Belum hadir</option></CustomSelect></label>
            <CustomSelect aria-label="Urutkan daftar absensi" onChange={(event) => { setSortOrder(event.target.value as AttendanceSortOrder); setPage(1) }} value={sortOrder}><option value="house_asc">Nomor rumah</option><option value="head_asc">Nama kepala keluarga</option><option value="status">Status kehadiran</option></CustomSelect>
            {dirty ? <button className="agenda-button agenda-button--secondary" onClick={() => setChanges({})} type="button"><RotateCcw size={16} /> Batalkan perubahan</button> : null}
            <button className="agenda-button agenda-button--primary" disabled={attendanceState.saving || !dirty} onClick={() => setConfirmation({ kind: 'save' })} type="button"><Save size={17} /> {attendanceState.saving ? 'Menyimpan...' : `Simpan absensi${dirty ? ` (${Object.keys(effectiveChanges).length})` : ''}`}</button>
          </div>
        </header>
        {visibleRows.length ? <>
          <div className="attendance-table-wrap"><table className="attendance-table"><thead><tr><th>Rumah</th><th>Kepala keluarga</th><th>Status</th><th>Catatan internal</th><th>Sumber</th></tr></thead><tbody>{visibleRows.map((row) => <tr className={effectiveChanges[row.houseId] ? 'attendance-row--changed' : ''} key={row.houseId}><td data-label="Rumah"><strong>{row.houseNumber}</strong></td><td data-label="Kepala keluarga"><span>{row.headName || 'Belum ada data aktif'}</span></td><td data-label="Status"><div className="attendance-status-options">{(['present', 'excused', 'absent'] as AttendanceStatus[]).map((status) => <button aria-pressed={row.status === status} className={`attendance-status-button attendance-status-button--${status}`} key={status} onClick={() => updateRow(row.houseId, status, row.note)} type="button">{row.status === status ? <Check size={14} /> : null}{ATTENDANCE_LABELS[status]}</button>)}</div></td><td data-label="Catatan"><input aria-label={`Catatan ${row.houseNumber}`} maxLength={300} onChange={(event) => updateRow(row.houseId, row.status, event.target.value)} placeholder={row.status === 'excused' ? 'Alasan izin (internal)' : 'Catatan opsional'} value={row.note} /></td><td data-label="Sumber"><span className={`attendance-source attendance-source--${row.source}`}>{row.source === 'qr' ? 'QR tervalidasi' : 'Manual'}</span></td></tr>)}</tbody></table></div>
          <nav aria-label="Pagination daftar absensi" className="attendance-pagination"><span>Halaman {activePage} dari {pageCount} - {filteredRows.length} rumah</span><div><button aria-label="Halaman absensi sebelumnya" disabled={activePage === 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button"><ChevronLeft size={17} /></button><button aria-label="Halaman absensi berikutnya" disabled={activePage === pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} type="button"><ChevronRight size={17} /></button></div></nav>
        </> : <div className="agenda-empty"><Search size={30} /><h3>Rumah tidak ditemukan</h3><p>Coba kata kunci lain.</p></div>}
      </section>
    </>}

    {confirmation ? <AttendanceConfirmationDialog agendaTitle={selectedAgenda?.title} changeCount={Object.keys(effectiveChanges).length} confirmation={confirmation} nextAgendaTitle={confirmation.kind === 'switch-agenda' ? agendaState.snapshot.agendas.find((agenda) => agenda.id === confirmation.agendaId)?.title : undefined} onClose={() => setConfirmation(null)} onConfirm={() => void confirmAction()} saving={attendanceState.saving} summary={summary} /> : null}
  </section>
}
