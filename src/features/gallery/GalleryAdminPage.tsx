import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  Eye,
  GripVertical,
  ImagePlus,
  Images,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Star,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import { formatWibDate } from '../../lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { MediaUploadConfirmDialog } from '../media/components/MediaUploadConfirmDialog'
import { MediaUploadBatchError, type MediaAsset, type MediaUploadProgress } from '../media/types'
import { galleryService } from './galleryService'
import type { GalleryAgendaOption, GalleryAlbum, GalleryAlbumInput, GalleryService, GalleryVisibility } from './types'
import './gallery-admin.css'

type DraftItem = { media: MediaAsset; caption: string }
type Draft = Omit<GalleryAlbumInput, 'items'> & { items: DraftItem[] }
type AlbumSubmission = { draft: Draft; commit: () => void }

function slugify(value: string) {
  return value.toLocaleLowerCase('id-ID').normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function draftFrom(album: GalleryAlbum | null): Draft {
  if (!album) return { agendaId: null, title: '', slug: '', description: '', coverMediaId: null, visibility: 'draft', maxPhotos: null, items: [] }
  return {
    agendaId: album.agendaId,
    title: album.title,
    slug: album.slug,
    description: album.description,
    coverMediaId: album.coverMediaId,
    visibility: album.visibility,
    maxPhotos: album.maxPhotos,
    items: album.items.map((item) => ({ media: item.media, caption: item.caption })),
  }
}

function GalleryConfirm({ mode, title, saving, onCancel, onConfirm }: { mode: 'save' | 'delete'; title: string; saving: boolean; onCancel: () => void; onConfirm: () => void }) {
  const deleting = mode === 'delete'
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose: onCancel, closeDisabled: saving })
  return <div className="gallery-dialog-backdrop gallery-dialog-backdrop--confirm" data-modal-root role="presentation"><section aria-label={deleting ? 'Pindahkan album ke Trash?' : undefined} aria-labelledby={deleting ? undefined : 'gallery-confirm-title'} aria-modal="true" className="gallery-confirm" ref={dialogRef} role={deleting ? 'alertdialog' : 'dialog'} tabIndex={-1}><span className={deleting ? 'is-danger' : ''}>{deleting ? <Trash2 size={24} /> : <ShieldCheck size={24} />}</span><h3 id="gallery-confirm-title">{deleting ? 'Pindahkan album ke data terhapus?' : 'Simpan perubahan album?'}</h3><p>{deleting ? 'Album dan relasi fotonya tidak lagi tampil, tetapi tetap dapat dipulihkan.' : 'Jika status Publik dipilih, perubahan foto, cover, dan urutan akan segera terlihat warga.'}</p><strong>{title}</strong><footer><button disabled={saving} onClick={onCancel} type="button">Batal</button><button aria-label={deleting ? 'Ya, pindahkan' : undefined} className={deleting ? 'is-danger' : 'is-primary'} disabled={saving} onClick={onConfirm} type="button">{saving ? 'Memproses...' : deleting ? 'Ya, pindahkan' : 'Ya, simpan'}</button></footer></section></div>
}

function GalleryBulkConfirm({ albums, visibility, saving, onCancel, onConfirm }: { albums: GalleryAlbum[]; visibility: GalleryVisibility; saving: boolean; onCancel: () => void; onConfirm: () => void }) {
  const publishing = visibility === 'public'
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose: onCancel, closeDisabled: saving })
  return <div className="gallery-dialog-backdrop gallery-dialog-backdrop--confirm" data-modal-root role="presentation"><section aria-labelledby="gallery-bulk-confirm-title" aria-modal="true" className="gallery-confirm" ref={dialogRef} role="alertdialog" tabIndex={-1}><span>{publishing ? <Eye size={24} /> : <ShieldCheck size={24} />}</span><h3 id="gallery-bulk-confirm-title">{publishing ? `Publikasikan ${albums.length} album?` : `Jadikan ${albums.length} album draft?`}</h3><p>{publishing ? 'Seluruh album terpilih akan langsung terlihat pada halaman publik.' : 'Seluruh album terpilih akan disembunyikan dari halaman publik, tetapi tetap tersedia di dashboard.'}</p><strong>{albums.map((album) => album.title).join(', ')}</strong><footer><button disabled={saving} onClick={onCancel} type="button">Batal</button><button className="is-primary" disabled={saving} onClick={onConfirm} type="button">{saving ? 'Memproses...' : publishing ? 'Ya, publikasikan' : 'Ya, jadikan draft'}</button></footer></section></div>
}

