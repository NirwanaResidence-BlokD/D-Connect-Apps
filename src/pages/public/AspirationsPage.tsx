import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ImagePlus,
  MessageSquareQuote,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { PublicPageHero } from '../../components/public/PublicPageHero'
import {
  aspirationAge,
  aspirationStatusLabel,
} from '../../features/aspirations/aspirationUtils'
import type { PublicAspirationsService } from '../../features/aspirations/types'
import { usePublicAspirations } from '../../features/aspirations/usePublicAspirations'
import { validateMediaSource } from '../../features/media/mediaPipeline'
import { PublicMediaImage } from '../../features/media/PublicMediaImage'
import '../../features/aspirations/aspirations.css'

const HOUSE_NUMBERS = Array.from({ length: 56 }, (_value, index) => `D${index + 1}`)

export function AspirationsPage({ service }: { service?: PublicAspirationsService }) {
  const [houseNumber, setHouseNumber] = useState('')
  const [content, setContent] = useState('')
  const [website, setWebsite] = useState('')
  const [attachment, setAttachment] = useState<File | null>(null)
  const {
    items,
    sort,
    filter,
    loading,
    error,
    votes,
    workingId,
    submitting,
    setSort,
    setFilter,
    submit,
    vote,
    reload,
  } = usePublicAspirations(service)

  const handleSubmit = async () => {
    const normalized = content.trim()
    if (normalized.length < 10) {
      toast.error('Aspirasi perlu berisi minimal 10 karakter.')
      return
    }
    if (!houseNumber) {
      toast.error('Pilih nomor rumah terlebih dahulu.')
      return
    }
    if (await submit(houseNumber, normalized, website, attachment)) {
      setHouseNumber('')
      setContent('')
      setWebsite('')
      setAttachment(null)
      toast.success('Aspirasi berhasil dikirim.')
    }
  }

  return (
    <>
      <PublicPageHero
        eyebrow="Aspirasi Warga"
        title="Ruang aman untuk menyampaikan hal yang penting."
        description="Pilih nomor rumah agar pengurus dapat menindaklanjuti aspirasi dengan tepat. Nama lengkap tetap hanya terlihat di dashboard pengurus."
      />
      <section className="section page-content-section">
        <div className="container content-grid content-grid--aspiration">
          <aside className="aspiration-form-card">
            <span className="status-pill"><ShieldCheck size={14} /> Privasi terjaga</span>
            <h2>Tulis aspirasi</h2>
            <p className="aspiration-form-intro">Nomor rumah wajib dipilih. Nama kepala keluarga akan dicocokkan otomatis dari data warga dan tidak ditampilkan di halaman publik.</p>
            <label>
              <span>Nomor rumah</span>
              <CustomSelect aria-label="Nomor rumah pelapor" disabled={submitting} onChange={(event) => setHouseNumber(event.target.value)} required value={houseNumber}>
                <option value="">Pilih blok D...</option>
                {HOUSE_NUMBERS.map((number) => <option key={number} value={number}>{number}</option>)}
              </CustomSelect>
            </label>
            <label>
              <span>Isi aspirasi</span>
              <textarea
                disabled={submitting}
                maxLength={5000}
                onChange={(event) => setContent(event.target.value)}
                placeholder="Ceritakan usulan, perhatian, atau kebutuhan lingkungan..."
                value={content}
              />
            </label>
            <label className="aspiration-honeypot" aria-hidden="true">
              <span>Website</span>
              <input autoComplete="off" onChange={(event) => setWebsite(event.target.value)} tabIndex={-1} value={website} />
            </label>
            <div className="aspiration-form-card__actions">
              <label className="button button--soft aspiration-photo-button"><ImagePlus size={17} /> {attachment ? 'Ganti foto' : 'Tambah foto'}<input accept="image/jpeg,image/png,image/webp" disabled={submitting} onChange={(event) => { const file = event.target.files?.[0] ?? null; if (!file) return; try { validateMediaSource(file); setAttachment(file) } catch (fileError) { toast.error(fileError instanceof Error ? fileError.message : 'Foto tidak valid.') } event.target.value = '' }} type="file" /></label>
              <button className="button button--primary" disabled={submitting} onClick={() => void handleSubmit()} type="button">
                {submitting ? 'Mengirim...' : 'Kirim'} <Send size={17} />
              </button>
            </div>
            <small>{content.length}/5000 karakter</small>
            {attachment ? <div className="aspiration-photo-preview"><span>{attachment.name}</span><button disabled={submitting} onClick={() => setAttachment(null)} type="button">Hapus</button></div> : null}
            <div className="aspiration-privacy-note"><ShieldCheck size={16} /> Token acak perangkat hanya dipakai untuk batas kirim dan vote.</div>
          </aside>

          <div className="public-feed">
            <div className="feed-toolbar aspiration-feed-toolbar">
              <div><span>Suara warga</span><h2>Daftar aspirasi</h2></div>
              <div className="aspiration-filters">
                <label><span>Status</span><CustomSelect aria-label="Filter status aspirasi" onChange={(event) => setFilter(event.target.value as typeof filter)} value={filter}><option value="all">Semua</option><option value="new">Baru</option><option value="completed">Selesai</option><option value="closed">Ditutup</option></CustomSelect></label>
                <label><span>Urutan</span><CustomSelect aria-label="Urutkan aspirasi" onChange={(event) => setSort(event.target.value as typeof sort)} value={sort}><option value="latest">Terbaru</option><option value="popular">Prioritas</option></CustomSelect></label>
              </div>
            </div>

            {error ? <div className="aspiration-alert" role="alert"><AlertCircle size={18} /><span>{error}</span><button onClick={reload} type="button"><RefreshCw size={15} /> Muat ulang</button></div> : null}
            {loading ? <div className="aspiration-feed-state" role="status"><span className="aspiration-spinner" /><p>Memuat aspirasi warga...</p></div> : null}
            {!loading && items.length === 0 ? <div className="aspiration-feed-state"><MessageSquareQuote size={34} /><h3>Belum ada aspirasi</h3><p>Aspirasi publik yang sesuai filter akan tampil di sini.</p></div> : null}

            {!loading ? items.map((item) => (
              <article className="public-aspiration-card" key={item.id}>
                <div className="vote-column" aria-label={`Skor aspirasi ${item.voteScore}`}>
                  <button aria-label="Dukung aspirasi" className={votes[item.id] === 1 ? 'is-selected' : ''} disabled={workingId === item.id} onClick={() => void vote(item.id, 1)} type="button"><ArrowUp size={18} /></button>
                  <strong>{item.voteScore}</strong>
                  <button aria-label="Kurangi dukungan" className={votes[item.id] === -1 ? 'is-selected' : ''} disabled={workingId === item.id} onClick={() => void vote(item.id, -1)} type="button"><ArrowDown size={18} /></button>
                </div>
                <div className="aspiration-card-content">
                  <div className="aspiration-card-meta"><span className={`status-pill status-pill--${item.status}`}>{aspirationStatusLabel(item.status)}</span><small>{item.reporterHouseNumber ?? 'Nomor rumah tidak tersedia'} - {aspirationAge(item.createdAt)}</small></div>
                  <p>{item.content}</p>
                  {item.attachmentMediaId ? <PublicMediaImage alt="Lampiran aspirasi warga" className="public-aspiration-attachment" mediaId={item.attachmentMediaId} /> : null}
                  {item.officialResponse ? <blockquote><strong><MessageSquareQuote size={16} /> Tanggapan Pengurus</strong><p>{item.officialResponse}</p></blockquote> : null}
                </div>
              </article>
            )) : null}
          </div>
        </div>
      </section>
    </>
  )
}
