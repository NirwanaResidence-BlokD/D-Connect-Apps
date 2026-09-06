import { AlertTriangle, Trash2, X } from 'lucide-react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import type { ResidentRecord } from '../types'

type ResidentDeleteDialogProps = {
  record: ResidentRecord
  saving: boolean
  onCancel: () => void
  onConfirm: () => Promise<void>
}

export function ResidentDeleteDialog({ record, saving, onCancel, onConfirm }: ResidentDeleteDialogProps) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose: onCancel, closeDisabled: saving })

  return (
    <div className="residents-dialog-layer" data-modal-root role="presentation">
      <button className="residents-dialog-backdrop" aria-label="Tutup dialog" onClick={saving ? undefined : onCancel} />
        <section aria-label={`Pindahkan ${record.houseNumber} ke Trash?`} className="residents-dialog residents-dialog--compact" ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby={undefined} tabIndex={-1}>
        <header className="residents-dialog__header">
          <div><span>Konfirmasi pemindahan</span><h2 id="resident-delete-title">Pindahkan {record.houseNumber} ke data terhapus?</h2></div>
          <button type="button" aria-label="Tutup dialog" onClick={onCancel} disabled={saving}><X size={19} /></button>
        </header>
        <div className="residents-delete-copy">
          <span><AlertTriangle size={27} /></span>
          <p>
            Data rumah dan household aktif <strong>{record.household?.headName ?? 'tanpa penghuni'}</strong> tidak dihapus permanen.
            Histori iuran tetap tersimpan dan data dapat dipulihkan oleh pengurus yang berwenang.
          </p>
        </div>
        <footer className="residents-dialog__actions">
          <button type="button" className="residents-button residents-button--ghost" onClick={onCancel} disabled={saving}>Batal</button>
          <button aria-label="Pindahkan ke Trash" type="button" className="residents-button residents-button--danger" onClick={() => void onConfirm()} disabled={saving}>
            {saving ? <span className="inline-spinner" aria-hidden="true" /> : <Trash2 size={17} />}
            {saving ? 'Memindahkan...' : 'Pindahkan'}
          </button>
        </footer>
      </section>
    </div>
  )
}
