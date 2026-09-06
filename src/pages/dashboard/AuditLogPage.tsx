import { CustomSelect } from '../../components/form/CustomSelect'
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock3,
  Database,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import { formatWibDateTime } from '../../lib/utils'
import { auditTrashService } from '../../features/audit-trash/auditTrashService'
import type { AuditEntry, AuditTrashService } from '../../features/audit-trash/types'
import { useAuditLog } from '../../features/audit-trash/useAuditLog'
import './auditTrash.css'

const moduleOptions = ['', 'access', 'residents', 'dues', 'funds', 'agenda', 'attendance', 'minutes', 'aspiration', 'announcements', 'gallery', 'media', 'history', 'homepage', 'settings', 'system_info']

const moduleLabels: Record<string, string> = {
  access: 'Akun & Peran',
  users: 'Akun & Peran - Pengguna',
  roles: 'Akun & Peran - Peran',
  permissions: 'Akun & Peran - Hak Akses',
  role_permissions: 'Akun & Peran - Hak Akses Peran',
  user_roles: 'Akun & Peran - Peran Pengguna',
  aspiration: 'Aspirasi',
  aspirations: 'Aspirasi',
}

function titleCase(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function moduleLabel(value: string) {
  return moduleLabels[value] ?? titleCase(value)
}

function actionLabel(value: string) {
  const normalized = value.toLowerCase()
  if (normalized === 'insert') return 'Membuat'
  if (normalized === 'update') return 'Mengubah'
  if (normalized === 'delete') return 'Menghapus permanen'
  if (normalized === 'soft_delete') return 'Memindahkan ke data terhapus'
  if (normalized === 'restore') return 'Memulihkan'
  return titleCase(value)
}

function formatTime(value: string) {
  return formatWibDateTime(value)
}

function JsonPanel({ label, value }: { label: string; value: AuditEntry['beforeData'] }) {
  return <section><h4>{label}</h4>{value === null ? <p className="audit-json-empty">Tidak ada data.</p> : <pre>{JSON.stringify(value, null, 2)}</pre>}</section>
}

function AuditDetailDialog({ entry, onClose }: { entry: AuditEntry; onClose: () => void }) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose })
  return <div className="audit-trash-backdrop" data-modal-root role="presentation"><section aria-labelledby="audit-detail-title" aria-modal="true" className="audit-detail-dialog" ref={dialogRef} role="dialog" tabIndex={-1}><header><div><span>{actionLabel(entry.action)} data</span><h3 id="audit-detail-title">{moduleLabel(entry.module)}</h3></div><button aria-label="Tutup detail audit" onClick={onClose} type="button"><X size={18} /></button></header><dl><div><dt>Pelaku</dt><dd>{entry.actorDisplayName || entry.actorEmail || 'Sistem'}</dd></div><div><dt>Waktu</dt><dd>{formatTime(entry.createdAt)}</dd></div><div><dt>Identitas data</dt><dd><code>{entry.entityId || '-'}</code></dd></div></dl><div className="audit-json-grid"><JsonPanel label="Sebelum" value={entry.beforeData} /><JsonPanel label="Sesudah" value={entry.afterData} /></div></section></div>
}

export function AuditLogPage({ service = auditTrashService }: { service?: AuditTrashService }) {
  const { entries, module, action, page, loading, error, hasNext, setModule, setAction, setSearch, previous, next, reload } = useAuditLog(service)
  const [searchDraft, setSearchDraft] = useState('')
  const [selected, setSelected] = useState<AuditEntry | null>(null)

  return (
    <section className="audit-trash-page">
      <header className="audit-trash-heading"><div><span>Jejak perubahan</span><h2>Riwayat Perubahan</h2><p>Catatan perubahan untuk melihat siapa mengubah apa dan kapan, tanpa menyimpan alamat IP atau identitas perangkat.</p></div><div><ShieldCheck size={18} /> Hanya pengurus berizin</div></header>

      <div className="audit-overview"><article><Activity size={21} /><span>Entri halaman ini<strong>{entries.length}</strong></span></article><article><UserRound size={21} /><span>Pelaku teridentifikasi<strong>{new Set(entries.map((entry) => entry.actorUserId).filter(Boolean)).size}</strong></span></article><article><Database size={21} /><span>Modul tercatat<strong>{new Set(entries.map((entry) => entry.module)).size}</strong></span></article></div>

      <form className="audit-filter-bar" onSubmit={(event) => { event.preventDefault(); setSearch(searchDraft.trim()) }}>
        <label className="audit-search"><Search size={16} /><input aria-label="Cari Audit Log" onChange={(event) => setSearchDraft(event.target.value)} placeholder="Cari pelaku, bagian, atau ID data..." value={searchDraft} /></label>
        <label><span>Modul</span><CustomSelect aria-label="Filter modul Audit Log" onChange={(event) => setModule(event.target.value)} value={module}>{moduleOptions.map((value) => <option key={value || 'all'} value={value}>{value ? moduleLabel(value) : 'Semua modul'}</option>)}</CustomSelect></label>
        <label><span>Aksi</span><CustomSelect aria-label="Filter aksi Audit Log" onChange={(event) => setAction(event.target.value)} value={action}><option value="">Semua aksi</option><option value="insert">Membuat</option><option value="update">Mengubah</option><option value="soft_delete">Memindahkan ke data terhapus</option><option value="restore">Memulihkan</option><option value="delete">Menghapus permanen</option></CustomSelect></label>
        <button type="submit">Terapkan</button>
      </form>

      {error ? <div className="audit-trash-alert" role="alert"><AlertCircle size={18} /><span>{error}</span><button onClick={() => void reload()} type="button"><RefreshCw size={16} /> Muat ulang</button></div> : null}

      <div className="audit-table-panel">
        {loading ? <div className="audit-trash-loading" role="status"><span /><p>Memuat jejak perubahan...</p></div> : entries.length === 0 ? <div className="audit-trash-empty"><Activity size={34} /><h3>Belum ada catatan yang cocok</h3><p>Ubah filter atau tunggu aktivitas dashboard berikutnya.</p></div> : <div className="audit-table-wrap"><table><thead><tr><th>Waktu</th><th>Pelaku</th><th>Aksi</th><th>Bagian</th><th>Data</th><th aria-label="Detail" /></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td data-label="Waktu"><Clock3 size={14} /> {formatTime(entry.createdAt)}</td><td data-label="Pelaku"><strong>{entry.actorDisplayName || 'Sistem'}</strong><small>{entry.actorEmail || 'Aksi otomatis'}</small></td><td data-label="Aksi"><span className={`audit-action audit-action--${entry.action.toLowerCase()}`}>{actionLabel(entry.action)}</span></td><td data-label="Bagian">{moduleLabel(entry.module)}</td><td data-label="Data"><code>{entry.entityId?.slice(0, 8) || '-'}</code></td><td><button aria-label={`Lihat detail audit ${entry.id}`} onClick={() => setSelected(entry)} type="button">Detail</button></td></tr>)}</tbody></table></div>}
        <footer className="audit-pagination"><span>Halaman {page + 1}</span><div><button disabled={page === 0 || loading} onClick={previous} type="button"><ArrowLeft size={16} /> Sebelumnya</button><button disabled={!hasNext || loading} onClick={next} type="button">Berikutnya <ArrowRight size={16} /></button></div></footer>
      </div>
      {selected ? <AuditDetailDialog entry={selected} onClose={() => setSelected(null)} /> : null}
    </section>
  )
}
