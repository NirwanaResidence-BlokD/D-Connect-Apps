import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  GripVertical,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import { useAuth } from '../auth/AuthProvider'
import { MediaUploadConfirmDialog } from '../media/components/MediaUploadConfirmDialog'
import type { MediaAsset, MediaUploadProgress } from '../media/types'
import { historyService } from './historyService'
import type { HistoryItemInput, HistoryService, HistoryTimelineItem } from './types'
import './history-admin.css'

const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
type ConfirmState = { mode: 'save'; input: HistoryItemInput; commit: () => void } | { mode: 'delete'; item: HistoryTimelineItem } | { mode: 'reorder' }

function HistoryConfirm({ state, title, saving, onCancel, onConfirm }: {
  state: ConfirmState
  title: string
  saving: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const deleting = state.mode === 'delete'
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose: onCancel, closeDisabled: saving })
  return (
    <div className="history-dialog-backdrop history-dialog-backdrop--confirm" data-modal-root role="presentation">
      <section aria-label={deleting ? 'Pindahkan momen ke Trash?' : undefined} aria-labelledby={deleting ? undefined : 'history-confirm-title'} aria-modal="true" className="history-confirm" ref={dialogRef} role={deleting ? 'alertdialog' : 'dialog'} tabIndex={-1}>
        <span className={deleting ? 'is-danger' : ''}>{deleting ? <Trash2 size={24} /> : <ShieldCheck size={24} />}</span>
        <h3 id="history-confirm-title">{deleting ? 'Pindahkan momen ke data terhapus?' : state.mode === 'reorder' ? 'Simpan urutan linimasa?' : 'Simpan momen sejarah?'}</h3>
        <p>{deleting ? 'Momen tidak lagi tampil pada halaman Tentang, tetapi masih dapat dipulihkan.' : 'Perubahan pada item publik akan memperbarui cerita halaman Tentang.'}</p>
        <strong>{title}</strong>
        <footer><button disabled={saving} onClick={onCancel} type="button">Batal</button><button aria-label={deleting ? 'Ya, pindahkan' : undefined} className={deleting ? 'is-danger' : 'is-primary'} disabled={saving} onClick={onConfirm} type="button">{saving ? 'Memproses...' : deleting ? <>Ya, pindahkan<span className="sr-only"> ke Trash</span></> : 'Ya, simpan'}</button></footer>
      </section>
    </div>
  )
}

