import { CalendarDays, Eye, EyeOff, Image, Landmark, WalletCards, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { formatRupiah } from '../../../lib/utils'
import { MediaPickerDialog } from '../../media/MediaPickerDialog'
import { normalizePaymentOverride, parseOptionalAmount, slugifyFundTitle } from '../fundsDomain'
import type { FundActivity, FundActivityInput } from '../types'

type Props = {
  activity: FundActivity | null
  saving: boolean
  onClose: () => void
  onSubmit: (input: FundActivityInput) => Promise<boolean>
}

export function ActivityDialog({ activity, saving, onClose, onSubmit }: Props) {
  const payment = activity?.paymentConfigOverride
  const [title, setTitle] = useState(activity?.title ?? '')
  const [slug, setSlug] = useState(activity?.slug ?? '')
  const [slugEdited, setSlugEdited] = useState(Boolean(activity))
  const [description, setDescription] = useState(activity?.description ?? '')
  const [targetAmount, setTargetAmount] = useState(activity?.targetAmount?.toString() ?? '')
  const [deadline, setDeadline] = useState(activity?.deadline ?? '')
  const [noDeadline, setNoDeadline] = useState(!activity?.deadline)
  const [isPublic, setIsPublic] = useState(activity?.isPublic ?? true)
  const [qrisMediaId, setQrisMediaId] = useState(payment?.qris_media_id ?? '')
  const [danaNumber, setDanaNumber] = useState(payment?.dana?.number ?? '')
  const [danaName, setDanaName] = useState(payment?.dana?.name ?? '')
  const [bank, setBank] = useState(payment?.bank_va?.bank_name ?? '')
  const [accountNumber, setAccountNumber] = useState(payment?.bank_va?.account_number ?? '')
  const [accountName, setAccountName] = useState(payment?.bank_va?.account_name ?? '')
  const [reviewing, setReviewing] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })

  function buildInput(): FundActivityInput | null {
    const normalizedSlug = slugifyFundTitle(slug || title)
    if (title.trim().length < 3) {
      setError('Nama kegiatan minimal 3 karakter.')
      return null
    }
    if (!normalizedSlug) {
      setError('Tautan URL kegiatan belum valid.')
      return null
    }
    if (targetAmount.trim() && parseOptionalAmount(targetAmount) === null) {
      setError('Target dana harus lebih dari nol.')
      return null
    }
    if (!noDeadline && !deadline) {
      setError('Pilih tanggal batas waktu atau aktifkan Tanpa batas waktu.')
      return null
    }
    return {
      title: title.trim(),
      slug: normalizedSlug,
      description: description.trim(),
      targetAmount: parseOptionalAmount(targetAmount),
      deadline: noDeadline ? null : deadline || null,
      paymentConfigOverride: normalizePaymentOverride({
        qris_media_id: qrisMediaId,
        dana: { number: danaNumber, name: danaName },
        bank_va: { bank_name: bank, account_number: accountNumber, account_name: accountName },
      }),
      isPublic,
    }
  }

  function review(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const input = buildInput()
    if (!input) return
    setSlug(input.slug)
    setReviewing(true)
  }

  async function save() {
    const input = buildInput()
    if (!input) return
    if (await onSubmit(input)) onClose()
  }

  return (
    <div className="funds-dialog-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="fund-activity-title" aria-modal="true" className="funds-dialog" ref={dialogRef} role="dialog" tabIndex={-1}>
        <header className="funds-dialog__header">
          <div><span>{activity ? 'Ubah kantong dana' : 'Kegiatan baru'}</span><h2 id="fund-activity-title">{reviewing ? 'Periksa sebelum menyimpan' : activity?.title ?? 'Tambah kegiatan dana'}</h2><p>Saldo kegiatan dihitung otomatis dari transaksi aktif.</p></div>
          <button aria-label="Tutup form kegiatan" className="funds-icon-button" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>

        {reviewing ? (
          <div className="funds-review">
            <div><span>Nama kegiatan</span><strong>{title.trim()}</strong><small>/{slug}</small></div>
            <div><span>Target & tenggat</span><strong>{parseOptionalAmount(targetAmount) ? formatRupiah(parseOptionalAmount(targetAmount) ?? 0) : 'Tanpa target'}</strong><small>{noDeadline ? 'Tanpa batas waktu' : deadline || 'Batas waktu belum diisi'}</small></div>
            <div><span>Visibilitas</span><strong>{isPublic ? 'Tampil ke publik' : 'Khusus pengurus'}</strong><small>{description.trim() || 'Tanpa deskripsi'}</small></div>
            <div><span>Metode pembayaran</span><strong>{qrisMediaId ? <>QRIS khusus kegiatan aktif<span className="sr-only"> QRIS override aktif</span></> : 'Mengikuti QRIS bawaan'}</strong><small>DANA dan Bank/VA mengikuti isian khusus bila tersedia.</small></div>
            <div className="funds-review__note"><WalletCards size={18} /><span>Setelah disimpan, pemasukan dan pengeluaran dapat dicatat pada kegiatan ini.</span></div>
            {error ? <p className="funds-form-error" role="alert">{error}</p> : null}
            <footer className="funds-dialog__actions"><button className="funds-button funds-button--secondary" disabled={saving} onClick={() => setReviewing(false)} type="button">Kembali mengedit</button><button className="funds-button funds-button--primary" disabled={saving} onClick={() => void save()} type="button">{saving ? 'Menyimpan...' : activity ? 'Simpan perubahan' : 'Buat kegiatan'}</button></footer>
          </div>
        ) : (
          <form onSubmit={review}>
            <div className="funds-form-grid">
              <label className="funds-field"><span>Nama kegiatan *</span><input autoFocus disabled={saving} maxLength={120} onChange={(event) => { const value = event.target.value; setTitle(value); if (!slugEdited) setSlug(slugifyFundTitle(value)) }} required value={title} /></label>
              <label className="funds-field"><span>Tautan URL *</span><input aria-label="Slug URL *" disabled={saving} maxLength={140} onChange={(event) => { setSlugEdited(true); setSlug(slugifyFundTitle(event.target.value)) }} required value={slug} /></label>
            </div>
            <label className="funds-field"><span>Deskripsi</span><textarea disabled={saving} maxLength={1200} onChange={(event) => setDescription(event.target.value)} rows={3} value={description} /></label>
            <div className="funds-form-grid">
              <label className="funds-field"><span>Target dana <small>(opsional)</small></span><span className="funds-control"><Landmark size={17} /><input disabled={saving} min="1" onChange={(event) => setTargetAmount(event.target.value)} placeholder="9000000" type="number" value={targetAmount} /></span></label>
              <div className="funds-field funds-deadline-field"><div className="funds-field__label-row"><span>Batas waktu <small>(opsional)</small></span><label className="funds-toggle"><input aria-label="Tanpa batas waktu" checked={noDeadline} disabled={saving} onChange={(event) => { const checked = event.target.checked; setNoDeadline(checked); if (checked) setDeadline('') }} type="checkbox" /><span className="funds-toggle__track" aria-hidden="true"><span /></span><span>Tanpa batas waktu</span></label></div><span className={`funds-control${noDeadline ? ' is-disabled' : ''}`}><CalendarDays size={17} /><input aria-label="Tanggal batas waktu" disabled={saving || noDeadline} onChange={(event) => setDeadline(event.target.value)} required={!noDeadline} type="date" value={deadline} /></span></div>
            </div>
            <label className="funds-visibility-option"><input checked={isPublic} disabled={saving} onChange={(event) => setIsPublic(event.target.checked)} type="checkbox" /><span>{isPublic ? <Eye size={18} /> : <EyeOff size={18} />}<strong>{isPublic ? 'Tampil ke publik' : <>Khusus pengurus<span className="sr-only"> (internal)</span></>}</strong><small>Identitas penyumbang tetap tidak pernah ditampilkan.</small></span></label>
            <fieldset className="funds-fieldset"><legend>Metode pembayaran khusus <small>(opsional)</small></legend><div className="funds-field"><span>QRIS kegiatan</span><button aria-label={qrisMediaId ? 'Ganti QRIS kegiatan' : 'Pilih QRIS dari Media Library'} className="funds-media-picker-button" disabled={saving} onClick={() => setPickerOpen(true)} type="button"><Image size={17} /> {qrisMediaId ? 'Ganti QRIS kegiatan' : 'Pilih QRIS dari Galeri Media'}</button><small>Jika kosong, halaman publik menggunakan QRIS bawaan dari Pengaturan Sistem.</small></div><div className="funds-form-grid"><label className="funds-field"><span>Nomor DANA</span><input disabled={saving} onChange={(event) => setDanaNumber(event.target.value)} value={danaNumber} /></label><label className="funds-field"><span>Nama pemilik DANA</span><input disabled={saving} onChange={(event) => setDanaName(event.target.value)} value={danaName} /></label><label className="funds-field"><span>Bank</span><input disabled={saving} onChange={(event) => setBank(event.target.value)} value={bank} /></label><label className="funds-field"><span>Nomor rekening / VA</span><input disabled={saving} onChange={(event) => setAccountNumber(event.target.value)} value={accountNumber} /></label></div><label className="funds-field"><span>Nama pemilik rekening</span><input disabled={saving} onChange={(event) => setAccountName(event.target.value)} value={accountName} /></label></fieldset>
            {error ? <p className="funds-form-error" role="alert">{error}</p> : null}
            <footer className="funds-dialog__actions"><button className="funds-button funds-button--secondary" disabled={saving} onClick={onClose} type="button">Batal</button><button className="funds-button funds-button--primary" disabled={saving} type="submit">Tinjau kegiatan</button></footer>
          </form>
        )}
      </section>
      {pickerOpen ? <MediaPickerDialog bucket="dconnect-public" onClose={() => setPickerOpen(false)} onSelect={(media) => setQrisMediaId(media?.id ?? '')} selectedId={qrisMediaId || null} sourceModule="funds" title="Pilih QRIS kegiatan" /> : null}
    </div>
  )
}
