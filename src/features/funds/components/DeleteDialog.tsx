import { AlertTriangle, Trash2, X } from 'lucide-react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'

type Props = { entity: 'activity' | 'transaction'; label: string; saving: boolean; onClose: () => void; onConfirm: () => Promise<void> }

export function DeleteDialog({ entity, label, saving, onClose, onConfirm }: Props) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })

  return <div className="funds-dialog-backdrop" data-modal-root role="presentation"><section aria-label="Pindahkan ke Trash?" aria-labelledby={undefined} aria-modal="true" className="funds-dialog funds-dialog--compact" ref={dialogRef} role="alertdialog" tabIndex={-1}><header className="funds-dialog__header"><div><span>Konfirmasi pemindahan</span><h2 id="fund-delete-title">Pindahkan ke data terhapus?</h2></div><button aria-label="Tutup konfirmasi" className="funds-icon-button" disabled={saving} onClick={onClose} type="button"><X size={20} /></button></header><div className="funds-delete-copy"><span><AlertTriangle size={28} /></span><p><strong>{label}</strong> akan disembunyikan dari tampilan aktif. {entity === 'activity' ? 'Transaksi tetap tersimpan untuk audit dan kegiatan dapat dipulihkan.' : 'Saldo kegiatan akan dihitung ulang tanpa transaksi ini.'}</p></div><footer className="funds-dialog__actions"><button className="funds-button funds-button--secondary" disabled={saving} onClick={onClose} type="button">Batal</button><button aria-label="Pindahkan ke Trash" className="funds-button funds-button--danger" disabled={saving} onClick={() => void onConfirm()} type="button">{saving ? 'Memindahkan...' : <><Trash2 size={17} /> Pindahkan</>}</button></footer></section></div>
}
