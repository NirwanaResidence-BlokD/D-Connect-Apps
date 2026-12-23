import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  ArchiveRestore,
  CheckCircle2,
  Clock3,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import { formatWibDateTime } from '../../lib/utils'
import { auditTrashService } from '../../features/audit-trash/auditTrashService'
import type { AuditTrashService, TrashItem } from '../../features/audit-trash/types'
import { useTrash } from '../../features/audit-trash/useTrash'
import './auditTrash.css'

const moduleOptions = ['', 'residents', 'dues', 'funds', 'agenda', 'minutes', 'attendance', 'aspirations', 'announcements', 'gallery', 'media', 'history']
const permanentDeleteConfirmation = 'HAPUS PERMANEN'

const moduleLabels: Record<string, string> = {
  residents: 'Data Warga',
  dues: 'Iuran Kas Warga',
  funds: 'Dana Kegiatan',
  agenda: 'Agenda',
  minutes: 'Notulen',
  attendance: 'Absensi',
  aspiration: 'Aspirasi',
  aspirations: 'Aspirasi',
  announcements: 'Pengumuman',
  gallery: 'Galeri',
  media: 'Galeri Media',
  history: 'Sejarah Blok D',
}

function titleCase(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function moduleLabel(value: string) {
  return moduleLabels[value] ?? titleCase(value)
}

function RestoreDialog({ item, restoring, onClose, onConfirm }: { item: TrashItem; restoring: boolean; onClose: () => void; onConfirm: () => void }) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: restoring })
  return (
    <div className="audit-trash-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="restore-title" aria-modal="true" className="restore-dialog" ref={dialogRef} role="alertdialog" tabIndex={-1}>
        <span><ArchiveRestore size={24} /></span>
        <h3 id="restore-title">Pulihkan data ini?</h3>
        <p>Data akan kembali ke bagian asal. Data induk yang terhapus harus dipulihkan lebih dahulu, dan data turunan akan ikut dipulihkan dengan aman.</p>
        <dl>
          <div><dt>Modul</dt><dd>{moduleLabel(item.module)}</dd></div>
          <div><dt>Data</dt><dd>{item.label}</dd></div>
          <div><dt>Sumber data</dt><dd><code>{item.tableName}</code></dd></div>
        </dl>
        <div>
          <button disabled={restoring} onClick={onClose} type="button">Batal</button>
          <button className="is-primary" disabled={restoring} onClick={onConfirm} type="button">{restoring ? 'Memulihkan...' : 'Ya, pulihkan data'}</button>
        </div>
      </section>
    </div>
  )
}

function PermanentDeleteDialog({ item, deleting, error, onClose, onConfirm }: { item: TrashItem; deleting: boolean; error?: string | null; onClose: () => void; onConfirm: (confirmation: string) => void }) {
  const [confirmation, setConfirmation] = useState('')
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: deleting })
  const confirmed = confirmation === permanentDeleteConfirmation

  return (
    <div className="audit-trash-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="permanent-delete-title" aria-modal="true" className="restore-dialog restore-dialog--danger" ref={dialogRef} role="alertdialog" tabIndex={-1}>
        <span><ShieldAlert size={24} /></span>
        <h3 id="permanent-delete-title">Hapus permanen data ini?</h3>
        <p>Aksi ini tidak dapat dibatalkan. Hanya Superadmin saat mode pemeliharaan aktif yang dapat melakukannya, dan data yang masih dipakai bagian lain akan ditolak.</p>
        {error ? <div className="trash-dialog-error" role="alert"><AlertCircle size={16} /><span>{error}</span></div> : null}
        <dl>
          <div><dt>Modul</dt><dd>{moduleLabel(item.module)}</dd></div>
          <div><dt>Data</dt><dd>{item.label}</dd></div>
          <div><dt>Identitas data</dt><dd><code>{item.entityId}</code></dd></div>
        </dl>
        <label className="trash-confirmation-field">
          <span>Ketik <strong>{permanentDeleteConfirmation}</strong> untuk melanjutkan</span>
          <input autoComplete="off" disabled={deleting} onChange={(event) => setConfirmation(event.target.value)} value={confirmation} />
        </label>
        <div>
          <button disabled={deleting} onClick={onClose} type="button">Batal</button>
          <button className="is-danger" disabled={deleting || !confirmed} onClick={() => onConfirm(confirmation)} type="button">{deleting ? 'Menghapus permanen...' : 'Ya, hapus permanen'}</button>
        </div>
      </section>
    </div>
  )
}

