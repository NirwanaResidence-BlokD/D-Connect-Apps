import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  MessageSquareQuote,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { formatWibDateTime } from '../../lib/utils'
import { aspirationAge, aspirationStatusLabel } from './aspirationUtils'
import { aspirationsAdminService } from './aspirationsService'
import type { Aspiration, AspirationsAdminService, AspirationStatus } from './types'
import { useAspirationsAdmin } from './useAspirationsAdmin'
import './aspirations-admin.css'

type Draft = { status: AspirationStatus; isPublic: boolean; officialResponse: string }
type ConfirmAction = 'save' | 'delete' | null

function AdminAspirationAttachment({ mediaId }: { mediaId: string }) {
  const [source, setSource] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const load = async () => {
      if (!supabase) return
      const { data, error } = await supabase
        .from('media')
        .select('storage_bucket,variant_paths')
        .eq('id', mediaId)
        .maybeSingle()
      if (error || !data) return
      const row = data as { storage_bucket?: string; variant_paths?: unknown }
      const paths = row.variant_paths as { large?: unknown } | undefined
      if (typeof row.storage_bucket !== 'string' || typeof paths?.large !== 'string') return
      const signed = await supabase.storage.from(row.storage_bucket).createSignedUrl(paths.large, 60 * 60)
      if (active && !signed.error && signed.data?.signedUrl) setSource(signed.data.signedUrl)
    }
    void load()
    return () => { active = false }
  }, [mediaId])

  return source ? <img alt="Lampiran aspirasi warga" className="aspirations-admin-attachment" src={source} /> : null
}

function draftFrom(item: Aspiration): Draft {
  return { status: item.status, isPublic: item.isPublic, officialResponse: item.officialResponse ?? '' }
}

function AspirationConfirmDialog({
  action,
  item,
  draft,
  saving,
  onClose,
  onConfirm,
}: {
  action: Exclude<ConfirmAction, null>
  item: Aspiration
  draft: Draft
  saving: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const deleting = action === 'delete'
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })

  return (
    <div className="aspiration-dialog-backdrop" data-modal-root role="presentation">
      <section aria-label={deleting ? 'Pindahkan aspirasi ke Trash?' : undefined} ref={dialogRef} aria-labelledby={deleting ? undefined : 'aspiration-confirm-title'} aria-modal="true" className="aspiration-confirm-dialog" role={deleting ? 'alertdialog' : 'dialog'} tabIndex={-1}>
        <span className={deleting ? 'is-danger' : ''}>{deleting ? <Trash2 size={22} /> : <ShieldCheck size={22} />}</span>
        <h3 id="aspiration-confirm-title">{deleting ? 'Pindahkan aspirasi ke data terhapus?' : 'Publikasikan perubahan aspirasi?'}</h3>
        <p>{deleting ? 'Aspirasi tidak lagi terlihat di dashboard aktif atau halaman publik, tetapi masih dapat dipulihkan.' : 'Perubahan status, visibilitas, dan tanggapan resmi akan segera memengaruhi halaman publik.'}</p>
        {!deleting ? <dl><div><dt>Status</dt><dd>{aspirationStatusLabel(draft.status)}</dd></div><div><dt>Visibilitas</dt><dd>{draft.isPublic ? 'Publik' : 'Disembunyikan'}</dd></div><div><dt>Tanggapan</dt><dd>{draft.officialResponse.trim() || 'Tanpa tanggapan resmi'}</dd></div></dl> : <blockquote>{item.content}</blockquote>}
        <div className="aspiration-confirm-actions"><button data-dialog-initial-focus disabled={saving} onClick={onClose} type="button">Batal</button><button aria-label={deleting ? 'Ya, pindahkan ke Trash' : undefined} className={deleting ? 'is-danger' : 'is-primary'} disabled={saving} onClick={onConfirm} type="button">{saving ? 'Memproses...' : deleting ? <>Ya, pindahkan<span className="sr-only"> ke Trash</span></> : 'Ya, publikasikan'}</button></div>
      </section>
    </div>
  )
}

