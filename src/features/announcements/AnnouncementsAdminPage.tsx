import { CustomSelect } from '../../components/form/CustomSelect'
import { WibDateTimeInput } from '../../components/form/WibDateTimeInput'
import {
  AlertCircle,
  Archive,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Edit3,
  Eye,
  FileText,
  ImagePlus,
  Megaphone,
  Pin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import { formatWibDate, formatWibDateTime, formatWibInputDateTime, parseWibInputDateTime } from '../../lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { MediaPickerDialog } from '../media/MediaPickerDialog'
import { announcementState, announcementStateLabel, slugifyAnnouncement, type AnnouncementState } from './announcementDomain'
import { announcementAdminService } from './announcementService'
import type { Announcement, AnnouncementAdminService, AnnouncementInput } from './types'
import { useAnnouncements } from './useAnnouncements'
import './announcements.css'

type FormState = {
  title: string
  slug: string
  content: string
  attachmentMediaId: string | null
  isPinned: boolean
  isPublished: boolean
  publishFrom: string
  publishUntil: string
}

type StoredAnnouncementDraft = {
  baseUpdatedAt: string | null
  form: FormState
  savedAt: string
}

function draftKey(item: Announcement | null) {
  return `dconnect:announcement-draft:${item?.id ?? 'new'}`
}

function loadDraft(item: Announcement | null) {
  const fallback = initialForm(item)
  try {
    const raw = window.localStorage.getItem(draftKey(item))
    if (!raw) return fallback
    const stored = JSON.parse(raw) as StoredAnnouncementDraft
    const savedAt = new Date(stored.savedAt).getTime()
    const expired = !Number.isFinite(savedAt) || Date.now() - savedAt > 7 * 24 * 60 * 60 * 1000
    if (expired || stored.baseUpdatedAt !== (item?.updatedAt ?? null) || !stored.form || typeof stored.form.title !== 'string' || typeof stored.form.content !== 'string') return fallback
    return stored.form
  } catch {
    return fallback
  }
}

function toLocalInput(value: string | null) {
  return value ? formatWibInputDateTime(value) : ''
}

function fromLocalInput(value: string) {
  return value ? parseWibInputDateTime(value) : null
}

function initialForm(item: Announcement | null): FormState {
  return item ? {
    title: item.title,
    slug: item.slug,
    content: item.content,
    attachmentMediaId: item.attachmentMediaId,
    isPinned: item.isPinned,
    isPublished: item.isPublished,
    publishFrom: toLocalInput(item.publishFrom),
    publishUntil: toLocalInput(item.publishUntil),
  } : {
    title: '',
    slug: '',
    content: '',
    attachmentMediaId: null,
    isPinned: false,
    isPublished: false,
    publishFrom: '',
    publishUntil: '',
  }
}

function AnnouncementDialog({ item, saving, onClose, onSubmit }: {
  item: Announcement | null
  saving: boolean
  onClose: () => void
  onSubmit: (input: AnnouncementInput) => Promise<boolean>
}) {
  const storageKey = draftKey(item)
  const [form, setForm] = useState(() => loadDraft(item))
  const [review, setReview] = useState(false)
  const [validation, setValidation] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [draftStatus, setDraftStatus] = useState<'idle' | 'pending' | 'saved'>('idle')
  const formRef = useRef(form)
  const dirtyRef = useRef(false)
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })
  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setDraftStatus('pending')
    setForm((current) => ({ ...current, [key]: value }))
  }

  function persistDraft(value: FormState, updateStatus = true) {
    try {
      if (!item && !value.title.trim() && !value.content.trim()) {
        window.localStorage.removeItem(storageKey)
        if (updateStatus) setDraftStatus('idle')
        return
      }
      const stored: StoredAnnouncementDraft = { baseUpdatedAt: item?.updatedAt ?? null, form: value, savedAt: new Date().toISOString() }
      window.localStorage.setItem(storageKey, JSON.stringify(stored))
      dirtyRef.current = false
      if (updateStatus) setDraftStatus('saved')
    } catch {
      if (updateStatus) setDraftStatus('idle')
    }
  }

  useEffect(() => {
    formRef.current = form
    dirtyRef.current = true
    const timer = window.setTimeout(() => persistDraft(form), 500)
    return () => window.clearTimeout(timer)
  // The storage key is stable for the lifetime of one dialog.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form])

  useEffect(() => {
    const flush = () => { if (dirtyRef.current) persistDraft(formRef.current, false) }
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  // The dialog instance owns one draft slot until it closes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function validate() {
    if (form.title.trim().length < 3) return 'Judul minimal 3 karakter.'
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug)) return 'Tautan URL belum valid.'
    if (form.content.trim().length < 10) return 'Isi pengumuman minimal 10 karakter.'
    if (form.publishFrom && form.publishUntil && new Date(form.publishUntil) < new Date(form.publishFrom)) return 'Akhir masa tayang tidak boleh lebih awal dari awal tayang.'
    return null
  }

  const input: AnnouncementInput = {
    title: form.title.trim(),
    slug: form.slug,
    content: form.content.trim(),
    attachmentMediaId: form.attachmentMediaId,
    isPinned: form.isPinned,
    isPublished: form.isPublished,
    publishFrom: fromLocalInput(form.publishFrom),
    publishUntil: fromLocalInput(form.publishUntil),
  }

  return (
    <div className="announcement-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="announcement-dialog-title" aria-modal="true" className="announcement-dialog" ref={dialogRef} role="dialog" tabIndex={-1}>
        <header><div><span>{item ? 'Edit pengumuman' : 'Pengumuman baru'}</span><h3 id="announcement-dialog-title">{review ? 'Periksa sebelum menyimpan' : item ? item.title : 'Buat Info Warga'}</h3></div><button aria-label="Tutup form pengumuman" disabled={saving} onClick={onClose} type="button"><X size={18} /></button></header>
        {review ? (
          <div className="announcement-review">
            <dl><div><dt>Judul</dt><dd>{form.title}</dd></div><div><dt>Tautan URL</dt><dd>/pengumuman/{form.slug}</dd></div><div><dt>Status</dt><dd>{form.isPublished ? 'Dipublikasikan' : 'Draf'}</dd></div><div><dt>Pin</dt><dd>{form.isPinned ? 'Ya' : 'Tidak'}</dd></div><div><dt>Lampiran</dt><dd>{form.attachmentMediaId ? '1 media dipilih' : 'Tidak ada'}</dd></div><div><dt>Mulai</dt><dd>{form.publishFrom ? formatWibDateTime(form.publishFrom) : 'Sekarang saat tayang'}</dd></div><div><dt>Berakhir</dt><dd>{form.publishUntil ? formatWibDateTime(form.publishUntil) : 'Tanpa batas waktu'}</dd></div></dl>
            <article><h4>Isi</h4><p>{form.content}</p></article>
          </div>
        ) : (
          <div className="announcement-form">
            <label><span>Judul *</span><input autoFocus maxLength={160} onChange={(event) => { const title = event.target.value; update('title', title); if (!item) update('slug', slugifyAnnouncement(title)) }} value={form.title} /></label>
            <label><span>Tautan URL *</span><div className="announcement-slug"><span>/pengumuman/</span><input aria-label="Slug *" onChange={(event) => update('slug', slugifyAnnouncement(event.target.value))} value={form.slug} /></div></label>
            <label className="announcement-content-field"><span>Isi pengumuman *</span><textarea aria-label="Isi pengumuman *" maxLength={10000} onChange={(event) => update('content', event.target.value)} placeholder="Tulis informasi lengkap untuk warga..." value={form.content} /><small>{form.content.length}/10000</small></label>
            <div className="announcement-form-grid"><label><span>Mulai tayang</span><WibDateTimeInput label="Mulai tayang" onChange={(value) => update('publishFrom', value)} value={form.publishFrom} /></label><label><span>Akhir tayang</span><WibDateTimeInput label="Akhir tayang" onChange={(value) => update('publishUntil', value)} value={form.publishUntil} /></label></div>
            <div className="announcement-toggles"><label><input aria-label="Publish" checked={form.isPublished} onChange={(event) => update('isPublished', event.target.checked)} type="checkbox" /><span><strong>Publikasikan</strong><small>Draf tidak tampil di halaman publik.</small></span></label><label><input aria-label="Pin pengumuman" checked={form.isPinned} onChange={(event) => update('isPinned', event.target.checked)} type="checkbox" /><span><strong>Pin pengumuman</strong><small>Diprioritaskan di atas info lain.</small></span></label></div>
            <button className="announcement-attachment" onClick={() => setPickerOpen(true)} type="button"><ImagePlus size={17} /> {form.attachmentMediaId ? 'Ganti gambar/lampiran' : 'Tambah gambar/lampiran'}</button>
            {validation ? <p className="announcement-validation" role="alert">{validation}</p> : null}
          </div>
        )}
        <div className="announcement-draft-status" role="status">{draftStatus === 'pending' ? 'Menyimpan draf lokal...' : draftStatus === 'saved' ? 'Draf lokal tersimpan' : 'Draf lokal aktif'}</div>
        <footer><button disabled={saving} onClick={() => review ? setReview(false) : onClose()} type="button">{review ? 'Kembali edit' : 'Batal'}</button><button className="is-primary" disabled={saving} onClick={() => void (async () => { if (!review) { const issue = validate(); setValidation(issue); if (!issue) setReview(true); return } if (await onSubmit(input)) { window.localStorage.removeItem(storageKey); dirtyRef.current = false; onClose() } })()} type="button">{saving ? 'Menyimpan...' : review ? item ? 'Simpan perubahan' : 'Buat pengumuman' : 'Tinjau pengumuman'}</button></footer>
      </section>
      {pickerOpen ? <MediaPickerDialog bucket="dconnect-public" onClose={() => setPickerOpen(false)} onSelect={(media) => update('attachmentMediaId', media?.id ?? null)} selectedId={form.attachmentMediaId} sourceModule="announcements" title="Pilih lampiran pengumuman" /> : null}
    </div>
  )
}

