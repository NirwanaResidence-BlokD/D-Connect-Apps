import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileImage,
  Filter,
  ImagePlus,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import { formatWibDateTime } from '../../lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { MediaConfirmDialog, type MediaConfirmDetail } from './MediaConfirmDialog'
import { MediaUploadConfirmDialog } from './components/MediaUploadConfirmDialog'
import { mediaService } from './mediaService'
import {
  MediaUploadBatchError,
  type MediaAsset,
  type MediaService,
  type MediaSourceModule,
  type MediaUploadOptions,
  type MediaUploadProgress,
} from './types'
import './media.css'

const sourceOptions: Array<{ value: MediaSourceModule; label: string }> = [
  { value: 'media', label: 'Media umum' },
  { value: 'settings', label: 'Aset sistem (logo / QRIS)' },
  { value: 'homepage', label: 'Homepage' },
  { value: 'gallery', label: 'Galeri' },
  { value: 'history', label: 'Sejarah' },
  { value: 'announcements', label: 'Pengumuman' },
  { value: 'funds', label: 'Dana kegiatan' },
  { value: 'aspirations', label: 'Aspirasi' },
]

const superadminManagedSourceModules = new Set(['settings', 'homepage', 'system', 'system_assets'])

function requiresSuperadminManagement(sourceModule: string) {
  return superadminManagedSourceModules.has(sourceModule.trim().toLowerCase())
}