function AlbumDialog({
  album,
  agendas,
  service,
  saving,
  onClose,
  onSubmit,
}: {
  album: GalleryAlbum | null
  agendas: GalleryAgendaOption[]
  service: GalleryService
  saving: boolean
  onClose: () => void
  onSubmit: (draft: Draft, commit: () => void) => void
}) {
  const [draft, setDraft] = useState(() => draftFrom(album))
  const [slugTouched, setSlugTouched] = useState(Boolean(album))
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [progressRows, setProgressRows] = useState<MediaUploadProgress[]>([])
  const [pendingUploadFiles, setPendingUploadFiles] = useState<File[]>([])
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [closing, setClosing] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const mountedRef = useRef(true)
  const unmountCleanupRef = useRef(true)
  const uploadedMediaIds = useRef(new Set<string>())
  const draftRef = useRef(draft)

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
    const referencedIds = new Set(draftRef.current.items.map((item) => item.media.id))
    const orphanIds = [...uploadedMediaIds.current].filter((mediaId) => !referencedIds.has(mediaId))
    if (orphanIds.length === 0) {
      onSubmit(draftRef.current, () => {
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
        const activeIds = new Set(draftRef.current.items.map((item) => item.media.id))
        remainingIds = [...uploadedMediaIds.current].filter((mediaId) => !activeIds.has(mediaId))
      }
      if (mountedRef.current) onSubmit(draftRef.current, () => {
        unmountCleanupRef.current = false
        uploadedMediaIds.current.clear()
      })
    } catch (error) {
      if (mountedRef.current) {
        setUploadError(error instanceof Error ? error.message : 'Media yang dilepas gagal dibersihkan. Coba tinjau kembali.')
      }
    } finally {
      if (mountedRef.current) setClosing(false)
    }
  }
  const dialogRef = useModalAccessibility<HTMLElement>({
    onClose: () => void closeEditor(),
    closeDisabled: saving || uploading || closing,
  })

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
    draftRef.current = draft
  }, [draft])

  const move = (from: number, to: number) => {
    if (to < 0 || to >= draft.items.length || from === to) return
    setDraft((current) => {
      const items = [...current.items]
      const [selected] = items.splice(from, 1)
      items.splice(to, 0, selected)
      return { ...current, items }
    })
  }

  const requestUpload = (files: File[]) => {
    if (files.length === 0) return
    if (draft.maxPhotos !== null && draft.items.length + files.length > draft.maxPhotos) {
      setUploadError(`Album dibatasi ${draft.maxPhotos} foto.`)
      if (fileInput.current) fileInput.current.value = ''
      return
    }
    setUploadError(null)
    setPendingUploadFiles(files)
  }

  const upload = async (files: File[]) => {
    if (uploading) return
    setUploading(true)
    setUploadError(null)
    setProgressRows([])
    const appendAssets = (assets: MediaAsset[]) => {
      if (assets.length === 0) return
      assets.forEach((asset) => uploadedMediaIds.current.add(asset.id))
      if (!mountedRef.current) return
      setDraft((current) => ({
        ...current,
        coverMediaId: current.coverMediaId ?? assets[0]?.id ?? null,
        items: [...current.items, ...assets.map((media) => ({ media, caption: '' }))],
      }))
    }
    try {
      const assets = await service.uploadPhotos(files, (next) => {
        if (!mountedRef.current) return
        setProgressRows((current) => {
          const index = current.findIndex((item) => item.fileId === next.fileId)
          return index < 0 ? [...current, next] : current.map((item, itemIndex) => itemIndex === index ? next : item)
        })
      })
      if (!mountedRef.current) {
        await Promise.allSettled(assets.map((asset) => service.discardUploadedAsset(asset.id)))
        return
      }
      appendAssets(assets)
    } catch (error) {
      if (error instanceof MediaUploadBatchError) {
        if (!mountedRef.current) {
          await Promise.allSettled(error.uploadedAssets.map((asset) => service.discardUploadedAsset(asset.id)))
          return
        }
        appendAssets(error.uploadedAssets)
        setUploadError(`${error.uploadedAssets.length} dari ${error.totalFiles} foto berhasil ditambahkan. Upload berhenti pada ${error.failedFilename}: ${error.message}`)
      } else if (mountedRef.current) {
        setUploadError(error instanceof Error ? error.message : 'Foto album gagal diunggah.')
      }
    } finally {
      if (mountedRef.current) {
        setUploading(false)
        setPendingUploadFiles([])
        if (fileInput.current) fileInput.current.value = ''
      }
    }
  }

  const valid = draft.title.trim().length >= 3
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug)
    && (draft.visibility === 'draft' || draft.items.length > 0)
    && (!draft.coverMediaId || draft.items.some((item) => item.media.id === draft.coverMediaId))

  return <div className="gallery-dialog-backdrop" data-modal-root role="presentation"><section aria-busy={closing} aria-labelledby="gallery-editor-title" aria-modal="true" className="gallery-editor" inert={closing ? true : undefined} ref={dialogRef} role="dialog" tabIndex={-1}><header><div><span>Ruang kerja album</span><h3 id="gallery-editor-title">{album ? 'Edit album' : 'Buat album baru'}</h3></div><button aria-label="Tutup" disabled={saving || uploading || closing} onClick={() => void closeEditor()} type="button"><X size={20} /></button></header>
    <div className="gallery-editor__fields"><label><span>Judul album</span><input maxLength={120} onChange={(event) => { const title = event.target.value; setDraft((current) => ({ ...current, title, slug: slugTouched ? current.slug : slugify(title) })) }} placeholder="Kerja Bakti Agustus 2026" value={draft.title} /></label><label><span>Tautan URL</span><div className="gallery-editor__slug"><Link2 size={15} /><input aria-label="Slug URL" onBlur={() => setSlugTouched(true)} onChange={(event) => { setSlugTouched(true); setDraft((current) => ({ ...current, slug: slugify(event.target.value) })) }} value={draft.slug} /></div></label><label className="is-wide"><span>Deskripsi</span><textarea maxLength={2000} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} value={draft.description} /></label><label><span>Agenda terkait</span><CustomSelect onChange={(event) => setDraft((current) => ({ ...current, agendaId: event.target.value || null }))} value={draft.agendaId ?? ''}><option value="">Tidak terkait agenda</option>{agendas.map((agenda) => <option key={agenda.id} value={agenda.id}>{agenda.title}</option>)}</CustomSelect></label><label><span>Batas foto (opsional)</span><input min="1" onChange={(event) => setDraft((current) => ({ ...current, maxPhotos: event.target.value ? Number(event.target.value) : null }))} type="number" value={draft.maxPhotos ?? ''} /></label><label className="gallery-editor__publish"><input checked={draft.visibility === 'public'} onChange={(event) => setDraft((current) => ({ ...current, visibility: event.target.checked ? 'public' : 'draft' }))} type="checkbox" /><span><strong>{draft.visibility === 'public' ? 'Album publik' : 'Simpan sebagai draf'}</strong><small>Album publik minimal memiliki satu foto.</small></span></label></div>
    <section className="gallery-editor__photos"><header><div><h4>Foto album</h4><span>{draft.items.length}{draft.maxPhotos ? ` / ${draft.maxPhotos}` : ''} foto</span></div><button disabled={uploading || saving} onClick={() => fileInput.current?.click()} type="button"><ImagePlus size={17} /> {uploading ? 'Memproses...' : 'Tambah banyak foto'}</button><input accept="image/jpeg,image/png,image/webp" hidden multiple onChange={(event) => requestUpload(Array.from(event.target.files ?? []))} ref={fileInput} type="file" /></header>{uploadError ? <div className="gallery-editor__error"><AlertCircle size={16} /> {uploadError}</div> : null}{progressRows.length > 0 ? <div className="gallery-editor__progress">{progressRows.map((row) => <div key={row.fileId}><span>{row.filename}</span><progress max="100" value={row.progress} /><b>{row.progress}%</b></div>)}</div> : null}
      {draft.items.length === 0 ? <button className="gallery-editor__dropzone" disabled={uploading} onClick={() => fileInput.current?.click()} type="button"><UploadCloud size={30} /><strong>Belum ada foto</strong><span>Tambahkan beberapa dokumentasi untuk mulai menyusun album.</span></button> : <div className="gallery-editor__photo-grid">{draft.items.map((item, index) => <article draggable key={item.media.id} onDragEnd={() => setDragIndex(null)} onDragOver={(event) => event.preventDefault()} onDragStart={() => setDragIndex(index)} onDrop={() => { if (dragIndex !== null) move(dragIndex, index); setDragIndex(null) }}><div><img alt={item.media.altText ?? ''} src={item.media.urls.thumbnail} /><button aria-label="Jadikan cover" className={draft.coverMediaId === item.media.id ? 'is-cover' : ''} onClick={() => setDraft((current) => ({ ...current, coverMediaId: item.media.id }))} type="button"><Star size={15} />{draft.coverMediaId === item.media.id ? 'Cover' : 'Set cover'}</button></div><label><span className="sr-only">Caption foto {index + 1}</span><input onChange={(event) => setDraft((current) => ({ ...current, items: current.items.map((currentItem, itemIndex) => itemIndex === index ? { ...currentItem, caption: event.target.value } : currentItem) }))} placeholder="Caption opsional" value={item.caption} /></label><footer><span><GripVertical size={15} /> {index + 1}</span><button aria-label="Geser ke atas" disabled={index === 0} onClick={() => move(index, index - 1)} type="button"><ArrowUp size={14} /></button><button aria-label="Geser ke bawah" disabled={index === draft.items.length - 1} onClick={() => move(index, index + 1)} type="button"><ArrowDown size={14} /></button><button aria-label="Lepaskan foto" onClick={() => setDraft((current) => { const items = current.items.filter((_, itemIndex) => itemIndex !== index); return { ...current, items, coverMediaId: current.coverMediaId === item.media.id ? items[0]?.media.id ?? null : current.coverMediaId } })} type="button"><Trash2 size={14} /></button></footer></article>)}</div>}
    </section>
    <footer className="gallery-editor__actions"><span>{draft.visibility === 'public' ? 'Publikasi memperbarui halaman warga secara realtime.' : 'Draf hanya terlihat di dashboard.'}</span><div><button disabled={saving || uploading || closing} onClick={() => void closeEditor()} type="button">{closing ? 'Membersihkan...' : 'Batal'}</button><button className="is-primary" disabled={!valid || saving || uploading || closing} onClick={() => void reviewAndSubmit()} type="button"><Save size={17} /> Tinjau & simpan</button></div></footer>
  </section>{pendingUploadFiles.length > 0 ? <MediaUploadConfirmDialog access="Terkontrol sampai album diterbitkan" busy={uploading} destination="Album Galeri" extraDetails={[{ label: 'Album', value: draft.title.trim() || 'Album baru' }]} files={pendingUploadFiles} onCancel={() => { setPendingUploadFiles([]); if (fileInput.current) fileInput.current.value = '' }} onConfirm={() => void upload(pendingUploadFiles)} /> : null}</div>
}

