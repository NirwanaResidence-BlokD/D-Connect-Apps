import { CustomSelect } from '../../../components/form/CustomSelect'
import { CheckCircle2, Landmark, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { WibDateTimeInput } from '../../../components/form/WibDateTimeInput'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { formatWibInputDateTime, parseWibInputDateTime } from '../../../lib/utils'
import { formatCurrency, formatPeriod } from '../duesDomain'
import type { DuesBulkPaymentInput, DuesCategory, DuesPaymentMethod } from '../types'

type BulkPaymentDialogProps = {
  category: DuesCategory
  expectedAmount: number
  houseIds: string[]
  houseNumbers: string[]
  period: string
  saving: boolean
  onClose: () => void
  onSubmit: (input: DuesBulkPaymentInput) => Promise<boolean>
}

export function BulkPaymentDialog({
  category,
  expectedAmount,
  houseIds,
  houseNumbers,
  period,
  saving,
  onClose,
  onSubmit,
}: BulkPaymentDialogProps) {
  const [paymentMethod, setPaymentMethod] = useState<DuesPaymentMethod>('cash')
  const [paidAt, setPaidAt] = useState(formatWibInputDateTime())
  const [note, setNote] = useState('')
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })

  async function submit(event: FormEvent) {
    event.preventDefault()
    const saved = await onSubmit({
      houseIds,
      categoryId: category.id,
      period,
      paidAt: parseWibInputDateTime(paidAt) ?? '',
      paymentMethod,
      note: note.trim() || null,
    })
    if (saved) onClose()
  }

  return (
    <div className="dues-dialog-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="dues-bulk-payment-title" aria-modal="true" className="dues-dialog dues-bulk-payment-dialog" ref={dialogRef} role="alertdialog" tabIndex={-1}>
        <header className="dues-dialog__header">
          <div>
            <span>Konfirmasi pembayaran massal</span>
            <h2 id="dues-bulk-payment-title">Tandai {houseIds.length} rumah lunas?</h2>
            <p>{category.name} untuk {formatPeriod(period)} akan dicatat dalam satu transaksi atomik.</p>
          </div>
          <button aria-label="Tutup konfirmasi pembayaran massal" className="dues-icon-button" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>

        <form onSubmit={submit}>
          <div className="dues-bulk-summary">
            <CheckCircle2 size={20} />
            <div><strong>{houseNumbers.join(', ')}</strong><span>{houseIds.length} rumah x {formatCurrency(expectedAmount)} = {formatCurrency(houseIds.length * expectedAmount)}</span></div>
          </div>
          <div className="dues-form-grid">
            <label className="dues-field"><span>Tanggal dan waktu bayar</span><WibDateTimeInput disabled={saving} label="Tanggal dan waktu bayar" onChange={setPaidAt} required value={paidAt} /></label>
            <label className="dues-field"><span>Metode pembayaran</span><span className="dues-control"><Landmark size={17} /><CustomSelect aria-label="Metode pembayaran massal" disabled={saving} onChange={(event) => setPaymentMethod(event.target.value as DuesPaymentMethod)} value={paymentMethod}><option value="cash">Cash ke Korling</option><option value="transfer">Transfer ke Korling</option></CustomSelect></span></label>
          </div>
          <label className="dues-field"><span>Catatan bersama <small>(opsional)</small></span><textarea disabled={saving} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder="Catatan diterapkan ke seluruh pembayaran terpilih." rows={3} value={note} /></label>
          <footer className="dues-dialog__actions"><button className="dues-button dues-button--secondary" disabled={saving} onClick={onClose} type="button">Batal</button><button className="dues-button dues-button--primary" disabled={saving} type="submit">{saving ? 'Memproses...' : `Ya, tandai ${houseIds.length} rumah lunas`}</button></footer>
        </form>
      </section>
    </div>
  )
}
