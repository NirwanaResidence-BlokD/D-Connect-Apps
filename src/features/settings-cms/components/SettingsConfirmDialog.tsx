import { AlertTriangle, LoaderCircle, X } from 'lucide-react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'

type SettingsConfirmDialogProps = {
  title: string
  accessibleTitle?: string
  accessibleConfirmLabel?: string
  description: string
  confirmLabel: string
  tone?: 'primary' | 'danger'
  saving: boolean
  onCancel: () => void
  onConfirm: () => void | Promise<void>
}

export function SettingsConfirmDialog({
  title,
  accessibleTitle,
  accessibleConfirmLabel,
  description,
  confirmLabel,
  tone = 'primary',
  saving,
  onCancel,
  onConfirm,
}: SettingsConfirmDialogProps) {
  const dialogRef = useModalAccessibility<HTMLDivElement>({ onClose: onCancel, closeDisabled: saving })

  return (
    <div className="settings-modal" data-modal-root role="presentation">
      <div aria-label={accessibleTitle} aria-labelledby={accessibleTitle ? undefined : 'settings-confirm-title'} aria-modal="true" className="settings-confirm" ref={dialogRef} role="alertdialog" tabIndex={-1}>
        <div className={`settings-confirm__icon settings-confirm__icon--${tone}`}><AlertTriangle size={22} /></div>
        <button aria-label="Tutup konfirmasi" className="settings-icon-button settings-confirm__close" disabled={saving} onClick={onCancel} type="button"><X size={18} /></button>
        <h2 id="settings-confirm-title">{title}</h2>
        <p>{description}</p>
        <div className="settings-confirm__actions">
          <button className="settings-button settings-button--ghost" data-dialog-initial-focus disabled={saving} onClick={onCancel} type="button">Batal</button>
          <button aria-label={accessibleConfirmLabel} className={`settings-button settings-button--${tone}`} disabled={saving} onClick={() => void onConfirm()} type="button">
            {saving ? <LoaderCircle className="settings-spin" size={17} /> : null}{confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
