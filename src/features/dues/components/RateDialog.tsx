import { CircleDollarSign, ShieldCheck, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { formatCurrency, formatPeriod, getApplicableRate } from '../duesDomain'
import type { DuesCategory, DuesPeriodRate, DuesRateInput } from '../types'

type RateDialogProps = {
  category: DuesCategory
  period: string
  rates: DuesPeriodRate[]
  saving: boolean
  onClose: () => void
  onSubmit: (input: DuesRateInput) => Promise<boolean>
}

export function RateDialog({ category, period, rates, saving, onClose, onSubmit }: RateDialogProps) {
  const [effectivePeriod, setEffectivePeriod] = useState(period)
  const [amount, setAmount] = useState(String(getApplicableRate(category, rates, period)))
  const [pendingInput, setPendingInput] = useState<DuesRateInput | null>(null)
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })

  function review(event: FormEvent) {
    event.preventDefault()
    const numericAmount = Number(amount)
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return
    setPendingInput({ categoryId: category.id, period: effectivePeriod, amount: numericAmount })
  }

  async function confirm() {
    if (!pendingInput) return
    if (await onSubmit(pendingInput)) onClose()
  }

  return (
    <div className="dues-dialog-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="dues-rate-title" aria-modal="true" className="dues-dialog dues-rate-dialog" ref={dialogRef} role="dialog" tabIndex={-1}>
        <header className="dues-dialog__header">
          <div><span>{pendingInput ? 'Konfirmasi nominal' : 'Pengaturan nominal'}</span><h2 id="dues-rate-title">{pendingInput ? 'Terapkan nominal baru?' : category.name}</h2><p>{pendingInput ? 'Pastikan periode efektif dan nominal sudah benar.' : 'Tentukan nominal yang mulai berlaku pada periode tertentu.'}</p></div>
          <button aria-label="Tutup pengaturan nominal" className="dues-icon-button" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {pendingInput ? <div className="dues-review">
          <div><span>Jenis iuran</span><strong>{category.name}</strong></div>
          <div><span>Mulai periode</span><strong>{formatPeriod(pendingInput.period)}</strong></div>
          <div><span>Nominal per bulan</span><strong>{formatCurrency(pendingInput.amount)}</strong></div>
          <div className="dues-rate-confirmation"><ShieldCheck size={18} /><span>Nominal periode lama dan seluruh histori pembayaran tetap utuh.</span></div>
          <footer className="dues-dialog__actions"><button className="dues-button dues-button--secondary" disabled={saving} onClick={() => setPendingInput(null)} type="button">Kembali mengedit</button><button className="dues-button dues-button--primary" disabled={saving} onClick={() => void confirm()} type="button">{saving ? 'Menerapkan...' : 'Ya, terapkan nominal'}</button></footer>
        </div> : <form onSubmit={review}>
          <div className="dues-form-grid">
            <label className="dues-field"><span>Mulai periode</span><input disabled={saving} min={category.activeFrom.slice(0, 7)} onChange={(event) => setEffectivePeriod(`${event.target.value}-01`)} required type="month" value={effectivePeriod.slice(0, 7)} /></label>
            <label className="dues-field"><span>Nominal per bulan</span><span className="dues-control"><CircleDollarSign size={17} /><input disabled={saving} min="0" onChange={(event) => setAmount(event.target.value)} required step="1000" type="number" value={amount} /></span></label>
          </div>
          <div className="dues-rate-confirmation"><ShieldCheck size={18} /><span>Mulai <strong>{formatPeriod(effectivePeriod)}</strong>, nominal menjadi <strong>{formatCurrency(Number(amount) || 0)}</strong>. Pembayaran dan nominal periode lama tetap utuh.</span></div>
          <footer className="dues-dialog__actions"><button className="dues-button dues-button--secondary" disabled={saving} onClick={onClose} type="button">Batal</button><button className="dues-button dues-button--primary" disabled={saving || Number(amount) <= 0} type="submit">Tinjau nominal</button></footer>
        </form>}
      </section>
    </div>
  )
}
