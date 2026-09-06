import { CustomSelect } from '../../../components/form/CustomSelect'
import { ArrowDownRight, ArrowUpRight, Image, X } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { WibDateTimeInput } from '../../../components/form/WibDateTimeInput'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { formatRupiah, formatWibDateTime, formatWibInputDateTime, parseWibInputDateTime } from '../../../lib/utils'
import { MediaPickerDialog } from '../../media/MediaPickerDialog'
import { mediaService } from '../../media/mediaService'
import type { MediaAsset } from '../../media/types'
import { transactionCanBeRecorded } from '../fundsDomain'
import type { FundActivity, FundDirection, FundTransaction, FundTransactionInput } from '../types'

type Props = {
  activities: FundActivity[]
  initialActivityId?: string
  saving: boolean
  transaction: FundTransaction | null
  onClose: () => void
  onSubmit: (input: FundTransactionInput) => Promise<boolean>
}

export function TransactionDialog({ activities, initialActivityId, saving, transaction, onClose, onSubmit }: Props) {
  const [activityId, setActivityId] = useState(transaction?.activityId ?? initialActivityId ?? activities[0]?.id ?? '')
  const [direction, setDirection] = useState<FundDirection>(transaction?.direction ?? 'income')
  const [amount, setAmount] = useState(transaction?.amount.toString() ?? '')
  const [description, setDescription] = useState(transaction?.description ?? '')
  const [publicSourceCategory, setPublicSourceCategory] = useState(transaction?.publicSourceCategory ?? '')
  const [internalNote, setInternalNote] = useState(transaction?.internalNote ?? '')
  const [receiptMediaId, setReceiptMediaId] = useState(transaction?.receiptMediaId ?? '')
  const [receiptMedia, setReceiptMedia] = useState<MediaAsset | null>(null)
  const [isReceiptPublic, setIsReceiptPublic] = useState(transaction?.isReceiptPublic ?? false)
  const [transactionAt, setTransactionAt] = useState(formatWibInputDateTime(transaction?.transactionAt))
  const [reviewing, setReviewing] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })
  const effectiveActivityId = transaction?.activityId ?? activityId
  const activity = activities.find((item) => item.id === effectiveActivityId)
  const hasReceipt = Boolean(receiptMediaId.trim())
  const receiptIsPublic = hasReceipt && isReceiptPublic && Boolean(activity?.isPublic)
  const receiptLabel = receiptMedia?.caption || receiptMedia?.originalFilename || (receiptMediaId ? `ID ${receiptMediaId}` : '')

  useEffect(() => {
    const mediaId = receiptMediaId.trim()
    if (!mediaId) return
    if (receiptMedia?.id === mediaId) return
    let active = true
    void mediaService.loadLibrary()
      .then((assets) => {
        if (active) setReceiptMedia(assets.find((asset) => asset.id === mediaId) ?? null)
      })
      .catch(() => {
        if (active) setReceiptMedia(null)
      })
    return () => { active = false }
  }, [receiptMedia?.id, receiptMediaId])
  const baseBalance = useMemo(() => {
    if (!activity) return 0
    if (!transaction || transaction.activityId !== activity.id) return activity.balance
    return activity.balance - (transaction.direction === 'income' ? transaction.amount : -transaction.amount)
  }, [activity, transaction])

  function buildInput(): FundTransactionInput | null {
    const numericAmount = Number(amount)
    if (!activity) {
      setError('Pilih kegiatan dana.')
      return null
    }
    if (description.trim().length < 3) {
      setError('Deskripsi transaksi minimal 3 karakter.')
      return null
    }
    const balanceActivity = { ...activity, balance: baseBalance }
    if (!transactionCanBeRecorded(balanceActivity, numericAmount, direction)) {
      setError(direction === 'expense' ? 'Saldo kegiatan tidak mencukupi untuk pengeluaran ini.' : 'Nominal transaksi harus lebih dari nol.')
      return null
    }
    return {
      activityId: effectiveActivityId,
      direction,
      amount: numericAmount,
      description: description.trim(),
      publicSourceCategory: publicSourceCategory.trim() || null,
      receiptMediaId: receiptMediaId.trim() || null,
      isReceiptPublic: Boolean(receiptMediaId.trim() && isReceiptPublic),
      internalNote: internalNote.trim() || null,
      transactionAt: parseWibInputDateTime(transactionAt) ?? '',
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

  return (
    <div className="funds-dialog-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="fund-transaction-title" aria-modal="true" className="funds-dialog funds-dialog--transaction" ref={dialogRef} role="dialog" tabIndex={-1}>
        <header className="funds-dialog__header"><div><span>{transaction ? 'Koreksi transaksi' : 'Transaksi baru'}</span><h2 id="fund-transaction-title">{reviewing ? 'Konfirmasi transaksi' : transaction?.description ?? 'Catat pemasukan / pengeluaran'}</h2><p>Nominal dan arah transaksi langsung memengaruhi saldo kegiatan.</p></div><button aria-label="Tutup form transaksi" className="funds-icon-button" disabled={saving} onClick={onClose} type="button"><X size={20} /></button></header>
        {reviewing ? <div className="funds-review"><div><span>Kegiatan</span><strong>{activity?.title}</strong><small>{direction === 'income' ? 'Pemasukan' : 'Pengeluaran'}</small></div><div><span>Nominal</span><strong>{formatRupiah(Number(amount))}</strong><small>{description.trim()}</small></div><div><span>Waktu transaksi</span><strong>{formatWibDateTime(parseWibInputDateTime(transactionAt) ?? transactionAt)}</strong><small>{publicSourceCategory.trim() || 'Tanpa kategori publik'}</small></div><div className="funds-review__receipt"><span>Bukti & visibilitas</span>{hasReceipt ? <div className="funds-review__media">{receiptMedia ? <img alt={receiptMedia.altText || receiptLabel} src={receiptMedia.urls.thumbnail} /> : null}<strong>{receiptLabel || 'Media bukti terlampir'}</strong></div> : <strong>Tanpa media bukti</strong>}<small><b className={`funds-review__status ${receiptIsPublic ? 'is-public' : 'is-internal'}`}>{receiptIsPublic ? 'Publik' : <><span>Khusus pengurus</span><span className="sr-only">Internal</span></>}</b><span>{receiptIsPublic ? 'Bukti dapat tampil di halaman publik karena kegiatan juga publik.' : hasReceipt && isReceiptPublic ? <><span>Bukti ditandai publik, tetapi kegiatan masih khusus pengurus.</span><span className="sr-only">Bukti ditandai publik, tetapi kegiatan masih internal.</span></> : hasReceipt ? 'Bukti hanya tersedia untuk pengurus.' : 'Tidak ada bukti yang akan ditampilkan ke publik.'}</span></small></div><div className="funds-review__note">{direction === 'income' ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}<span>Pastikan arah dan nominal sudah benar. Perubahan penting dicatat ke Riwayat Perubahan.</span></div>{error ? <p className="funds-form-error" role="alert">{error}</p> : null}<footer className="funds-dialog__actions"><button className="funds-button funds-button--secondary" disabled={saving} onClick={() => setReviewing(false)} type="button">Kembali mengedit</button><button className="funds-button funds-button--primary" disabled={saving} onClick={() => void save()} type="button">{saving ? 'Menyimpan...' : transaction ? 'Simpan koreksi' : 'Catat transaksi'}</button></footer></div> : (
          <form onSubmit={review}>
            <div className="funds-form-grid"><label className="funds-field"><span>Kegiatan *</span><CustomSelect aria-describedby={transaction ? 'fund-transaction-activity-lock' : undefined} aria-label="Kegiatan *" disabled={saving || Boolean(transaction)} onChange={(event) => setActivityId(event.target.value)} required value={effectiveActivityId}>{activities.map((item) => <option key={item.id} value={item.id}>{item.title} · {formatRupiah(item.balance)}</option>)}</CustomSelect>{transaction ? <small className="funds-field__hint" id="fund-transaction-activity-lock">Kegiatan asal terkunci saat koreksi. Buat transaksi baru bila dana harus dicatat ke kegiatan lain.</small> : null}</label><label className="funds-field"><span>Arah transaksi *</span><CustomSelect disabled={saving} onChange={(event) => setDirection(event.target.value as FundDirection)} value={direction}><option value="income">Pemasukan</option><option value="expense">Pengeluaran</option></CustomSelect></label></div>
            <div className="funds-form-grid"><label className="funds-field"><span>Nominal *</span><input disabled={saving} min="1" onChange={(event) => setAmount(event.target.value)} required type="number" value={amount} /></label><label className="funds-field"><span>Tanggal dan waktu *</span><WibDateTimeInput disabled={saving} label="Tanggal dan waktu *" onChange={setTransactionAt} required value={transactionAt} /></label></div>
            <label className="funds-field"><span>Deskripsi publik *</span><input disabled={saving} maxLength={240} onChange={(event) => setDescription(event.target.value)} placeholder="Contoh: Donasi Warga atau Konsumsi Rapat" required value={description} /></label>
            <div className="funds-form-grid"><label className="funds-field"><span>Kategori sumber publik</span><input disabled={saving} maxLength={120} onChange={(event) => setPublicSourceCategory(event.target.value)} placeholder="Donasi Warga / Sponsor" value={publicSourceCategory} /></label><div className="funds-field"><span>Bukti transaksi <small>(opsional)</small></span><button className="funds-media-picker-button" disabled={saving} onClick={() => setPickerOpen(true)} type="button"><Image size={17} /> {receiptMediaId ? 'Ganti media bukti' : 'Pilih dari Galeri Media'}</button></div></div>
            <label className="funds-field"><span>Catatan internal</span><textarea disabled={saving} maxLength={800} onChange={(event) => setInternalNote(event.target.value)} rows={3} value={internalNote} /></label>
            <label className="funds-check-option"><input checked={isReceiptPublic} disabled={saving || !receiptMediaId.trim()} onChange={(event) => setIsReceiptPublic(event.target.checked)} type="checkbox" /><span>Tampilkan bukti transaksi ke publik bila media diizinkan.</span></label>
            {error ? <p className="funds-form-error" role="alert">{error}</p> : null}<footer className="funds-dialog__actions"><button className="funds-button funds-button--secondary" disabled={saving} onClick={onClose} type="button">Batal</button><button className="funds-button funds-button--primary" disabled={saving} type="submit">Tinjau transaksi</button></footer>
          </form>
        )}
      </section>
      {pickerOpen ? <MediaPickerDialog bucket="dconnect-public" onClose={() => setPickerOpen(false)} onSelect={(media) => { setReceiptMedia(media); setReceiptMediaId(media?.id ?? ''); if (!media) setIsReceiptPublic(false) }} selectedId={receiptMediaId || null} sourceModule="funds" title="Pilih bukti transaksi" /> : null}
    </div>
  )
}