function HistoryDialog({ item, nextOrder, service, saving, onClose, onSubmit }: {
  item: HistoryTimelineItem | null
  nextOrder: number
  service: HistoryService
  saving: boolean
  onClose: () => void
  onSubmit: (input: HistoryItemInput, commit: () => void) => void
}) {
  const [month, setMonth] = useState(item?.month ?? new Date().getMonth() + 1)
  const [year, setYear] = useState(item?.year ?? new Date().getFullYear())
  const [title, setTitle] = useState(item?.title ?? '')
  const [description, setDescription] = useState(item?.description ?? '')
  const [isPublic, setIsPublic] = useState(item?.isPublic ?? true)
  const [media, setMedia] = useState<MediaAsset | null>(item?.media ?? null)
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState<MediaUploadProgress | null>(null)
  const [closing, setClosing] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const mountedRef = useRef(true)
  const unmountCleanupRef = useRef(true)
  const uploadedMediaIds = useRef(new Set<string>())
  const inputRef = useRef<HistoryItemInput>({ month, year, title, description, mediaId: media?.id ?? null, sortOrder: item?.sortOrder ?? nextOrder, isPublic })

  const discardSessionUploads = async (mediaIds: string[]) => {
    if (mediaIds.length === 0) return
    const results = await Promise.allSettled(mediaIds.map((mediaId) => service.discardUploadedAsset(mediaId)))
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') uploadedMediaIds.current.delete(mediaIds[index])
    })
    const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
    if (failed) throw failed.reason
  }

  const closeEditor = async () => {
    if (saving || uploading || closing) return
    const orphanIds = [...uploadedMediaIds.current]
    if (orphanIds.length === 0) {
      onClose()
      return
    }

    setClosing(true)
    setUploadError(null)
    try {
      await discardSessionUploads(orphanIds)
      if (mountedRef.current) onClose()
    } catch (error) {
      if (mountedRef.current) {
        setUploadError(error instanceof Error ? error.message : 'Media baru gagal dibersihkan. Coba batalkan kembali.')
      }
    } finally {
      if (mountedRef.current) setClosing(false)
    }
  }

  const reviewAndSubmit = async () => {
    if (saving || uploading || closing) return
    const orphanIds = [...uploadedMediaIds.current].filter((mediaId) => mediaId !== inputRef.current.mediaId)
    if (orphanIds.length === 0) {
      onSubmit(inputRef.current, () => {
        unmountCleanupRef.current = false
        uploadedMediaIds.current.clear()
      })
      return
    }
    setClosing(true)
    setUploadError(null)
    try {
      let remainingIds = orphanIds
      while (remainingIds.length > 0) {
        await discardSessionUploads(remainingIds)
        remainingIds = [...uploadedMediaIds.current].filter((mediaId) => mediaId !== inputRef.current.mediaId)
      }
      if (mountedRef.current) onSubmit(inputRef.current, () => {
        unmountCleanupRef.current = false
        uploadedMediaIds.current.clear()
      })
    } catch (error) {
      if (mountedRef.current) {
        setUploadError(error instanceof Error ? error.message : 'Visual yang diganti gagal dibersihkan. Coba tinjau kembali.')
      }
    } finally {
      if (mountedRef.current) setClosing(false)
    }
  }
  const dialogRef = useModalAccessibility<HTMLElement>({
    onClose: () => void closeEditor(),
    closeDisabled: saving || uploading || closing,
  })
  const valid = title.trim().length >= 3 && description.trim().length >= 10 && year >= 1900 && year <= 2200

  useEffect(() => {
    const sessionUploadIds = uploadedMediaIds.current
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (unmountCleanupRef.current && sessionUploadIds.size > 0) {
        void Promise.allSettled([...sessionUploadIds].map((mediaId) => service.discardUploadedAsset(mediaId)))
      }
    }
  }, [service])

  useEffect(() => {
    inputRef.current = { month, year, title, description, mediaId: media?.id ?? null, sortOrder: item?.sortOrder ?? nextOrder, isPublic }
  }, [description, isPublic, item?.sortOrder, media?.id, month, nextOrder, title, year])

  const requestUpload = (file?: File) => {
    if (!file) return
    setUploadError(null)
    setPendingUploadFile(file)
  }

  const upload = async (file: File) => {
    if (uploading) return
    setUploading(true)
    setUploadError(null)
    setUploadProgress(null)
    try {
      const uploaded = await service.uploadVisual(file, (progress) => {
        if (mountedRef.current) setUploadProgress(progress)
      })
      if (!mountedRef.current) {
        await service.discardUploadedAsset(uploaded.id).catch(() => undefined)
        return
      }
      uploadedMediaIds.current.add(uploaded.id)
      setMedia(uploaded)
    } catch (error) {
      if (mountedRef.current) setUploadError(error instanceof Error ? error.message : 'Visual gagal diunggah.')
    } finally {
      if (mountedRef.current) {
        setUploading(false)
        setPendingUploadFile(null)
        if (fileInput.current) fileInput.current.value = ''
      }
    }
  }

  return (
    <div className="history-dialog-backdrop" data-modal-root role="presentation">
      <section aria-busy={closing} aria-labelledby="history-editor-title" aria-modal="true" className="history-editor" inert={closing ? true : undefined} ref={dialogRef} role="dialog" tabIndex={-1}>
            <header><div><span>Linimasa sejarah</span><h3 id="history-editor-title">{item ? 'Edit momen sejarah' : 'Tambah momen sejarah'}</h3></div><button aria-label="Tutup" disabled={saving || uploading || closing} onClick={() => void closeEditor()} type="button"><X size={20} /></button></header>
        <div className="history-editor__grid">
          <div className="history-editor__fields">
            <div className="history-editor__date">
              <label><span>Bulan</span><CustomSelect onChange={(event) => setMonth(Number(event.target.value))} value={month}>{monthNames.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</CustomSelect></label>
              <label><span>Tahun</span><input max="2200" min="1900" onChange={(event) => setYear(Number(event.target.value))} type="number" value={year} /></label>
            </div>
            <label><span>Judul</span><input maxLength={140} onChange={(event) => setTitle(event.target.value)} value={title} /></label>
            <label><span>Deskripsi</span><textarea maxLength={3000} onChange={(event) => setDescription(event.target.value)} value={description} /><small>{description.length}/3000 karakter</small></label>
            <label className="history-editor__public"><input checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} type="checkbox" /><span><strong>{isPublic ? 'Tampilkan di halaman Tentang' : 'Simpan sebagai draft internal'}</strong><small>Item publik tersusun mengikuti urutan timeline.</small></span></label>
          </div>
          <aside className="history-editor__media">
            {media ? <div><img alt={media.altText ?? ''} src={media.urls.medium} /><button onClick={() => setMedia(null)} type="button"><Trash2 size={15} /> Lepaskan visual</button></div> : <button disabled={uploading} onClick={() => fileInput.current?.click()} type="button"><UploadCloud size={32} /><strong>{uploading ? 'Mengoptimalkan visual...' : 'Unggah visual opsional'}</strong><span>JPG, PNG, WebP (10 MB), atau SVG (2 MB). SVG diamankan lalu dibuat menjadi beberapa ukuran WebP.</span></button>}
            <input accept="image/jpeg,image/png,image/webp,image/svg+xml" hidden onChange={(event) => requestUpload(event.target.files?.[0])} ref={fileInput} type="file" />
            {media ? <button className="history-editor__replace" disabled={uploading} onClick={() => fileInput.current?.click()} type="button"><ImagePlus size={16} /> Ganti visual</button> : null}
            {uploadProgress ? <div className="history-editor__progress"><span>{uploadProgress.message}</span><progress max="100" value={uploadProgress.progress} /><b>{uploadProgress.progress}%</b></div> : null}
            {uploadError ? <div className="history-editor__error"><AlertCircle size={15} />{uploadError}</div> : null}
          </aside>
        </div>
            <footer><span>Visual dimuat sesuai kebutuhan dan memakai ukuran WebP yang sesuai layar.</span><div><button disabled={saving || uploading || closing} onClick={() => void closeEditor()} type="button">{closing ? 'Membersihkan...' : 'Batal'}</button><button className="is-primary" disabled={!valid || saving || uploading || closing} onClick={() => void reviewAndSubmit()} type="button"><Save size={16} /> Tinjau & simpan</button></div></footer>
      </section>
      {pendingUploadFile ? <MediaUploadConfirmDialog access="Terkontrol sampai momen dipublikasikan" busy={uploading} destination="Sejarah Blok D" extraDetails={[{ label: 'Momen', value: title.trim() || 'Momen baru' }]} files={[pendingUploadFile]} onCancel={() => { setPendingUploadFile(null); if (fileInput.current) fileInput.current.value = '' }} onConfirm={() => void upload(pendingUploadFile)} /> : null}
    </div>
  )
}

