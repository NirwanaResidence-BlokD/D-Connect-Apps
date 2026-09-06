import { AlertTriangle, Trash2, X } from 'lucide-react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'

type Props = { title: string; saving: boolean; onClose: () => void; onConfirm: () => Promise<void> }

export function AgendaDeleteDialog({ title, saving, onClose, onConfirm }: Props) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })

  return <div className="agenda-dialog-backdrop" data-modal-root role="presentation"><section aria-label="Pindahkan agenda ke Trash?" aria-labelledby={undefined} aria-modal="true" className="agenda-dialog agenda-dialog--compact" ref={dialogRef} role="alertdialog" tabIndex={-1}><header className="agenda-dialog__header"><div><span>Konfirmasi pemindahan</span><h2 id="agenda-delete-title">Pindahkan agenda ke data terhapus?</h2></div><button aria-label="Tutup konfirmasi" className="agenda-icon-button" disabled={saving} onClick={onClose} type="button"><X size={20} /></button></header><div className="agenda-danger-copy"><span><AlertTriangle size={27} /></span><p><strong>{title}</strong> akan disembunyikan dari dashboard dan halaman publik. Notulen serta absensi tetap tersimpan untuk audit dan dapat dipulihkan.</p></div><footer className="agenda-dialog__actions"><button className="agenda-button agenda-button--secondary" disabled={saving} onClick={onClose} type="button">Batal</button><button aria-label="Pindahkan ke Trash" className="agenda-button agenda-button--danger" disabled={saving} onClick={() => void onConfirm()} type="button">{saving ? 'Memindahkan...' : <><Trash2 size={17} /> Pindahkan</>}</button></footer></section></div>
}