export function TrashPage({ service = auditTrashService }: { service?: AuditTrashService }) {
  const {
    items,
    module,
    loading,
    restoring,
    deleting,
    error,
    notice,
    setModule,
    reload,
    restore,
    permanentlyDelete,
    clearNotice,
  } = useTrash(service)
  const [restoreTarget, setRestoreTarget] = useState<TrashItem | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TrashItem | null>(null)
  const processing = restoring || deleting

  return (
    <section className="audit-trash-page">
      <header className="audit-trash-heading">
        <div><span>Pemulihan data</span><h2>Data Terhapus</h2><p>Data penting disembunyikan dari tampilan aktif dan tetap tersedia untuk dipulihkan oleh Superadmin.</p></div>
        <div><ShieldAlert size={18} /> Hapus permanen hanya saat mode pemeliharaan aktif</div>
      </header>

      {notice ? <div className="audit-trash-alert is-success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={clearNotice} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="audit-trash-alert" role="alert"><AlertCircle size={18} /><span>{error}</span><button onClick={() => void reload()} type="button"><RefreshCw size={16} /> Muat ulang</button></div> : null}

      <div className="trash-toolbar"><div><Trash2 size={18} /><span>Data terhapus<strong>{items.length}</strong></span></div><label><span>Modul</span><CustomSelect aria-label="Filter modul Trash" onChange={(event) => setModule(event.target.value)} value={module}>{moduleOptions.map((value) => <option key={value || 'all'} value={value}>{value ? moduleLabel(value) : 'Semua modul'}</option>)}</CustomSelect></label></div>

      {loading ? <div className="audit-trash-loading" role="status"><span /><p>Memuat data terhapus...</p></div> : items.length === 0 ? <div className="audit-trash-empty"><Trash2 size={36} /><h3>Tempat sampah kosong</h3><p>Tidak ada data terhapus untuk filter ini.</p></div> : (
        <div className="trash-grid">
          {items.map((item) => (
            <article key={`${item.tableName}-${item.entityId}`}>
              <header><span>{moduleLabel(item.module)}</span><span className="trash-card-kind">Data tersimpan</span></header>
              <h3>{item.label}</h3>
              <div><Clock3 size={14} /><span>Dihapus {formatWibDateTime(item.deletedAt)}</span></div>
              <small>Oleh {item.deletedByName || item.deletedByEmail || 'Sistem'}</small>
              <div className="trash-card-actions">
                <button disabled={processing} onClick={() => setRestoreTarget(item)} type="button"><ArchiveRestore size={16} /> Pulihkan</button>
                <button aria-label={`Hapus permanen ${item.label}`} className="is-danger" disabled={processing} onClick={() => setDeleteTarget(item)} type="button"><Trash2 size={16} /> Hapus permanen</button>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="trash-safety-note"><ShieldAlert size={18} /><p><strong>Penghapusan permanen memiliki tiga lapis pengaman.</strong> Route Superadmin, maintenance mode aktif, dan frasa konfirmasi wajib divalidasi kembali oleh database.</p></div>
      {restoreTarget ? <RestoreDialog item={restoreTarget} onClose={() => setRestoreTarget(null)} onConfirm={() => void (async () => { if (await restore(restoreTarget)) setRestoreTarget(null) })()} restoring={restoring} /> : null}
      {deleteTarget ? <PermanentDeleteDialog deleting={deleting} error={error} item={deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={(confirmation) => void (async () => { if (await permanentlyDelete(deleteTarget, confirmation)) setDeleteTarget(null) })()} /> : null}
    </section>
  )
}