export function HistoryAdminPage({ service = historyService }: { service?: HistoryService }) {
  const { can } = useAuth()
  const canManage = can('history.manage')
  const [items, setItems] = useState<HistoryTimelineItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [editing, setEditing] = useState<HistoryTimelineItem | null | undefined>(undefined)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [orderDirty, setOrderDirty] = useState(false)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const nextSortOrder = items.reduce((highest, timelineItem) => Math.max(highest, timelineItem.sortOrder), -1) + 1

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await service.load())
      setOrderDirty(false)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Sejarah gagal dimuat.')
    } finally {
      setLoading(false)
    }
  }, [service])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return
    setItems((current) => {
      const next = [...current]
      const [selected] = next.splice(from, 1)
      next.splice(to, 0, selected)
      return next
    })
    setOrderDirty(true)
  }

  const applyConfirm = async () => {
    if (!confirm) return
    setSaving(true)
    setError(null)
    try {
      if (confirm.mode === 'save') {
        await service.save(editing?.id ?? null, confirm.input)
        confirm.commit()
        setEditing(undefined)
        setNotice('Momen sejarah berhasil disimpan.')
      }
      if (confirm.mode === 'delete') {
        await service.softDelete(confirm.item.id)
        setNotice('Momen sejarah dipindahkan ke data terhapus.')
      }
      if (confirm.mode === 'reorder') {
        await service.reorder(items.map((timelineItem) => timelineItem.id))
        setNotice('Urutan timeline berhasil disimpan.')
      }
      setConfirm(null)
      await load()
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Perubahan Sejarah gagal disimpan.')
      setConfirm(null)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="history-admin">
      <header className="history-admin-heading"><div><span>Visual storytelling CMS</span><h2>Sejarah Blok D</h2><p>Bangun perjalanan komunitas melalui timeline berurutan dengan visual ringan dan narasi yang mudah dibaca.</p></div>{canManage ? <button onClick={() => setEditing(null)} type="button"><Plus size={18} /> Tambah momen</button> : null}</header>
      {notice ? <div className="history-admin-alert is-success"><CheckCircle2 size={18} /><span>{notice}</span><button onClick={() => setNotice(null)} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="history-admin-alert is-error"><AlertCircle size={18} /><span>{error}</span><button onClick={() => setError(null)} type="button"><X size={16} /></button></div> : null}
      {canManage && orderDirty ? <div className="history-order-bar"><span><GripVertical size={17} /> Urutan timeline berubah dan belum disimpan.</span><div><button onClick={() => void load()} type="button">Batalkan</button><button onClick={() => setConfirm({ mode: 'reorder' })} type="button"><Save size={16} /> Simpan urutan</button></div></div> : null}

      {loading ? (
        <div className="history-admin-state" role="status"><span /><p>Memuat timeline...</p></div>
      ) : items.length === 0 ? (
        <div className="history-admin-state"><ShieldCheck size={38} /><h3>Timeline masih kosong</h3><p>Tambahkan momen pertama perjalanan Blok D.</p></div>
      ) : (
        <div className="history-admin-timeline">
          {items.map((timelineItem, index) => (
            <article draggable={canManage} key={timelineItem.id} onDragEnd={() => setDragIndex(null)} onDragOver={(event) => event.preventDefault()} onDragStart={() => setDragIndex(index)} onDrop={() => { if (dragIndex !== null) move(dragIndex, index); setDragIndex(null) }}>
              <div className="history-admin-timeline__order"><GripVertical size={16} /><strong>{String(index + 1).padStart(2, '0')}</strong><span>{monthNames[timelineItem.month - 1]} {timelineItem.year}</span></div>
              {timelineItem.media ? <img alt={timelineItem.media.altText ?? ''} loading="lazy" src={timelineItem.media.urls.thumbnail} /> : <div className="history-admin-timeline__placeholder"><span>{timelineItem.year}</span></div>}
              <div className="history-admin-timeline__body"><span className={timelineItem.isPublic ? 'is-public' : ''}>{timelineItem.isPublic ? <Eye size={13} /> : <EyeOff size={13} />}{timelineItem.isPublic ? 'Publik' : 'Draf'}</span><h3>{timelineItem.title}</h3><p>{timelineItem.description}</p></div>
              {canManage ? <div className="history-admin-timeline__actions"><button disabled={index === 0} onClick={() => move(index, index - 1)} type="button"><ArrowUp size={15} /></button><button disabled={index === items.length - 1} onClick={() => move(index, index + 1)} type="button"><ArrowDown size={15} /></button><button onClick={() => setEditing(timelineItem)} type="button"><Pencil size={15} /> Edit</button><button onClick={() => setConfirm({ mode: 'delete', item: timelineItem })} type="button"><Trash2 size={15} /></button></div> : null}
            </article>
          ))}
        </div>
      )}

      {!loading ? <button className="history-admin-refresh" onClick={() => void load()} type="button"><RefreshCw size={16} /> Muat ulang timeline</button> : null}
      {editing !== undefined ? <HistoryDialog item={editing} nextOrder={nextSortOrder} onClose={() => setEditing(undefined)} onSubmit={(input, commit) => setConfirm({ mode: 'save', input, commit })} saving={saving} service={service} /> : null}
      {confirm ? <HistoryConfirm onCancel={() => setConfirm(null)} onConfirm={() => void applyConfirm()} saving={saving} state={confirm} title={confirm.mode === 'save' ? confirm.input.title : confirm.mode === 'delete' ? confirm.item.title : `${items.length} momen`} /> : null}
    </section>
  )
}
