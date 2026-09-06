import { Check, ImagePlus, RefreshCw, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import { MediaUploadConfirmDialog } from './components/MediaUploadConfirmDialog'
import { mediaService } from './mediaService'
import {
  MediaUploadBatchError,
  type MediaAsset,
  type MediaService,
  type MediaSourceModule,
  type MediaUploadProgress,
} from './types'
import './media.css'

type Props = {
  title: string
  sourceModule: MediaSourceModule
  selectedId: string | null
  onClose: () => void
  onSelect: (media: MediaAsset | null) => void
  bucket?: 'dconnect-public' | 'dconnect-private' | 'dconnect-system'
  service?: MediaService
}

export function MediaPickerDialog({
  title,
  sourceModule,
  selectedId,
  onClose,
  onSelect,
  bucket = 'dconnect-public',
  service = mediaService,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [assets, setAssets] = useState<MediaAsset[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<MediaUploadProgress | null>(null)
  const [pendingUpload, setPendingUpload] = useState<File[] | null>(null)
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: uploading })

  const visibleAssets = useMemo(
    () => assets.filter((asset) => asset.sourceModule === sourceModule),
    [assets, sourceModule],
  )

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setAssets(await service.loadLibrary())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Media gagal dimuat.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    service.loadLibrary()
      .then((value) => { if (active) setAssets(value) })
      .catch((loadError: unknown) => { if (active) setError(loadError instanceof Error ? loadError.message : 'Media gagal dimuat.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [service])

  function requestUpload(files: FileList | null) {
    if (!files?.length) return
    setPendingUpload(Array.from(files))
  }

  function cancelUpload() {
    setPendingUpload(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  async function upload(files: File[]) {
    if (files.length === 0) return
    setUploading(true)
    setError(null)
    setProgress(null)
    try {
      const uploaded = await service.uploadFiles(
        files,
        { sourceModule, bucket, isPublic: false },
        setProgress,
      )
      setAssets((current) => [...uploaded, ...current])
      if (uploaded[0]) onSelect(uploaded[0])
    } catch (uploadError) {
      if (uploadError instanceof MediaUploadBatchError) {
        setAssets((current) => [...uploadError.uploadedAssets, ...current])
        if (uploadError.uploadedAssets[0]) onSelect(uploadError.uploadedAssets[0])
        setError(`${uploadError.uploadedAssets.length} dari ${uploadError.totalFiles} media berhasil diunggah. Upload berhenti pada ${uploadError.failedFilename}: ${uploadError.message}`)
      } else {
        setError(uploadError instanceof Error ? uploadError.message : 'Upload media gagal.')
      }
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="media-picker-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="media-picker-title" aria-modal="true" className="media-picker" ref={dialogRef} role="dialog" tabIndex={-1}>
        <header>
          <div><span>Galeri Media</span><h3 id="media-picker-title">{title}</h3><p>Pilih media yang sudah ada atau unggah gambar baru. File otomatis diubah ke WebP.</p></div>
          <button aria-label="Tutup Media Library" disabled={uploading} onClick={onClose} type="button"><X size={19} /></button>
        </header>

        <div className="media-picker__tools">
          <input accept="image/jpeg,image/png,image/webp,image/svg+xml" multiple onChange={(event) => requestUpload(event.target.files)} ref={inputRef} type="file" />
          <button disabled={uploading} onClick={() => inputRef.current?.click()} type="button"><Upload size={17} /> {uploading ? 'Mengunggah...' : 'Upload gambar'}</button>
          {selectedId ? <button className="is-secondary" disabled={uploading} onClick={() => onSelect(null)} type="button"><Trash2 size={16} /> Lepas pilihan</button> : null}
        </div>

        {progress && uploading ? <div className="media-picker__progress"><span>{progress.message}</span><progress max="100" value={progress.progress} /></div> : null}
        {error ? <div className="media-picker__error" role="alert"><span>{error}</span><button onClick={() => void load()} type="button"><RefreshCw size={15} /> Muat ulang</button></div> : null}

        {loading ? <div className="media-picker__state"><span className="media-loader" /><p>Memuat Galeri Media...</p></div> : visibleAssets.length ? (
          <div className="media-picker__grid">
            {visibleAssets.map((asset) => <button className={asset.id === selectedId ? 'is-selected' : ''} key={asset.id} onClick={() => onSelect(asset)} type="button"><img alt={asset.altText ?? asset.caption ?? 'Media'} src={asset.urls.thumbnail} /><span>{asset.caption || asset.originalFilename || 'Tanpa judul'}</span>{asset.id === selectedId ? <b><Check size={14} /> Dipilih</b> : null}</button>)}
          </div>
        ) : <div className="media-picker__state"><ImagePlus size={34} /><h4>Belum ada media untuk modul ini</h4><p>Unggah gambar pertama untuk melanjutkan.</p></div>}

        <footer><button disabled={uploading} onClick={onClose} type="button">Selesai</button></footer>
      </section>
      {pendingUpload ? <MediaUploadConfirmDialog
        access={bucket === 'dconnect-private' ? 'Private' : bucket === 'dconnect-system' ? 'Aset sistem' : 'Terkontrol'}
        destination={sourceModule}
        files={pendingUpload}
        onCancel={cancelUpload}
        onConfirm={() => {
          const files = pendingUpload
          setPendingUpload(null)
          void upload(files)
        }}
      /> : null}
    </div>
  )
}
