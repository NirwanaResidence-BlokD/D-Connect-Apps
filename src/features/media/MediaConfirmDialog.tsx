import { Eye, EyeOff, Pencil, UploadCloud } from 'lucide-react'
import { useId } from 'react'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import './media.css'

export type MediaConfirmDetail = {
  label: string
  value: string
}

type MediaConfirmDialogProps = {
  title: string
  description: string
  confirmLabel: string
  busyLabel?: string
  cancelLabel?: string
  busy?: boolean
  details?: MediaConfirmDetail[]
  icon?: 'edit' | 'publish' | 'restrict' | 'upload'
  onCancel: () => void
  onConfirm: () => void
}

const icons = {
  edit: Pencil,
  publish: Eye,
  restrict: EyeOff,
  upload: UploadCloud,
}

export function MediaConfirmDialog({
  title,
  description,
  confirmLabel,
  busyLabel = 'Memproses...',
  cancelLabel = 'Batal',
  busy = false,
  details = [],
  icon = 'edit',
  onCancel,
  onConfirm,
}: MediaConfirmDialogProps) {
  const titleId = useId()
  const descriptionId = useId()
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose: onCancel, closeDisabled: busy })
  const Icon = icons[icon]

  return (
    <div className="media-dialog-backdrop media-dialog-backdrop--nested" data-modal-root role="presentation">
      <section
        aria-busy={busy}
        aria-describedby={descriptionId}
        aria-labelledby={titleId}
        aria-modal="true"
        className="media-dialog media-dialog--confirm"
        ref={dialogRef}
        role="alertdialog"
        tabIndex={-1}
      >
        <span className={`media-dialog__confirm-icon media-dialog__confirm-icon--${icon}`}><Icon size={24} /></span>
        <h3 id={titleId}>{title}</h3>
        <p id={descriptionId}>{description}</p>
        {details.length > 0 ? <dl className="media-confirm-details">
          {details.map((detail) => <div key={detail.label}><dt>{detail.label}{detail.label === 'Keterangan baru' ? <span className="sr-only">Caption baru</span> : null}</dt><dd>{detail.value}</dd></div>)}
        </dl> : null}
        <footer>
          <button data-dialog-initial-focus disabled={busy} onClick={onCancel} type="button">{cancelLabel}</button>
          <button className="is-primary" disabled={busy} onClick={onConfirm} type="button">{busy ? busyLabel : confirmLabel}</button>
        </footer>
      </section>
    </div>
  )
}