export function AspirationsAdminPage({ service = aspirationsAdminService }: { service?: AspirationsAdminService }) {
  const { can } = useAuth()
  const { items, loading, saving, error, notice, reload, clearNotice, moderate, softDelete } = useAspirationsAdmin(service)
  const [selectedId, setSelectedId] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<AspirationStatus | 'all'>('all')
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'hidden'>('all')
  const [draftState, setDraftState] = useState<{ aspirationId: string; value: Draft } | null>(null)
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null)
  const canManage = can('aspiration.manage')
  const canHide = can('aspiration.hide') || canManage
  const canDelete = can('aspiration.delete')

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('id-ID')
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false
      if (visibilityFilter === 'public' && !item.isPublic) return false
      if (visibilityFilter === 'hidden' && item.isPublic) return false
      return !term || [item.content, item.officialResponse, item.reporterHouseNumber, item.reporterName].some((value) => value?.toLocaleLowerCase('id-ID').includes(term))
    })
  }, [items, query, statusFilter, visibilityFilter])

  const selected = items.find((item) => item.id === selectedId) ?? filtered[0] ?? items[0] ?? null
  const draft = selected && draftState?.aspirationId === selected.id ? draftState.value : selected ? draftFrom(selected) : { status: 'new' as const, isPublic: true, officialResponse: '' }
  const setDraft = (update: (current: Draft) => Draft) => {
    if (!selected) return
    setDraftState({ aspirationId: selected.id, value: update(draft) })
  }

  const hasChanges = Boolean(selected && (
    draft.status !== selected.status
    || draft.isPublic !== selected.isPublic
    || draft.officialResponse.trim() !== (selected.officialResponse ?? '')
  ))

  const counts = useMemo(() => ({
    new: items.filter((item) => item.status === 'new').length,
    completed: items.filter((item) => item.status === 'completed').length,
    hidden: items.filter((item) => !item.isPublic).length,
  }), [items])

  if (loading) return <section aria-label="Memuat Aspirasi" className="aspirations-admin aspirations-admin--loading"><span /><div /><div /></section>

  if (error && items.length === 0) {
    return <section className="aspirations-admin"><div className="aspirations-admin-state"><AlertCircle size={34} /><h2>Aspirasi belum dapat dimuat</h2><p>{error}</p><button onClick={() => void reload()} type="button"><RefreshCw size={17} /> Coba lagi</button></div></section>
  }

  return (
    <section className="aspirations-admin">
      <header className="aspirations-admin-heading"><div><span>Moderasi komunitas</span><h2>Aspirasi Warga</h2><p>Tinjau aspirasi berdasarkan nomor rumah dan nama kepala keluarga, berikan tanggapan resmi, lalu kelola publikasinya.</p></div><div className="aspirations-admin-heading__privacy"><ShieldCheck size={18} /><span>Identitas hanya terlihat pengurus</span></div></header>

      {notice ? <div className="aspirations-admin-alert is-success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={clearNotice} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="aspirations-admin-alert is-error" role="alert"><AlertCircle size={18} /><span>{error}</span><button aria-label="Muat ulang aspirasi" onClick={() => void reload()} type="button"><RefreshCw size={16} /></button></div> : null}

      <div className="aspirations-admin-metrics"><article><span>Baru</span><strong>{counts.new}</strong><small>Perlu ditinjau</small></article><article><span>Selesai</span><strong>{counts.completed}</strong><small>Sudah ditangani</small></article><article><span>Disembunyikan</span><strong>{counts.hidden}</strong><small>Tidak tampil publik</small></article><article><span>Total aktif</span><strong>{items.length}</strong><small>Di luar data terhapus</small></article></div>

      <div className="aspirations-admin-toolbar">
        <label className="aspirations-admin-search"><Search size={16} /><input aria-label="Cari aspirasi" onChange={(event) => setQuery(event.target.value)} placeholder="Cari isi atau tanggapan..." value={query} /></label>
        <label><span>Status</span><CustomSelect onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} value={statusFilter}><option value="all">Semua status</option><option value="new">Baru</option><option value="completed">Selesai</option><option value="closed">Ditutup</option></CustomSelect></label>
        <label><span>Visibilitas</span><CustomSelect onChange={(event) => setVisibilityFilter(event.target.value as typeof visibilityFilter)} value={visibilityFilter}><option value="all">Semua</option><option value="public">Publik</option><option value="hidden">Disembunyikan</option></CustomSelect></label>
      </div>

      {items.length === 0 ? <div className="aspirations-admin-state"><MessageSquareQuote size={36} /><h2>Belum ada aspirasi</h2><p>Aspirasi dari halaman publik akan tampil di sini secara otomatis.</p></div> : (
        <div className="aspirations-admin-workspace">
          <div className="aspirations-admin-list" aria-label="Daftar aspirasi">
            {filtered.length === 0 ? <div className="aspirations-admin-list-empty">Tidak ada aspirasi yang cocok dengan filter.</div> : filtered.map((item) => <button className={selected?.id === item.id ? 'is-active' : ''} key={item.id} onClick={() => { setSelectedId(item.id); setDraftState(null) }} type="button"><div><span className={`status-pill status-pill--${item.status}`}>{aspirationStatusLabel(item.status)}</span>{item.isPublic ? <Eye size={14} /> : <EyeOff size={14} />}</div><p>{item.content}</p><small className="aspirations-admin-list__reporter">{item.reporterHouseNumber ?? 'Rumah lama'} · {item.reporterName ?? 'Identitas tidak tersedia'}</small><footer><span><ArrowUp size={13} /> {item.upvotes}</span><span><ArrowDown size={13} /> {item.downvotes}</span><time>{aspirationAge(item.createdAt)}</time></footer></button>)}
          </div>

          {selected ? <article className="aspirations-admin-detail">
            <header><div><span>Aspirasi dari {selected.reporterHouseNumber ?? 'rumah lama'}</span><strong className="aspirations-admin-reporter-name">{selected.reporterName ?? 'Identitas tidak tersedia'}</strong><time>{formatWibDateTime(selected.createdAt, { dateStyle: 'full', timeStyle: 'short' })}</time></div>{canDelete ? <button aria-label="Hapus aspirasi" className="aspirations-admin-delete" onClick={() => setConfirmAction('delete')} type="button"><Trash2 size={17} /></button> : null}</header>
            <blockquote>{selected.content}</blockquote>
            {selected.attachmentMediaId ? <AdminAspirationAttachment mediaId={selected.attachmentMediaId} /> : null}
            <div className="aspirations-admin-score"><span><ArrowUp size={16} /> {selected.upvotes} dukungan</span><strong>Skor {selected.voteScore}</strong><span><ArrowDown size={16} /> {selected.downvotes} penolakan</span></div>

            <div className="aspirations-admin-form-grid">
              <label><span>Status</span><CustomSelect disabled={!canManage || saving} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as AspirationStatus }))} value={draft.status}><option value="new">Baru</option><option value="completed">Selesai</option><option value="closed">Ditutup</option></CustomSelect></label>
              <label className="aspirations-admin-switch"><input checked={draft.isPublic} disabled={!canHide || saving} onChange={(event) => setDraft((current) => ({ ...current, isPublic: event.target.checked }))} type="checkbox" /><span><strong>{draft.isPublic ? 'Tampil publik' : 'Disembunyikan'}</strong><small>Perubahan langsung memengaruhi halaman warga.</small></span></label>
            </div>
            <label className="aspirations-admin-response"><span><MessageSquareQuote size={16} /> Tanggapan resmi pengurus</span><textarea disabled={!canManage || saving} maxLength={5000} onChange={(event) => setDraft((current) => ({ ...current, officialResponse: event.target.value }))} placeholder="Tuliskan tindak lanjut atau keputusan pengurus..." value={draft.officialResponse} /><small>{draft.officialResponse.length}/5000 karakter</small></label>
            <footer className="aspirations-admin-detail-actions"><span>{hasChanges ? 'Ada perubahan yang belum dipublikasikan.' : 'Semua perubahan sudah tersimpan.'}</span>{canManage || canHide ? <button disabled={!hasChanges || saving} onClick={() => setConfirmAction('save')} type="button"><Save size={17} /> Tinjau & publikasikan</button> : null}</footer>
          </article> : null}
        </div>
      )}

      {!canManage && !canHide && !canDelete ? <div className="aspirations-admin-readonly"><ShieldCheck size={17} /> Akses hanya lihat. Perubahan memerlukan permission moderasi Aspirasi.</div> : null}

      {confirmAction && selected ? <AspirationConfirmDialog action={confirmAction} draft={draft} item={selected} onClose={() => setConfirmAction(null)} onConfirm={() => void (async () => { const success = confirmAction === 'delete' ? await softDelete(selected.id) : await moderate(selected.id, { status: draft.status, isPublic: draft.isPublic, officialResponse: draft.officialResponse.trim() || null }); if (success) { setConfirmAction(null); setDraftState(null) } })()} saving={saving} /> : null}
    </section>
  )
}