export function GalleryAdminPage({ service = galleryService }: { service?: GalleryService }) {
  const { can } = useAuth()
  const canManage = can('gallery.manage')
  const [albums, setAlbums] = useState<GalleryAlbum[]>([])
  const [agendas, setAgendas] = useState<GalleryAgendaOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [editing, setEditing] = useState<GalleryAlbum | null | undefined>(undefined)
  const [pendingSave, setPendingSave] = useState<AlbumSubmission | null>(null)
  const [deleting, setDeleting] = useState<GalleryAlbum | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkVisibility, setBulkVisibility] = useState<GalleryVisibility | null>(null)
  const selectAllRef = useRef<HTMLInputElement>(null)
  const selectedAlbums = albums.filter((album) => selectedIds.includes(album.id))
  const allAlbumsSelected = albums.length > 0 && albums.every((album) => selectedIds.includes(album.id))
  const someAlbumsSelected = albums.some((album) => selectedIds.includes(album.id))
  const selectionCanPublish = selectedAlbums.every((album) => album.items.length > 0)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try { const snapshot = await service.loadSnapshot(); setAlbums(snapshot.albums); setAgendas(snapshot.agendas); setSelectedIds((current) => current.filter((id) => snapshot.albums.some((album) => album.id === id))) }
    catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Galeri gagal dimuat.') }
    finally { setLoading(false) }
  }, [service])
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])
  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someAlbumsSelected && !allAlbumsSelected
  }, [allAlbumsSelected, someAlbumsSelected])

  async function applyBulkVisibility() {
    if (!bulkVisibility || selectedAlbums.length === 0) return
    setSaving(true); setError(null); setNotice(null)
    try {
      await service.setVisibilityBulk(selectedAlbums.map((album) => album.id), bulkVisibility)
      setNotice(`${selectedAlbums.length} album berhasil ${bulkVisibility === 'public' ? 'dipublikasikan' : 'dijadikan draft'}.`)
      setSelectedIds([]); setBulkVisibility(null); await load()
    } catch (bulkError) {
      setError(bulkError instanceof Error ? bulkError.message : 'Status album gagal diperbarui.')
    } finally {
      setSaving(false)
    }
  }

  return <section className="gallery-admin"><header className="gallery-admin-heading"><div><span>Dokumentasi komunitas</span><h2>Galeri Warga</h2><p>Susun album per kegiatan, pilih cover, atur urutan foto, lalu publikasikan ke halaman warga.</p></div>{canManage ? <button onClick={() => setEditing(null)} type="button"><Plus size={18} /> Buat album</button> : <div className="gallery-admin-heading__readonly"><Eye size={17} /> Akses lihat</div>}</header>
    {notice ? <div className="gallery-admin-alert is-success"><CheckCircle2 size={18} /><span>{notice}</span><button onClick={() => setNotice(null)} type="button"><X size={16} /></button></div> : null}{error ? <div className="gallery-admin-alert is-error"><AlertCircle size={18} /><span>{error}</span><button onClick={() => setError(null)} type="button"><X size={16} /></button></div> : null}
    <div className="gallery-admin-metrics"><article><span>Total album</span><strong>{albums.length}</strong><small>Di luar data terhapus</small></article><article><span>Publik</span><strong>{albums.filter((album) => album.visibility === 'public').length}</strong><small>Terlihat warga</small></article><article><span>Draf</span><strong>{albums.filter((album) => album.visibility === 'draft').length}</strong><small>Belum diterbitkan</small></article><article><span>Foto aktif</span><strong>{albums.reduce((total, album) => total + album.items.length, 0)}</strong><small>Dalam seluruh album</small></article></div>
    {canManage && albums.length > 0 ? <div className="gallery-bulk-bar"><label><input aria-label="Pilih semua album" checked={allAlbumsSelected} disabled={saving} onChange={() => setSelectedIds(allAlbumsSelected ? [] : albums.map((album) => album.id))} ref={selectAllRef} type="checkbox" /><span>Pilih semua album</span></label>{selectedAlbums.length > 0 ? <div><strong>{selectedAlbums.length} dipilih</strong><button onClick={() => setSelectedIds([])} type="button">Batalkan</button><button disabled={!selectionCanPublish} onClick={() => setBulkVisibility('public')} title={selectionCanPublish ? undefined : 'Album tanpa foto tidak dapat dipublikasikan'} type="button"><Eye size={15} /> Publikasikan</button><button className="is-secondary" onClick={() => setBulkVisibility('draft')} type="button"><ShieldCheck size={15} /> Jadikan draf</button></div> : null}</div> : null}
    {loading ? <div className="gallery-admin-state" role="status"><span /><p>Memuat album...</p></div> : albums.length === 0 ? <div className="gallery-admin-state"><Images size={40} /><h3>Belum ada album</h3><p>Dokumentasi pertama dapat dibuat dari tombol Buat album.</p></div> : <div className="gallery-admin-list">{albums.map((album) => { const cover = album.items.find((item) => item.mediaId === album.coverMediaId)?.media ?? album.items[0]?.media; return <article key={album.id}>{canManage ? <label className="gallery-album-select"><input aria-label={`Pilih album ${album.title}`} checked={selectedIds.includes(album.id)} disabled={saving} onChange={() => setSelectedIds((current) => current.includes(album.id) ? current.filter((id) => id !== album.id) : [...current, album.id])} type="checkbox" /><span className="sr-only">Pilih album</span></label> : null}<div className="gallery-admin-list__cover">{cover ? <img alt={cover.altText ?? ''} loading="lazy" src={cover.urls.medium} /> : <span><Images size={30} /></span>}<b className={album.visibility === 'public' ? 'is-public' : ''}>{album.visibility === 'public' ? <Eye size={13} /> : null}{album.visibility === 'public' ? 'Publik' : 'Draf'}</b></div><div className="gallery-admin-list__body"><small>{album.publishedAt ? formatWibDate(album.publishedAt) : 'Belum diterbitkan'}</small><h3>{album.title}</h3><p>{album.description || 'Tanpa deskripsi album.'}</p><footer><span><Images size={14} /> {album.items.length} foto</span>{album.agendaId ? <span><CalendarDays size={14} /> Terhubung agenda</span> : null}</footer></div>{canManage ? <div className="gallery-admin-list__actions"><button onClick={() => setEditing(album)} type="button"><Pencil size={16} /> Edit album</button><button aria-label="Trash" onClick={() => setDeleting(album)} type="button"><Trash2 size={16} /> Pindahkan</button></div> : null}</article> })}</div>}
    {!loading ? <button className="gallery-admin-refresh" onClick={() => void load()} type="button"><RefreshCw size={16} /> Muat ulang data Galeri</button> : null}
    {editing !== undefined ? <AlbumDialog agendas={agendas} album={editing} onClose={() => setEditing(undefined)} onSubmit={(draft, commit) => setPendingSave({ draft, commit })} saving={saving} service={service} /> : null}
    {pendingSave ? <GalleryConfirm mode="save" onCancel={() => setPendingSave(null)} onConfirm={() => void (async () => { setSaving(true); setError(null); try { await service.saveAlbum(editing?.id ?? null, { ...pendingSave.draft, items: pendingSave.draft.items.map((item) => ({ mediaId: item.media.id, caption: item.caption })) }); pendingSave.commit(); setPendingSave(null); setEditing(undefined); setNotice('Album Galeri berhasil disimpan.'); await load() } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Album gagal disimpan.'); setPendingSave(null) } finally { setSaving(false) } })()} saving={saving} title={pendingSave.draft.title} /> : null}
    {deleting ? <GalleryConfirm mode="delete" onCancel={() => setDeleting(null)} onConfirm={() => void (async () => { setSaving(true); setError(null); try { await service.softDeleteAlbum(deleting.id); setAlbums((current) => current.filter((album) => album.id !== deleting.id)); setDeleting(null); setNotice('Album dipindahkan ke data terhapus.') } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : 'Album gagal dihapus.') } finally { setSaving(false) } })()} saving={saving} title={deleting.title} /> : null}
    {bulkVisibility && selectedAlbums.length > 0 ? <GalleryBulkConfirm albums={selectedAlbums} onCancel={() => setBulkVisibility(null)} onConfirm={() => void applyBulkVisibility()} saving={saving} visibility={bulkVisibility} /> : null}
  </section>
}