function formatBytes(value: number | null) {
  if (!value) return '-'
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`
  return `${(value / 1024 / 1024).toFixed(1)} MB`
}

function formatDate(value: string) {
  return formatWibDateTime(value)
}

type MediaMetadataInput = { caption: string; altText: string; isPublic: boolean }

type PendingMediaUpload = {
  files: File[]
  options: MediaUploadOptions
}

function sourceLabel(value: string) {
  return sourceOptions.find((option) => option.value === value)?.label ?? value
}

function metadataChangeDetails(asset: MediaAsset, input: MediaMetadataInput): MediaConfirmDetail[] {
  const details: MediaConfirmDetail[] = []
  if (input.caption !== (asset.caption ?? '')) details.push({ label: 'Keterangan baru', value: input.caption.trim() || 'Dikosongkan' })
  if (input.altText !== (asset.altText ?? '')) details.push({ label: 'Teks alternatif baru', value: input.altText.trim() || 'Dikosongkan' })
  if (input.isPublic !== asset.isPublic) details.push({ label: 'Akses baru', value: input.isPublic ? 'Publik' : 'Terkontrol' })
  return details
}

function MediaEditDialog({
  asset,
  saving,
  onClose,
  onSave,
}: {
  asset: MediaAsset
  saving: boolean
  onClose: () => void
  onSave: (input: { caption: string; altText: string; isPublic: boolean }) => void
}) {
  const [caption, setCaption] = useState(asset.caption ?? '')
  const [altText, setAltText] = useState(asset.altText ?? '')
  const [isPublic, setIsPublic] = useState(asset.isPublic)
  const [pendingChange, setPendingChange] = useState<MediaMetadataInput | null>(null)
  const hasChanges = caption !== (asset.caption ?? '') || altText !== (asset.altText ?? '') || isPublic !== asset.isPublic

  const requestSave = () => {
    if (!hasChanges) return
    setPendingChange({ caption, altText, isPublic })
  }

  return <>
    <MediaEditForm
      altText={altText}
      asset={asset}
      caption={caption}
      hasChanges={hasChanges}
      isPublic={isPublic}
      onAltText={setAltText}
      onCaption={setCaption}
      onClose={onClose}
      onPublic={setIsPublic}
      onSave={requestSave}
      saving={saving}
    />
    {pendingChange ? <MediaMetadataConfirm
      asset={asset}
      input={pendingChange}
      onCancel={() => setPendingChange(null)}
      onConfirm={() => onSave(pendingChange)}
      saving={saving}
    /> : null}
  </>
}

function MediaEditForm({
  asset,
  saving,
  hasChanges,
  caption,
  altText,
  isPublic,
  onClose,
  onSave,
  onCaption,
  onAltText,
  onPublic,
}: {
  asset: MediaAsset
  saving: boolean
  hasChanges: boolean
  caption: string
  altText: string
  isPublic: boolean
  onClose: () => void
  onSave: () => void
  onCaption: (value: string) => void
  onAltText: (value: string) => void
  onPublic: (value: boolean) => void
}) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })
  return (
    <div className="media-dialog-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="media-edit-title" aria-modal="true" className="media-dialog" ref={dialogRef} role="dialog" tabIndex={-1}>
        <header><div><span>Detail gambar</span><h3 id="media-edit-title">Edit media</h3></div><button aria-label="Tutup" disabled={saving} onClick={onClose} type="button"><X size={19} /></button></header>
        <img alt={asset.altText ?? ''} src={asset.urls.medium} />
        <label><span>Keterangan</span><textarea maxLength={500} onChange={(event) => onCaption(event.target.value)} value={caption} /><small>{caption.length}/500</small></label>
        <label><span>Teks alternatif untuk aksesibilitas</span><input maxLength={180} onChange={(event) => onAltText(event.target.value)} value={altText} /><small>Jelaskan isi gambar secara ringkas.</small></label>
        <label className="media-switch"><input checked={isPublic} disabled={asset.storageBucket === 'dconnect-private'} onChange={(event) => onPublic(event.target.checked)} type="checkbox" /><span><strong>{isPublic ? 'Dapat dibaca publik' : 'Terbatas / mengikuti penggunaan konten'}</strong><small>Media Galeri dan Sejarah otomatis publik saat kontennya diterbitkan.</small></span></label>
        <footer><button disabled={saving} onClick={onClose} type="button">Batal</button><button aria-label={saving ? undefined : 'Simpan metadata'} className="is-primary" disabled={saving || !altText.trim() || !hasChanges} onClick={onSave} type="button">{saving ? 'Menyimpan...' : 'Simpan detail'}</button></footer>
      </section>
    </div>
  )
}

function MediaMetadataConfirm({
  asset,
  input,
  saving,
  onCancel,
  onConfirm,
}: {
  asset: MediaAsset
  input: MediaMetadataInput
  saving: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const visibilityChanged = input.isPublic !== asset.isPublic
  const publishing = visibilityChanged && input.isPublic
  const title = visibilityChanged ? (publishing ? 'Jadikan media publik?' : 'Batasi akses media?') : 'Simpan perubahan metadata?'
  const description = visibilityChanged
    ? publishing
      ? 'Media akan dapat dibaca halaman publik dan digunakan oleh konten yang diterbitkan.'
      : 'Media tidak lagi tersedia sebagai aset publik mandiri. Konten publik tetap mengikuti aturan referensi server.'
      : 'Keterangan atau teks alternatif gambar akan diperbarui. Periksa ringkasan perubahan sebelum menyimpan.'
  const confirmLabel = visibilityChanged ? (publishing ? 'Ya, jadikan publik' : 'Ya, batasi akses') : 'Ya, simpan perubahan'

  return <MediaConfirmDialog
    busy={saving}
    busyLabel="Menyimpan..."
    cancelLabel="Kembali mengedit"
    confirmLabel={confirmLabel}
    description={description}
    details={[
      { label: 'Media', value: asset.caption?.trim() || asset.originalFilename || asset.storagePath },
      ...metadataChangeDetails(asset, input),
    ]}
    icon={visibilityChanged ? (publishing ? 'publish' : 'restrict') : 'edit'}
    onCancel={onCancel}
    onConfirm={onConfirm}
    title={title}
  />
}

function DeleteMediaDialog({ asset, saving, onClose, onDelete }: { asset: MediaAsset; saving: boolean; onClose: () => void; onDelete: () => void }) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })
  return (
    <div className="media-dialog-backdrop" data-modal-root role="presentation">
      <section aria-label="Pindahkan media ke Trash?" aria-modal="true" className="media-dialog media-dialog--confirm" ref={dialogRef} role="alertdialog" tabIndex={-1}>
        <span className="media-dialog__danger"><Trash2 size={24} /></span>
        <h3 id="media-delete-title">Pindahkan gambar ke data terhapus?</h3>
        <p>Gambar tetap tersimpan untuk proses pemulihan. Gambar yang masih digunakan konten aktif akan ditolak oleh sistem.</p>
        <strong>{asset.caption || asset.originalFilename || asset.storagePath}</strong>
        <footer><button disabled={saving} onClick={onClose} type="button">Batal</button><button className="is-danger" disabled={saving} onClick={onDelete} type="button">{saving ? 'Memproses...' : 'Ya, pindahkan'}</button></footer>
      </section>
    </div>
  )
}

export function MediaLibraryPage({ service = mediaService }: { service?: MediaService }) {
  const { can, isSuperadmin } = useAuth()
  const canManage = can('media.manage')
  const [assets, setAssets] = useState<MediaAsset[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [moduleFilter, setModuleFilter] = useState('all')
  const [sourceModule, setSourceModule] = useState<MediaSourceModule>('media')
  const [publishDirectly, setPublishDirectly] = useState(false)
  const [progressRows, setProgressRows] = useState<MediaUploadProgress[]>([])
  const [pendingUpload, setPendingUpload] = useState<PendingMediaUpload | null>(null)
  const [editing, setEditing] = useState<MediaAsset | null>(null)
  const [deleting, setDeleting] = useState<MediaAsset | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const availableSourceOptions = isSuperadmin
    ? sourceOptions
    : sourceOptions.filter((option) => !requiresSuperadminManagement(option.value))
  const effectiveSourceModule = isSuperadmin || !requiresSuperadminManagement(sourceModule) ? sourceModule : 'media'
  const isSystemAsset = effectiveSourceModule === 'settings' || effectiveSourceModule === 'homepage'

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setAssets(await service.loadLibrary())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Galeri Media gagal dimuat.')
    } finally {
      setLoading(false)
    }
  }, [service])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('id-ID')
    return assets.filter((asset) => {
      if (moduleFilter !== 'all' && asset.sourceModule !== moduleFilter) return false
      return !term || [asset.caption, asset.altText, asset.originalFilename, asset.sourceModule]
        .some((value) => value?.toLocaleLowerCase('id-ID').includes(term))
    })
  }, [assets, moduleFilter, query])

  const requestUpload = (files: File[]) => {
    if (files.length === 0) return
    setPendingUpload({
      files,
      options: {
        sourceModule: effectiveSourceModule,
        bucket: isSystemAsset ? 'dconnect-system' : 'dconnect-public',
        isPublic: isSystemAsset || (effectiveSourceModule === 'media' && publishDirectly),
      },
    })
  }

  const cancelUpload = () => {
    setPendingUpload(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  const handleUpload = async (files: File[], options: MediaUploadOptions) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    setProgressRows([])
    try {
      const uploaded = await service.uploadFiles(files, options, (next) => {
        setProgressRows((current) => {
          const existing = current.findIndex((item) => item.fileId === next.fileId)
          if (existing < 0) return [...current, next]
          return current.map((item, index) => index === existing ? next : item)
        })
      })
      setAssets((current) => [...uploaded, ...current])
      setNotice(`${uploaded.length} media berhasil dioptimalkan dan diunggah.`)
    } catch (uploadError) {
      if (uploadError instanceof MediaUploadBatchError) {
        setAssets((current) => [...uploadError.uploadedAssets, ...current])
        setNotice(`${uploadError.uploadedAssets.length} dari ${uploadError.totalFiles} media berhasil diunggah.`)
        setError(`Upload berhenti pada ${uploadError.failedFilename}: ${uploadError.message}`)
      } else {
        setError(uploadError instanceof Error ? uploadError.message : 'Upload media gagal.')
      }
    } finally {
      setSaving(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const modules = [...new Set(assets.map((asset) => asset.sourceModule))].sort()
  const usage = assets.reduce((summary, asset) => ({
    bytes: summary.bytes + asset.fileSize,
    publicAssets: summary.publicAssets + Number(asset.isPublic),
    references: summary.references + asset.referenceCount,
  }), { bytes: 0, publicAssets: 0, references: 0 })

  return (
    <section className="media-library">
      <header className="media-heading"><div><span>Pengelolaan gambar</span><h2>Galeri Media</h2><p>Setiap gambar diproses menjadi tiga ukuran WebP yang ringan tanpa menyimpan file sumber besar.</p></div><div className="media-heading__guard"><ShieldCheck size={18} /><span>Aset terkontrol dan akses mengikuti peran pengurus</span></div></header>

      {notice ? <div className="media-alert is-success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup" onClick={() => setNotice(null)} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="media-alert is-error" role="alert"><AlertCircle size={18} /><span>{error}</span><button aria-label="Tutup" onClick={() => setError(null)} type="button"><X size={16} /></button></div> : null}

      <div className="media-usage-grid"><article><span>Total aset</span><strong>{assets.length}</strong><small>Media aktif di seluruh modul</small></article><article><span>Media publik</span><strong>{usage.publicAssets}</strong><small>Dapat dipakai konten publik</small></article><article><span>Total pemakaian</span><strong>{formatBytes(usage.bytes)}</strong><small>Gabungan tiga ukuran gambar aktif</small><span className="sr-only">Total thumbnail, medium, dan large aktif</span></article><article><span>Total referensi</span><strong>{usage.references}</strong><small>Relasi ke konten aktif</small></article></div>

      {canManage ? <section className="media-upload-panel">
        <div className="media-upload-panel__intro"><span><UploadCloud /></span><div><h3>Upload gambar baru</h3><p>Maksimal 10 MB per gambar atau 2 MB per SVG. Semua format aman diproses menjadi beberapa ukuran WebP.</p></div></div>
        <div className="media-upload-controls"><label><span>Digunakan untuk</span><CustomSelect disabled={saving} onChange={(event) => setSourceModule(event.target.value as MediaSourceModule)} value={effectiveSourceModule}>{availableSourceOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</CustomSelect></label><label className="media-switch media-switch--compact"><input checked={isSystemAsset || publishDirectly} disabled={isSystemAsset || effectiveSourceModule !== 'media' || saving} onChange={(event) => setPublishDirectly(event.target.checked)} type="checkbox" /><span><strong>{isSystemAsset ? 'Publik wajib' : 'Publik langsung'}</strong><small>{isSystemAsset ? 'Aset sistem dapat dibaca halaman publik' : 'Hanya media umum'}</small></span></label><button disabled={saving} onClick={() => fileInput.current?.click()} type="button"><ImagePlus size={18} />{saving ? 'Memproses...' : 'Pilih banyak foto'}</button><input accept="image/jpeg,image/png,image/webp,image/svg+xml" hidden multiple onChange={(event) => requestUpload(Array.from(event.target.files ?? []))} ref={fileInput} type="file" /></div>
        {progressRows.length > 0 ? <div className="media-progress-list" aria-live="polite">{progressRows.map((item) => <div key={item.fileId}><div><strong>{item.filename}</strong><span>{item.message}</span></div><progress max="100" value={item.progress} /><b>{item.progress}%</b></div>)}</div> : null}
      </section> : null}

      <div className="media-toolbar"><label className="media-search"><Search size={17} /><input aria-label="Cari media" onChange={(event) => setQuery(event.target.value)} placeholder="Cari caption, file, atau modul..." value={query} /></label><label><Filter size={16} /><CustomSelect aria-label="Filter modul media" onChange={(event) => setModuleFilter(event.target.value)} value={moduleFilter}><option value="all">Semua modul</option>{modules.map((module) => <option key={module} value={module}>{module}</option>)}</CustomSelect></label><button aria-label="Muat ulang" disabled={loading} onClick={() => void load()} type="button"><RefreshCw size={17} /></button></div>

      {loading ? <div className="media-state" role="status"><span className="media-loader" /><p>Memuat galeri media...</p></div> : filtered.length === 0 ? <div className="media-state"><FileImage size={38} /><h3>{assets.length === 0 ? 'Belum ada media' : 'Media tidak ditemukan'}</h3><p>{assets.length === 0 ? 'Unggahan pertama akan tampil di sini.' : 'Ubah pencarian atau filter modul.'}</p></div> : <div className="media-grid">{filtered.map((asset) => {
        const canManageAsset = isSuperadmin || !requiresSuperadminManagement(asset.sourceModule)
        const deleteDisabled = !canManageAsset || asset.referenceCount > 0
        const managementTitle = !canManageAsset ? 'Aset settings, homepage, dan system hanya dapat dikelola oleh Superadmin.' : undefined
        const deleteTitle = managementTitle ?? (asset.referenceCount > 0 ? 'Lepaskan media dari konten aktif terlebih dahulu' : undefined)
        return <article className="media-card" key={asset.id}><div className="media-card__visual"><img alt={asset.altText ?? ''} loading="lazy" src={asset.urls.thumbnail} /><span className={asset.isPublic ? 'is-public' : ''}>{asset.isPublic ? <Eye size={14} /> : <EyeOff size={14} />}{asset.isPublic ? 'Publik' : 'Terkontrol'}</span></div><div className="media-card__body"><small>{sourceLabel(asset.sourceModule)}</small><h3>{asset.caption || asset.originalFilename || 'Tanpa judul'}</h3><dl><div><dt>Ukuran terbesar</dt><dd>{asset.width} x {asset.height}</dd></div><div><dt>Jumlah ukuran</dt><dd>{formatBytes(asset.fileSize)}</dd><span className="sr-only">Total 3 ukuran</span><span className="sr-only">Total 3 variant</span></div><div><dt>Referensi</dt><dd>{asset.referenceCount} konten</dd></div></dl><time>{formatDate(asset.uploadedAt)}</time></div>{canManage ? <footer><button disabled={!canManageAsset} onClick={() => { if (canManageAsset) setEditing(asset) }} title={managementTitle} type="button"><Pencil size={15} /> Edit</button><button aria-label="Trash" disabled={deleteDisabled} onClick={() => { if (!deleteDisabled) setDeleting(asset) }} title={deleteTitle} type="button"><Trash2 size={15} /> Pindahkan</button></footer> : null}</article>
      })}</div>}

      {editing ? <MediaEditDialog asset={editing} onClose={() => setEditing(null)} onSave={(input) => void (async () => { setSaving(true); setError(null); try { const updated = await service.updateMetadata(editing.id, input); setAssets((current) => current.map((asset) => asset.id === updated.id ? updated : asset)); setEditing(null); setNotice('Metadata media berhasil diperbarui.') } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Metadata media gagal diperbarui.') } finally { setSaving(false) } })()} saving={saving} /> : null}
      {deleting ? <DeleteMediaDialog asset={deleting} onClose={() => setDeleting(null)} onDelete={() => void (async () => { setSaving(true); setError(null); try { await service.softDelete(deleting.id); setAssets((current) => current.filter((asset) => asset.id !== deleting.id)); setDeleting(null); setNotice('Media dipindahkan ke data terhapus.') } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : 'Media gagal dihapus.') } finally { setSaving(false) } })()} saving={saving} /> : null}
      {pendingUpload ? <MediaUploadConfirmDialog
        access={pendingUpload.options.isPublic ? 'Publik' : 'Terkontrol'}
        destination={sourceLabel(pendingUpload.options.sourceModule)}
        files={pendingUpload.files}
        onCancel={cancelUpload}
        onConfirm={() => {
          const upload = pendingUpload
          setPendingUpload(null)
          void handleUpload(upload.files, upload.options)
        }}
      /> : null}
    </section>
  )
}