function DeleteDialog({ item, saving, onClose, onConfirm }: { item: Announcement; saving: boolean; onClose: () => void; onConfirm: () => void }) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })
  return <div className="announcement-backdrop" data-modal-root role="presentation"><section aria-label="Pindahkan ke Trash?" aria-labelledby={undefined} aria-modal="true" className="announcement-delete-dialog" ref={dialogRef} role="alertdialog" tabIndex={-1}><span><Trash2 size={23} /></span><h3 id="announcement-delete-title">Pindahkan ke data terhapus?</h3><p>Pengumuman tidak lagi tampil di dashboard aktif atau halaman publik, tetapi masih dapat dipulihkan.</p><blockquote>{item.title}</blockquote><div><button disabled={saving} onClick={onClose} type="button">Batal</button><button aria-label="Ya, pindahkan ke Trash" className="is-danger" disabled={saving} onClick={onConfirm} type="button">{saving ? 'Memproses...' : 'Ya, pindahkan'}</button></div></section></div>
}

function BulkArchiveDialog({ items, saving, onClose, onConfirm }: { items: Announcement[]; saving: boolean; onClose: () => void; onConfirm: () => void }) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })
  return <div className="announcement-backdrop" data-modal-root role="presentation"><section aria-labelledby="announcement-bulk-archive-title" aria-modal="true" className="announcement-delete-dialog" ref={dialogRef} role="alertdialog" tabIndex={-1}><span><Archive size={23} /></span><h3 id="announcement-bulk-archive-title">Arsipkan {items.length} pengumuman?</h3><p>Pengumuman tetap tersedia pada arsip publik, tetapi tidak lagi tampil sebagai informasi aktif.</p><blockquote>{items.map((item) => item.title).join(', ')}</blockquote><div><button disabled={saving} onClick={onClose} type="button">Batal</button><button className="is-danger" disabled={saving} onClick={onConfirm} type="button">{saving ? 'Memproses...' : `Ya, arsipkan ${items.length} pengumuman`}</button></div></section></div>
}

