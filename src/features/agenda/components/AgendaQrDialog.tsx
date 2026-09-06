import { Check, Copy, ExternalLink, QrCode, RefreshCw, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import QRCode from 'react-qr-code'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import type { AgendaDataService, AgendaRecord } from '../types'

type Props = { agenda: AgendaRecord; service: AgendaDataService; onClose: () => void; onIssued: () => Promise<void> }

export function AgendaQrDialog({ agenda, service, onClose, onIssued }: Props) {
  const [token, setToken] = useState('')
  const [issuing, setIssuing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: issuing })
  const url = token ? `${window.location.origin}/agenda/${agenda.slug}?checkin=${encodeURIComponent(token)}` : ''

  async function issue() {
    setIssuing(true)
    setError(null)
    try {
      setToken(await service.issueQrToken(agenda.id))
      setCopied(false)
      await onIssued()
    } catch (issueError) {
      setError(issueError instanceof Error ? issueError.message : 'QR agenda gagal dibuat.')
    } finally {
      setIssuing(false)
    }
  }

  async function copy() {
    if (!url) return
    try {
      await navigator.clipboard?.writeText(url)
      setCopied(true)
    } catch {
      setError('Tautan belum dapat disalin otomatis. Pilih dan salin tautan secara manual.')
    }
  }

  return <div className="agenda-dialog-backdrop" data-modal-root role="presentation"><section aria-labelledby="agenda-qr-title" aria-modal="true" className="agenda-dialog agenda-dialog--qr" ref={dialogRef} role={confirming ? 'alertdialog' : 'dialog'} tabIndex={-1}><header className="agenda-dialog__header"><div><span>{confirming ? 'Konfirmasi QR kehadiran' : 'QR kehadiran'}</span><h2 aria-label={confirming && !agenda.hasQrToken ? 'Buat QR check-in?' : undefined} id="agenda-qr-title">{confirming ? (agenda.hasQrToken ? 'Terbitkan ulang QR?' : 'Buat QR kehadiran?') : agenda.title}</h2><p>{confirming ? 'Periksa dampak penerbitan token sebelum melanjutkan.' : 'QR membantu mengirim permintaan hadir; pengurus tetap menjadi validator akhir.'}</p></div><button aria-label="Tutup QR agenda" className="agenda-icon-button" disabled={issuing} onClick={onClose} type="button"><X size={20} /></button></header>{confirming ? <div className="agenda-review"><p className="agenda-review__note"><ShieldCheck size={18} /> {agenda.hasQrToken ? 'Token aktif saat ini akan langsung dinonaktifkan dan tidak dapat digunakan kembali.' : 'Token baru akan dibuat untuk agenda ini dan hanya hash-nya yang disimpan.'}</p><footer className="agenda-dialog__actions"><button className="agenda-button agenda-button--secondary" disabled={issuing} onClick={() => setConfirming(false)} type="button">Batal</button><button className="agenda-button agenda-button--primary" disabled={issuing} onClick={() => void issue().then(() => setConfirming(false))} type="button">{issuing ? <><RefreshCw className="agenda-spin" size={17} /> Membuat...</> : agenda.hasQrToken ? 'Ya, terbitkan ulang' : 'Ya, buat QR'}</button></footer></div> : token ? <div className="agenda-qr-result"><div className="agenda-qr-code"><QRCode aria-label={`QR check-in ${agenda.title}`} bgColor="#ffffff" fgColor="#063d2a" size={220} value={url} /></div><div className="agenda-qr-copy"><span>Tautan check-in baru</span><p>{url}</p><div><button className="agenda-button agenda-button--secondary" onClick={() => void copy()} type="button">{copied ? <Check size={17} /> : <Copy size={17} />} {copied ? 'Tersalin' : 'Salin tautan'}</button><a className="agenda-button agenda-button--secondary" href={url} rel="noreferrer" target="_blank"><ExternalLink size={17} /> Buka</a></div></div><p className="agenda-review__note"><ShieldCheck size={18} /> Token lama otomatis tidak berlaku setelah QR baru diterbitkan. Permintaan warga masih harus diterima pada modul Absensi.</p></div> : <div className="agenda-qr-empty"><span><QrCode size={34} /></span><h3>{agenda.hasQrToken ? 'Terbitkan ulang QR?' : 'Buat QR kehadiran'}</h3><p>{agenda.hasQrToken ? 'Token aktif tidak dapat ditampilkan ulang karena hanya hash yang disimpan. Terbitkan ulang untuk mendapat tautan baru.' : 'Tautan aktif mulai 12 jam sebelum agenda dan berakhir 2 jam setelah agenda selesai.'}</p><button className="agenda-button agenda-button--primary" disabled={issuing} onClick={() => setConfirming(true)} type="button"><QrCode size={17} /> {agenda.hasQrToken ? 'Terbitkan ulang QR' : 'Buat QR sekarang'}</button></div>}{error ? <p className="agenda-form-error" role="alert">{error}</p> : null}</section></div>
}
