import { AlertTriangle } from 'lucide-react'
import { AccessDialog } from './AccessDialog'

export function ConfirmAccessActionDialog({ title, description, confirmation, danger = false, busy, onClose, onConfirm, accessibleTitle }: {
  title: string
  accessibleTitle?: string
  description: string
  confirmation: string
  danger?: boolean
  busy: boolean
  onClose: () => void
  onConfirm: () => Promise<boolean>
}) {
  async function confirm() {
    if (await onConfirm()) onClose()
  }
  return (
    <AccessDialog accessibleTitle={accessibleTitle} busy={busy} description={description} eyebrow="Konfirmasi" onClose={onClose} title={title}>
      <div className={danger ? 'access-warning access-warning--danger' : 'access-confirm-summary'}><AlertTriangle size={18} /><span>{confirmation}</span></div>
      <footer className="access-dialog__actions"><button className="access-button access-button--secondary" disabled={busy} onClick={onClose} type="button">Batal</button><button className={danger ? 'access-button access-button--danger' : 'access-button access-button--primary'} disabled={busy} onClick={() => void confirm()} type="button">{busy ? 'Memproses…' : 'Ya, lanjutkan'}</button></footer>
    </AccessDialog>
  )
}
