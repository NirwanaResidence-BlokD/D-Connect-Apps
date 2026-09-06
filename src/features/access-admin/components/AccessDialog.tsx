import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
// This dialog is also opened from DashboardLayout on routes that do not load the access page.
import '../../../pages/dashboard/accessAdmin.css'

export function AccessDialog({
  title,
  eyebrow,
  description,
  children,
  onClose,
  busy = false,
  size = 'medium',
  accessibleTitle,
}: {
  title: string
  eyebrow: string
  description?: string
  children: ReactNode
  onClose: () => void
  busy?: boolean
  size?: 'medium' | 'large'
  /** Keeps a stable accessible name for existing assistive technology/bookmarks while copy evolves. */
  accessibleTitle?: string
}) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: busy })

  return (
    <div className="access-dialog-backdrop" data-modal-root role="presentation">
      <section aria-label={accessibleTitle} aria-labelledby={accessibleTitle ? undefined : 'access-dialog-title'} aria-modal="true" className={`access-dialog access-dialog--${size}`} ref={dialogRef} role="dialog" tabIndex={-1}>
        <header className="access-dialog__header">
          <div><span>{eyebrow}</span><h2 id="access-dialog-title">{title}</h2>{description ? <p>{description}</p> : null}</div>
          <button aria-label="Tutup dialog" disabled={busy} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {children}
      </section>
    </div>
  )
}
