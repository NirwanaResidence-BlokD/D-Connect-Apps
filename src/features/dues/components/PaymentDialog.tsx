import { CustomSelect } from '../../../components/form/CustomSelect'
import { Banknote, Check, Landmark, X } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { WibDateTimeInput } from '../../../components/form/WibDateTimeInput'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { formatWibDateTime, formatWibInputDateTime, parseWibInputDateTime } from '../../../lib/utils'
import {
  buildPaymentPeriodOptions,
  formatCurrency,
  formatPeriod,
} from '../duesDomain'
import type {
  DuesCategory,
  DuesHouseRow,
  DuesPaymentBatchInput,
  DuesPaymentMethod,
  DuesSnapshot,
} from '../types'

type PaymentDialogProps = {
  snapshot: DuesSnapshot
  category: DuesCategory
  row: DuesHouseRow
  selectedPeriod: string
  saving: boolean
  onClose: () => void
  onSubmit: (input: DuesPaymentBatchInput) => Promise<boolean>
}

export function PaymentDialog({
  snapshot,
  category,
  row,
  selectedPeriod,
  saving,
  onClose,
  onSubmit,
}: PaymentDialogProps) {
  const options = useMemo(
    () => buildPaymentPeriodOptions(snapshot, category, row.house.id, selectedPeriod),
    [category, row.house.id, selectedPeriod, snapshot],
  )
  const initialPeriod = options.find((option) => option.period === selectedPeriod && !option.isPaid)
    ?? options.find((option) => !option.isPaid)
  const [periods, setPeriods] = useState<string[]>(initialPeriod ? [initialPeriod.period] : [])
  const [paymentMethod, setPaymentMethod] = useState<DuesPaymentMethod>('cash')
  const [paidAt, setPaidAt] = useState(formatWibInputDateTime())
  const [note, setNote] = useState('')
  const [pendingInput, setPendingInput] = useState<DuesPaymentBatchInput | null>(null)
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })

  const total = options
    .filter((option) => periods.includes(option.period))
    .reduce((sum, option) => sum + option.amount, 0)

  function togglePeriod(period: string) {
    setPeriods((current) => current.includes(period)
      ? current.filter((value) => value !== period)
      : [...current, period].sort())
  }

  function review(event: FormEvent) {
    event.preventDefault()
    if (periods.length === 0) return
    setPendingInput({
      houseId: row.house.id,
      categoryId: category.id,
      periods,
      paidAt: parseWibInputDateTime(paidAt) ?? '',
      paymentMethod,
      note: note.trim() || null,
    })
  }

  async function confirm() {
    if (!pendingInput) return
    const saved = await onSubmit(pendingInput)
    if (saved) onClose()
  }

  return (
    <div className="dues-dialog-backdrop" data-modal-root role="presentation">
      <section
        aria-labelledby="dues-payment-title"
        aria-modal="true"
        className="dues-dialog dues-payment-dialog"
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <header className="dues-dialog__header">
          <div>
            <span>{pendingInput ? 'Konfirmasi pembayaran' : 'Catat pembayaran'}</span>
            <h2 id="dues-payment-title">{pendingInput ? `Tandai ${row.house.houseNumber} lunas?` : `Rumah ${row.house.houseNumber}`}</h2>
            <p>{pendingInput ? 'Periksa periode, nominal, waktu, dan metode sebelum menyimpan.' : `${category.name} · pilih satu atau beberapa periode.`}</p>
          </div>
          <button aria-label="Tutup form pembayaran" className="dues-icon-button" onClick={onClose} type="button">
            <X size={20} />
          </button>
        </header>

        {pendingInput ? (
          <div className="dues-review">
            <div><span>Rumah dan jenis iuran</span><strong>{row.house.houseNumber} · {category.name}</strong></div>
            <div><span>Periode</span><strong>{pendingInput.periods.map(formatPeriod).join(', ')}</strong></div>
            <div><span>Total pembayaran</span><strong>{formatCurrency(total)}</strong></div>
            <div><span>Metode dan waktu</span><strong>{pendingInput.paymentMethod === 'cash' ? 'Tunai ke Korling' : 'Transfer ke Korling'}</strong><small>{formatWibDateTime(pendingInput.paidAt)}</small></div>
            {pendingInput.note ? <div><span>Catatan</span><strong>{pendingInput.note}</strong></div> : null}
            <footer className="dues-dialog__actions">
              <button className="dues-button dues-button--secondary" disabled={saving} onClick={() => setPendingInput(null)} type="button">Kembali mengedit</button>
              <button className="dues-button dues-button--primary" disabled={saving} onClick={() => void confirm()} type="button">
                {saving ? 'Menyimpan...' : 'Ya, simpan pembayaran'}
              </button>
            </footer>
          </div>
        ) : <form onSubmit={review}>
          <fieldset className="dues-fieldset">
            <legend>Periode pembayaran</legend>
            <div className="dues-period-picker">
              {options.map((option) => {
                const checked = periods.includes(option.period)
                return (
                  <label className={`dues-period-option${checked ? ' is-selected' : ''}${option.isPaid ? ' is-paid' : ''}`} key={option.period}>
                    <input
                      checked={checked}
                      disabled={option.isPaid || saving}
                      onChange={() => togglePeriod(option.period)}
                      type="checkbox"
                    />
                    <span className="dues-period-option__check">{option.isPaid || checked ? <Check size={14} /> : null}</span>
                    <span><strong>{option.label}</strong><small>{option.isPaid ? 'Sudah lunas' : formatCurrency(option.amount)}</small></span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <div className="dues-form-grid">
            <label className="dues-field">
              <span>Tanggal dan waktu bayar</span>
              <WibDateTimeInput disabled={saving} label="Tanggal dan waktu bayar" onChange={setPaidAt} required value={paidAt} />
            </label>
            <label className="dues-field">
              <span>Metode pembayaran</span>
              <span className="dues-control"><Landmark size={17} /><CustomSelect disabled={saving} onChange={(event) => setPaymentMethod(event.target.value as DuesPaymentMethod)} value={paymentMethod}><option value="cash">Cash ke Korling</option><option value="transfer">Transfer ke Korling</option></CustomSelect></span>
            </label>
          </div>

          <label className="dues-field">
            <span>Catatan <small>(opsional)</small></span>
            <textarea disabled={saving} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder="Contoh: pembayaran dititipkan melalui pengurus." rows={3} value={note} />
          </label>

          <div className="dues-payment-total">
            <span><Banknote size={18} /> Total {periods.length} periode</span>
            <strong>{formatCurrency(total)}</strong>
            {periods.length > 0 ? <small>{periods.map(formatPeriod).join(', ')}</small> : null}
          </div>

          <footer className="dues-dialog__actions">
            <button className="dues-button dues-button--secondary" disabled={saving} onClick={onClose} type="button">Batal</button>
            <button className="dues-button dues-button--primary" disabled={saving || periods.length === 0} type="submit">
              Tinjau pembayaran
            </button>
          </footer>
        </form>}
      </section>
    </div>
  )
}