export function AnnouncementsAdminPage({ service = announcementAdminService }: { service?: AnnouncementAdminService }) {
  const { can } = useAuth()
  const { items, loading, saving, error, notice, reload, clearNotice, save, softDelete, archiveBulk } = useAnnouncements(service)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<AnnouncementState | 'all'>('all')
  const [editing, setEditing] = useState<Announcement | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Announcement | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkArchiveOpen, setBulkArchiveOpen] = useState(false)
  const selectAllRef = useRef<HTMLInputElement>(null)
  const canManage = can('announcements.manage')
  const filtered = useMemo(() => items.filter((item) => {
    const state = announcementState(item)
    const term = query.trim().toLocaleLowerCase('id-ID')
    return (filter === 'all' || state === filter) && (!term || [item.title, item.content, item.slug].some((value) => value.toLocaleLowerCase('id-ID').includes(term)))
  }), [filter, items, query])
  const counts = useMemo(() => ({
    active: items.filter((item) => announcementState(item) === 'active').length,
    scheduled: items.filter((item) => announcementState(item) === 'scheduled').length,
    draft: items.filter((item) => announcementState(item) === 'draft').length,
    archived: items.filter((item) => announcementState(item) === 'archived').length,
  }), [items])
  const eligibleFilteredIds = filtered.filter((item) => announcementState(item) !== 'archived').map((item) => item.id)
  const selectedItems = items.filter((item) => selectedIds.includes(item.id) && announcementState(item) !== 'archived')
  const allFilteredSelected = eligibleFilteredIds.length > 0 && eligibleFilteredIds.every((id) => selectedIds.includes(id))
  const someFilteredSelected = eligibleFilteredIds.some((id) => selectedIds.includes(id))

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someFilteredSelected && !allFilteredSelected
  }, [allFilteredSelected, someFilteredSelected])

  function toggleAllFiltered() {
    setSelectedIds((current) => allFilteredSelected ? current.filter((id) => !eligibleFilteredIds.includes(id)) : [...new Set([...current, ...eligibleFilteredIds])])
  }

  if (loading) return <section aria-label="Memuat Pengumuman" className="announcements-admin announcement-loading"><span /><div /><div /></section>
  if (error && items.length === 0) return <section className="announcements-admin"><div className="announcement-state-panel"><AlertCircle size={34} /><h2>Pengumuman belum dapat dimuat</h2><p>{error}</p><button onClick={() => void reload()} type="button"><RefreshCw size={17} /> Coba lagi</button></div></section>

  return (
    <section className="announcements-admin">
      <header className="announcement-admin-heading"><div><span>Informasi resmi warga</span><h2>Pengumuman</h2><p>Buat Info Warga, jadwalkan masa tayang, pin informasi penting, dan biarkan sistem mengarsipkannya otomatis.</p></div>{canManage ? <button onClick={() => setEditing('new')} type="button"><Plus size={17} /> Buat pengumuman</button> : null}</header>
      {notice ? <div className="announcement-admin-alert is-success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={clearNotice} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="announcement-admin-alert" role="alert"><AlertCircle size={18} /><span>{error}</span><button onClick={() => void reload()} type="button"><RefreshCw size={16} /></button></div> : null}
      <div className="announcement-metrics"><article><Eye /><span>Tayang<strong>{counts.active}</strong></span></article><article><CalendarClock /><span>Terjadwal<strong>{counts.scheduled}</strong></span></article><article><FileText /><span>Draf<strong>{counts.draft}</strong></span></article><article><Clock3 /><span>Arsip<strong>{counts.archived}</strong></span></article></div>
      <div className="announcement-toolbar"><label className="announcement-search"><Search size={16} /><input aria-label="Cari pengumuman" onChange={(event) => setQuery(event.target.value)} placeholder="Cari judul, isi, atau tautan URL..." value={query} /></label><label><span>Status</span><CustomSelect aria-label="Filter status pengumuman" onChange={(event) => setFilter(event.target.value as typeof filter)} value={filter}><option value="all">Semua status</option><option value="active">Tayang</option><option value="scheduled">Terjadwal</option><option value="draft">Draf</option><option value="archived">Arsip</option></CustomSelect></label></div>
      {canManage && eligibleFilteredIds.length > 0 ? <div className="announcement-selection-row"><label><input aria-label="Pilih semua pengumuman yang dapat diarsipkan pada hasil saat ini" checked={allFilteredSelected} onChange={toggleAllFiltered} ref={selectAllRef} type="checkbox" /><span>Pilih semua hasil</span></label>{selectedItems.length > 0 ? <div><strong>{selectedItems.length} dipilih</strong><button onClick={() => setSelectedIds([])} type="button">Batalkan</button><button className="is-primary" onClick={() => setBulkArchiveOpen(true)} type="button"><Archive size={15} /> Arsipkan terpilih</button></div> : null}</div> : null}
      {filtered.length === 0 ? <div className="announcement-state-panel"><Megaphone size={36} /><h2>Belum ada pengumuman</h2><p>Buat Info Warga pertama atau ubah filter pencarian.</p></div> : <div className="announcement-admin-grid">{filtered.map((item) => { const state = announcementState(item); const selectable = state !== 'archived'; return <article key={item.id} className={item.isPinned ? 'is-pinned' : ''}>{canManage ? <label className="announcement-card-select"><input aria-label={selectable ? `Pilih ${item.title}` : `${item.title} sudah diarsipkan`} checked={selectedIds.includes(item.id)} disabled={!selectable || saving} onChange={() => setSelectedIds((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])} type="checkbox" /><span className="sr-only">Pilih pengumuman</span></label> : null}<header><span className={`announcement-state announcement-state--${state}`}>{announcementStateLabel(state)}</span>{item.isPinned ? <span className="announcement-pin"><Pin size={13} /> Dipin</span> : null}</header><h3>{item.title}</h3><p>{item.content}</p><dl><div><dt>URL</dt><dd>/pengumuman/{item.slug}</dd></div><div><dt>Lampiran</dt><dd>{item.attachmentMediaId ? 'Ada' : 'Tidak ada'}</dd></div><div><dt>Masa tayang</dt><dd>{item.publishUntil ? `s.d. ${formatWibDate(item.publishUntil)}` : 'Tanpa batas waktu'}</dd></div></dl><footer><span>Diperbarui {formatWibDateTime(item.updatedAt)}</span>{canManage ? <div><button aria-label={`Edit ${item.title}`} onClick={() => setEditing(item)} type="button"><Edit3 size={16} /></button><button aria-label={`Hapus ${item.title}`} className="is-danger" onClick={() => setDeleting(item)} type="button"><Trash2 size={16} /></button></div> : null}</footer></article> })}</div>}
      {!canManage ? <div className="announcement-readonly"><ShieldCheck size={17} /> Akses hanya lihat. Perubahan memerlukan permission <code>announcements.manage</code>.</div> : null}
      {editing ? <AnnouncementDialog item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSubmit={(input) => save(editing === 'new' ? null : editing.id, input)} saving={saving} /> : null}
      {deleting ? <DeleteDialog item={deleting} onClose={() => setDeleting(null)} onConfirm={() => void (async () => { if (await softDelete(deleting.id)) { setSelectedIds((current) => current.filter((id) => id !== deleting.id)); setDeleting(null) } })()} saving={saving} /> : null}
      {bulkArchiveOpen && selectedItems.length > 0 ? <BulkArchiveDialog items={selectedItems} onClose={() => setBulkArchiveOpen(false)} onConfirm={() => void (async () => { if (await archiveBulk(selectedItems.map((item) => item.id))) { setSelectedIds([]); setBulkArchiveOpen(false) } })()} saving={saving} /> : null}
    </section>
  )
}
