import { AlertTriangle, X } from 'lucide-react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { formatCurrency, formatPeriod } from '../duesDomain'
import type { DuesCategory, DuesHouseRow } from '../types'

type CorrectionDialogProps = {
  category: DuesCategory
  row: DuesHouseRow
  saving: boolean
  onClose: () => void
  onConfirm: () => Promise<boolean>
}

export function CorrectionDialog({ category, row, saving, onClose, onConfirm }: CorrectionDialogProps) {
  const payment = row.payment
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })
  if (!payment) return null

  async function confirm() {
    if (await onConfirm()) onClose()
  }

  return (
    <div className="dues-dialog-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="dues-correction-title" aria-modal="true" className="dues-dialog dues-correction-dialog" ref={dialogRef} role="dialog" tabIndex={-1}>
        <header className="dues-dialog__header">
          <div className="dues-correction-dialog__title">
            <span className="dues-warning-icon"><AlertTriangle size={22} /></span>
            <div><span>Koreksi pembayaran</span><h2 id="dues-correction-title">Batalkan status lunas?</h2></div>
          </div>
          <button aria-label="Tutup konfirmasi koreksi" className="dues-icon-button" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <p>
          Pembayaran <strong>{category.name}</strong> rumah <strong>{row.house.houseNumber}</strong> untuk <strong>{formatPeriod(payment.period)}</strong> sebesar <strong>{formatCurrency(payment.amount)}</strong> akan dikembalikan menjadi belum bayar.
        </p>
        <div className="dues-correction-note"><AlertTriangle size={17} /><span>Data tidak dihapus permanen. Koreksi akan dicatat dalam riwayat perubahan dan dapat ditelusuri.</span></div>
        <footer className="dues-dialog__actions">
          <button className="dues-button dues-button--secondary" disabled={saving} onClick={onClose} type="button">Pertahankan lunas</button>
          <button className="dues-button dues-button--danger" disabled={saving} onClick={() => void confirm()} type="button">{saving ? 'Mengoreksi…' : 'Ya, batalkan lunas'}</button>
        </footer>
      </section>
    </div>
  )
}
