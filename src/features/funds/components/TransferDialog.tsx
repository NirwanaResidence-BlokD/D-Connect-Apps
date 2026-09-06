import { CustomSelect } from '../../../components/form/CustomSelect'
import { ArrowRightLeft, Landmark, X } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { WibDateTimeInput } from '../../../components/form/WibDateTimeInput'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { formatRupiah, formatWibInputDateTime, parseWibInputDateTime } from '../../../lib/utils'
import type { FundActivity, FundTransferInput } from '../types'

type Props = {
  activities: FundActivity[]
  saving: boolean
  onClose: () => void
  onSubmit: (input: FundTransferInput) => Promise<boolean>
}

const GENERAL_PUBLIC_DESTINATION = 'general_public'

function activityDestination(activityId: string) {
  return `activity:${activityId}`
}

export function TransferDialog({ activities, saving, onClose, onSubmit }: Props) {
  const sources = useMemo(
    () => activities.filter((activity) => activity.kind === 'activity' && activity.balance > 0),
    [activities],
  )
  const [sourceActivityId, setSourceActivityId] = useState(sources[0]?.id ?? '')
  const firstActivityDestination = activities.find(
    (activity) => activity.kind === 'activity' && activity.id !== sourceActivityId,
  )
  const [destinationValue, setDestinationValue] = useState(
    firstActivityDestination ? activityDestination(firstActivityDestination.id) : GENERAL_PUBLIC_DESTINATION,
  )
  const [amount, setAmount] = useState('')
  const [transactionAt, setTransactionAt] = useState(formatWibInputDateTime())
  const [note, setNote] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })
  const source = activities.find((item) => item.id === sourceActivityId && item.kind === 'activity')
  const destinationActivityId = destinationValue.startsWith('activity:')
    ? destinationValue.slice('activity:'.length)
    : null
  const destination = destinationActivityId
    ? activities.find((item) => item.id === destinationActivityId && item.kind === 'activity')
    : null
  const destinationLabel = destinationValue === GENERAL_PUBLIC_DESTINATION
    ? 'Kas Umum Publik'
    : destination?.title

  function buildInput(): FundTransferInput | null {
    const numericAmount = Number(amount)
    if (!source) {
      setError('Pilih kegiatan asal yang memiliki saldo.')
      return null
    }
    if (destinationValue !== GENERAL_PUBLIC_DESTINATION && (!destination || source.id === destination.id)) {
      setError('Pilih kegiatan tujuan yang berbeda atau Kas Umum Publik.')
      return null
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Nominal transfer harus lebih dari nol.')
      return null
    }
    if (numericAmount > source.balance) {
      setError('Saldo kegiatan asal tidak mencukupi.')
      return null
    }
    return {
      sourceActivityId,
      destination: destinationValue === GENERAL_PUBLIC_DESTINATION
        ? { kind: 'general_public' }
        : { kind: 'activity', activityId: destination!.id },
      amount: numericAmount,
      transactionAt: parseWibInputDateTime(transactionAt) ?? '',
      note: note.trim() || null,
    }
  }

  function review(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (buildInput()) setReviewing(true)
  }

  async function save() {
    const input = buildInput()
    if (input && await onSubmit(input)) onClose()
  }

  function selectSource(value: string) {
    setSourceActivityId(value)
    if (destinationValue === activityDestination(value)) {
      const alternate = activities.find((activity) => activity.kind === 'activity' && activity.id !== value)
      setDestinationValue(alternate ? activityDestination(alternate.id) : GENERAL_PUBLIC_DESTINATION)
    }
  }

  return (
    <div className="funds-dialog-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="fund-transfer-title" aria-modal="true" className="funds-dialog funds-dialog--compact" ref={dialogRef} role="dialog" tabIndex={-1}>
        <header className="funds-dialog__header">
          <div>
            <span>Transfer saldo atomik</span>
            <h2 id="fund-transfer-title">{reviewing ? 'Konfirmasi pemindahan saldo' : 'Pindahkan saldo kegiatan'}</h2>
            <p>Pindahkan saldo ke kegiatan lain atau ke kas bersama yang selalu tampil transparan kepada publik.</p>
          </div>
          <button aria-label="Tutup form transfer" className="funds-icon-button" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>

        {reviewing ? (
          <div className="funds-review">
            <div><span>Dari</span><strong>{source?.title}</strong><small>Saldo {formatRupiah(source?.balance ?? 0)}</small></div>
            <div><span>Ke</span><strong>{destinationLabel}</strong><small>Menerima {formatRupiah(Number(amount))}</small></div>
            {destinationValue === GENERAL_PUBLIC_DESTINATION ? (
              <div className="funds-review__note"><Landmark size={18} /><span>Kas Umum Publik dibuat atau diambil oleh database secara aman dan selalu dapat dilihat warga.</span></div>
            ) : null}
            <div className="funds-review__note"><ArrowRightLeft size={18} /><span>Kedua transaksi berhasil bersama atau dibatalkan bersama, sehingga saldo tidak dapat terpotong setengah jalan.</span></div>
            {error ? <p className="funds-form-error" role="alert">{error}</p> : null}
            <footer className="funds-dialog__actions">
              <button className="funds-button funds-button--secondary" disabled={saving} onClick={() => setReviewing(false)} type="button">Kembali</button>
              <button className="funds-button funds-button--primary" disabled={saving} onClick={() => void save()} type="button">{saving ? 'Memindahkan...' : 'Ya, pindahkan saldo'}</button>
            </footer>
          </div>
        ) : (
          <form onSubmit={review}>
            <label className="funds-field">
              <span>Kegiatan asal *</span>
              <CustomSelect disabled={saving} onChange={(event) => selectSource(event.target.value)} value={sourceActivityId}>
                {sources.map((item) => <option key={item.id} value={item.id}>{item.title} - {formatRupiah(item.balance)}</option>)}
              </CustomSelect>
              <small>Hanya kegiatan dengan saldo positif yang dapat dipindahkan.</small>
            </label>
            <label className="funds-field">
              <span>Tujuan saldo *</span>
              <CustomSelect disabled={saving} onChange={(event) => setDestinationValue(event.target.value)} value={destinationValue}>
                <option value={GENERAL_PUBLIC_DESTINATION}>Kas Umum Publik - transparan untuk kebutuhan bersama</option>
                {activities
                  .filter((item) => item.kind === 'activity' && item.id !== sourceActivityId)
                  .map((item) => <option key={item.id} value={activityDestination(item.id)}>{item.title}</option>)}
              </CustomSelect>
            </label>
            <div className="funds-form-grid">
              <label className="funds-field"><span>Nominal *</span><input disabled={saving} max={source?.balance} min="1" onChange={(event) => setAmount(event.target.value)} required type="number" value={amount} /></label>
              <label className="funds-field"><span>Waktu transaksi *</span><WibDateTimeInput disabled={saving} label="Waktu transaksi *" onChange={setTransactionAt} required value={transactionAt} /></label>
            </div>
            <label className="funds-field"><span>Catatan internal</span><textarea disabled={saving} maxLength={500} onChange={(event) => setNote(event.target.value)} rows={3} value={note} /></label>
            {error ? <p className="funds-form-error" role="alert">{error}</p> : null}
            <footer className="funds-dialog__actions">
              <button className="funds-button funds-button--secondary" disabled={saving} onClick={onClose} type="button">Batal</button>
              <button className="funds-button funds-button--primary" disabled={saving || sources.length === 0} type="submit">Tinjau transfer</button>
            </footer>
          </form>
        )}
      </section>
    </div>
  )
}
