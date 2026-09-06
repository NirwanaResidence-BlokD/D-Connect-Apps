import { CustomSelect } from '../../../components/form/CustomSelect'
import { WibDateTimeInput } from '../../../components/form/WibDateTimeInput'
import { CalendarClock, Eye, EyeOff, MapPin, Repeat2, UserRound, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { formatWibDateTime, formatWibInputDateTime, parseWibInputDateTime } from '../../../lib/utils'
import { slugifyAgenda } from '../agendaDomain'
import type { AgendaInput, AgendaRecord, AgendaRecurrence } from '../types'

type Props = {
  agenda: AgendaRecord | null
  saving: boolean
  onClose: () => void
  onSubmit: (input: AgendaInput) => Promise<boolean>
}

function formatDateTime(value: string) {
  return formatWibDateTime(value, { dateStyle: 'full', timeStyle: 'short' })
}

export function AgendaDialog({ agenda, saving, onClose, onSubmit }: Props) {
  const [category, setCategory] = useState(agenda?.category ?? 'RAPAT')
  const [title, setTitle] = useState(agenda?.title ?? '')
  const [slug, setSlug] = useState(agenda?.slug ?? '')
  const [slugEdited, setSlugEdited] = useState(Boolean(agenda))
  const [description, setDescription] = useState(agenda?.description ?? '')
  const [location, setLocation] = useState(agenda?.location ?? '')
  const [personInCharge, setPersonInCharge] = useState(agenda?.personInCharge ?? '')
  const [startAt, setStartAt] = useState(formatWibInputDateTime(agenda?.startAt, 24))
  const [endAt, setEndAt] = useState(formatWibInputDateTime(agenda?.endAt, 26))
  const [isPublic, setIsPublic] = useState(agenda?.isPublic ?? true)
  const [recurring, setRecurring] = useState(Boolean(agenda?.recurrence))
  const [frequency, setFrequency] = useState<AgendaRecurrence['frequency']>(agenda?.recurrence?.frequency ?? 'monthly')
  const [interval, setInterval] = useState(String(agenda?.recurrence?.interval ?? 1))
  const [until, setUntil] = useState(agenda?.recurrence?.until ?? '')
  const [reviewing, setReviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose, closeDisabled: saving })

  function buildInput(): AgendaInput | null {
    const normalizedSlug = slugifyAgenda(slug || title)
    const recurrenceInterval = Number(interval)
    if (!category.trim()) return setError('Kategori agenda wajib diisi.'), null
    if (title.trim().length < 3) return setError('Judul agenda minimal 3 karakter.'), null
    if (!normalizedSlug) return setError('Tautan URL agenda belum valid.'), null
    if (!location.trim() || !personInCharge.trim()) return setError('Lokasi dan penanggung jawab wajib diisi.'), null
    const parsedStartAt = parseWibInputDateTime(startAt)
    const parsedEndAt = parseWibInputDateTime(endAt)
    if (!parsedStartAt || !parsedEndAt || new Date(parsedEndAt).getTime() <= new Date(parsedStartAt).getTime()) {
      return setError('Waktu selesai harus setelah waktu mulai.'), null
    }
    if (recurring && (!Number.isInteger(recurrenceInterval) || recurrenceInterval < 1 || recurrenceInterval > 12)) {
      return setError('Interval agenda berulang harus antara 1 sampai 12.'), null
    }
    if (recurring && (!until || until < startAt.slice(0, 10))) {
      return setError('Agenda berulang membutuhkan tanggal akhir yang tidak lebih awal dari waktu mulai.'), null
    }
    return {
      category: category.trim(),
      title: title.trim(),
      slug: normalizedSlug,
      description: description.trim(),
      location: location.trim(),
      personInCharge: personInCharge.trim(),
      startAt: parsedStartAt,
      endAt: parsedEndAt,
      recurrence: recurring ? { frequency, interval: recurrenceInterval, ...(until ? { until } : {}) } : null,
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
    if (input && await onSubmit(input)) onClose()
  }

  return (
    <div className="agenda-dialog-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="agenda-form-title" aria-modal="true" className="agenda-dialog" ref={dialogRef} role="dialog" tabIndex={-1}>
        <header className="agenda-dialog__header">
          <div><span>{agenda ? 'Ubah agenda' : 'Agenda baru'}</span><h2 id="agenda-form-title">{reviewing ? 'Periksa sebelum menyimpan' : agenda?.title ?? 'Tambah agenda warga'}</h2><p>Kode referensi dibuat otomatis berdasarkan kategori dan tanggal.</p></div>
          <button aria-label="Tutup form agenda" className="agenda-icon-button" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>

        {reviewing ? (
          <div className="agenda-review">
            <div><span>Agenda</span><strong>{title.trim()}</strong><small>{category.trim().toUpperCase()} · /agenda/{slug}</small></div>
            <div><span>Waktu</span><strong>{formatDateTime(parseWibInputDateTime(startAt) ?? startAt)}</strong><small>Selesai {formatDateTime(parseWibInputDateTime(endAt) ?? endAt)}</small></div>
            <div><span>Lokasi dan PIC</span><strong>{location.trim()}</strong><small>{personInCharge.trim()}</small></div>
            <div><span>Publikasi</span><strong>{isPublic ? 'Tampil ke publik' : 'Khusus pengurus'}</strong><small>{recurring ? `Berulang setiap ${interval} ${frequency === 'weekly' ? 'minggu' : 'bulan'}` : 'Tidak berulang'}</small></div>
            <p className="agenda-review__note"><CalendarClock size={18} /> Pastikan waktu sudah benar. Status akan berubah otomatis menjadi Akan Datang, Berlangsung, lalu Selesai.</p>
            {error ? <p className="agenda-form-error" role="alert">{error}</p> : null}
            <footer className="agenda-dialog__actions"><button className="agenda-button agenda-button--secondary" disabled={saving} onClick={() => setReviewing(false)} type="button">Kembali mengedit</button><button className="agenda-button agenda-button--primary" disabled={saving} onClick={() => void save()} type="button">{saving ? 'Menyimpan...' : agenda ? 'Simpan perubahan' : 'Buat agenda'}</button></footer>
          </div>
        ) : (
          <form onSubmit={review}>
            <div className="agenda-form-grid agenda-form-grid--three">
              <label className="agenda-field"><span>Kategori *</span><input data-dialog-initial-focus disabled={saving} maxLength={24} onChange={(event) => setCategory(event.target.value.toUpperCase())} placeholder="RAPAT" required value={category} /></label>
              <label className="agenda-field agenda-field--wide"><span>Judul agenda *</span><input disabled={saving} maxLength={140} onChange={(event) => { const value = event.target.value; setTitle(value); if (!slugEdited) setSlug(slugifyAgenda(value)) }} required value={title} /></label>
            </div>
            <label className="agenda-field"><span>Tautan URL *</span><input aria-label="Slug URL *" disabled={saving} maxLength={160} onChange={(event) => { setSlugEdited(true); setSlug(slugifyAgenda(event.target.value)) }} required value={slug} /></label>
            <label className="agenda-field"><span>Deskripsi</span><textarea disabled={saving} maxLength={1800} onChange={(event) => setDescription(event.target.value)} rows={3} value={description} /></label>
            <div className="agenda-form-grid">
              <label className="agenda-field"><span>Lokasi *</span><span className="agenda-control"><MapPin size={17} /><input disabled={saving} maxLength={160} onChange={(event) => setLocation(event.target.value)} required value={location} /></span></label>
              <label className="agenda-field"><span>Penanggung jawab *</span><span className="agenda-control"><UserRound size={17} /><input disabled={saving} maxLength={140} onChange={(event) => setPersonInCharge(event.target.value)} required value={personInCharge} /></span></label>
            </div>
            <div className="agenda-form-grid">
              <label className="agenda-field"><span>Mulai *</span><WibDateTimeInput disabled={saving} label="Mulai *" onChange={setStartAt} required value={startAt} /></label>
              <label className="agenda-field"><span>Selesai *</span><WibDateTimeInput disabled={saving} label="Selesai *" onChange={setEndAt} required value={endAt} /></label>
            </div>
            <label className="agenda-option"><input checked={isPublic} disabled={saving} onChange={(event) => setIsPublic(event.target.checked)} type="checkbox" /><span>{isPublic ? <Eye size={18} /> : <EyeOff size={18} />}<strong>{isPublic ? 'Tampilkan agenda ke publik' : 'Agenda internal pengurus'}</strong><small>Detail rumah dan nama warga tidak ikut dipublikasikan.</small></span></label>
            <fieldset className="agenda-fieldset"><legend><Repeat2 size={16} /> Agenda berulang</legend><label className="agenda-check"><input checked={recurring} disabled={saving} onChange={(event) => setRecurring(event.target.checked)} type="checkbox" /> Aktifkan konfigurasi berulang</label>{recurring ? <><div className="agenda-form-grid agenda-form-grid--three"><label className="agenda-field"><span>Frekuensi</span><CustomSelect disabled={saving} onChange={(event) => setFrequency(event.target.value as AgendaRecurrence['frequency'])} value={frequency}><option value="weekly">Mingguan</option><option value="monthly">Bulanan</option></CustomSelect></label><label className="agenda-field"><span>Setiap</span><input disabled={saving} max="12" min="1" onChange={(event) => setInterval(event.target.value)} type="number" value={interval} /></label><label className="agenda-field"><span>Sampai *</span><input disabled={saving} min={startAt.slice(0, 10)} onChange={(event) => setUntil(event.target.value)} required type="date" value={until} /></label></div><small>Sistem membuat setiap kejadian sebagai agenda nyata agar absensi, notulen, QR, dan galeri dapat dikelola terpisah.</small></> : null}</fieldset>
            {error ? <p className="agenda-form-error" role="alert">{error}</p> : null}
            <footer className="agenda-dialog__actions"><button className="agenda-button agenda-button--secondary" disabled={saving} onClick={onClose} type="button">Batal</button><button className="agenda-button agenda-button--primary" disabled={saving} type="submit">Tinjau agenda</button></footer>
          </form>
        )}
      </section>
    </div>
  )
}
