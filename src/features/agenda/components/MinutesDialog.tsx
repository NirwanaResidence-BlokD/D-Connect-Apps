import { Check, Cloud, CloudAlert, Eye, EyeOff, FileText, Send, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { formatWibDateTime } from '../../../lib/utils'
import type { AgendaDataService, AgendaMinutes, AgendaRecord } from '../types'

type Props = {
  agenda: AgendaRecord
  minutes: AgendaMinutes | null
  service: AgendaDataService
  canManage: boolean
  onClose: () => void
  onChanged: () => Promise<void>
}

export function MinutesDialog({ agenda, minutes, service, canManage, onClose, onChanged }: Props) {
  const initialContent = minutes?.draftContent || minutes?.content || ''
  const [content, setContent] = useState(initialContent)
  const [isPublic, setIsPublic] = useState(minutes?.isPublic ?? false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [closing, setClosing] = useState(false)
  const lastSaved = useRef(initialContent)
  const lastQueued = useRef(initialContent)
  const latestSave = useRef(0)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const timer = useRef<number | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (timer.current !== null) window.clearTimeout(timer.current)
    }
  }, [])

  const queueDraftSave = useCallback((nextContent: string) => {
    if (!canManage || nextContent === lastSaved.current) return saveQueue.current
    if (nextContent === lastQueued.current) return saveQueue.current

    const saveId = latestSave.current + 1
    latestSave.current = saveId
    lastQueued.current = nextContent
    setSaveState('saving')

    const operation = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        await service.saveMinutesDraft(agenda.id, nextContent)
        lastSaved.current = nextContent
        if (mounted.current && latestSave.current === saveId) {
          setSaveState('saved')
          setError(null)
        }
      })
      .catch((saveError: unknown) => {
        if (latestSave.current === saveId) {
          lastQueued.current = lastSaved.current
          if (mounted.current) {
            setSaveState('error')
            setError(saveError instanceof Error ? saveError.message : 'Draf notulen gagal disimpan.')
          }
        }
        throw saveError
      })

    saveQueue.current = operation
    return operation
  }, [agenda.id, canManage, service])

  const requestClose = useCallback(async () => {
    if (closing || publishing) return
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }

    if (!canManage || content === lastSaved.current) {
      onClose()
      return
    }

    setClosing(true)
    try {
      await queueDraftSave(content)
      onClose()
    } catch {
      if (mounted.current) setClosing(false)
    }
  }, [canManage, closing, content, onClose, publishing, queueDraftSave])
  const dialogRef = useModalAccessibility<HTMLElement>({
    onClose: () => void requestClose(),
    closeDisabled: publishing || closing,
  })

  useEffect(() => {
    if (!canManage || content === lastSaved.current) return
    setSaveState('saving')
    timer.current = window.setTimeout(() => {
      timer.current = null
      void queueDraftSave(content).catch(() => undefined)
    }, 700)
    return () => {
      if (timer.current !== null) {
        window.clearTimeout(timer.current)
        timer.current = null
      }
    }
  }, [canManage, content, queueDraftSave])

  async function publish() {
    setPublishing(true)
    setError(null)
    try {
      if (timer.current !== null) {
        window.clearTimeout(timer.current)
        timer.current = null
      }
      await queueDraftSave(content)
      await service.publishMinutes(agenda.id, content, isPublic)
      lastSaved.current = content
      lastQueued.current = content
      setSaveState('saved')
      setConfirming(false)
      await onChanged()
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : 'Notulen gagal diterbitkan.')
    } finally {
      setPublishing(false)
    }
  }

  return <div className="agenda-dialog-backdrop" data-modal-root role="presentation"><section aria-labelledby="minutes-title" aria-modal="true" className="agenda-dialog agenda-dialog--minutes" ref={dialogRef} role="dialog" tabIndex={-1}><header className="agenda-dialog__header"><div><span>Notulen agenda</span><h2 id="minutes-title">{agenda.title}</h2><p>Draf tersimpan otomatis. Publikasi tetap memerlukan konfirmasi.</p></div><button aria-label="Tutup notulen" className="agenda-icon-button" disabled={publishing || closing} onClick={() => void requestClose()} type="button"><X size={20} /></button></header>{confirming ? <div className="agenda-review"><div><span>Isi yang diterbitkan</span><strong>{content.trim() ? `${content.trim().slice(0, 120)}${content.trim().length > 120 ? '...' : ''}` : 'Notulen kosong'}</strong><small>Draf terbaru akan menjadi versi terbit.</small></div><div><span>Visibilitas</span><strong>{isPublic ? 'Notulen publik' : 'Hanya pengurus'}</strong><small>{isPublic ? 'Dapat dibaca pada detail agenda publik.' : 'Tidak muncul di situs publik.'}</small></div><p className="agenda-review__note"><Send size={18} /> Publikasi tidak membagikan daftar rumah, nama warga, atau catatan alasan absensi.</p>{error ? <p className="agenda-form-error" role="alert">{error}</p> : null}<footer className="agenda-dialog__actions"><button className="agenda-button agenda-button--secondary" disabled={publishing || closing} onClick={() => setConfirming(false)} type="button">Kembali mengedit</button><button className="agenda-button agenda-button--primary" disabled={publishing || closing} onClick={() => void publish()} type="button">{publishing ? 'Menerbitkan...' : 'Ya, terbitkan notulen'}</button></footer></div> : <><div className="agenda-minutes-toolbar"><span>{saveState === 'saving' ? <><Cloud size={16} /> Menyimpan draf...<span className="sr-only">Menyimpan draft...</span></> : saveState === 'saved' ? <><Check size={16} /> Draf tersimpan<span className="sr-only">Draft tersimpan</span></> : saveState === 'error' ? <><CloudAlert size={16} /> Gagal menyimpan</> : <><Cloud size={16} /> Siap tersimpan otomatis</>}</span>{minutes?.content ? <small>Versi terbit diperbarui {formatWibDateTime(minutes.updatedAt)}</small> : <small>Belum pernah diterbitkan</small>}</div><label className="agenda-field"><span>Isi notulen</span><textarea aria-label="Isi notulen" disabled={!canManage || publishing || closing} onChange={(event) => setContent(event.target.value)} placeholder="Tuliskan hasil pembahasan, keputusan, dan tindak lanjut..." rows={14} value={content} /></label><label className="agenda-option"><input checked={isPublic} disabled={!canManage || publishing || closing} onChange={(event) => setIsPublic(event.target.checked)} type="checkbox" /><span>{isPublic ? <Eye size={18} /> : <EyeOff size={18} />}<strong>{isPublic ? 'Publikasikan notulen' : 'Simpan untuk pengurus'}</strong><small>Hanya isi notulen yang dibagikan; absensi tetap berupa agregat.</small></span></label>{!canManage ? <p className="agenda-readonly"><FileText size={17} /> Mode hanya lihat. Hak akses pengelolaan notulen diperlukan untuk mengubah notulen.</p> : null}{error ? <p className="agenda-form-error" role="alert">{error}</p> : null}<footer className="agenda-dialog__actions"><button aria-label={closing ? 'Menyimpan draft...' : undefined} className="agenda-button agenda-button--secondary" disabled={publishing || closing} onClick={() => void requestClose()} type="button">{closing ? 'Menyimpan draf...' : 'Tutup'}</button>{canManage ? <button className="agenda-button agenda-button--primary" disabled={publishing || closing} onClick={() => setConfirming(true)} type="button"><Send size={17} /> Terbitkan notulen</button> : null}</footer></>}</section></div>
}
