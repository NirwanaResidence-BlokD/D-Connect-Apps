import { useEffect, useMemo, useState } from 'react'
import {
  Archive,
  ArrowRight,
  CalendarDays,
  Clock3,
  Images,
  MapPin,
  RefreshCw,
  Share2,
  Users,
} from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PublicPageHero } from '../../components/public/PublicPageHero'
import { usePageMeta } from '../../components/public/pageMeta'
import '../../features/agenda/agenda-public.css'
import type {
  PublicAgenda,
  PublicAgendaStatus,
} from '../../features/agenda/publicAgendaService'
import { usePublicAgenda } from '../../features/agenda/usePublicAgenda'
import { NotFoundPage } from './NotFoundPage'
import { formatWibDateTime } from '../../lib/utils'

function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(interval)
  }, [])
  return now
}

function getAgendaStatus(agenda: PublicAgenda, now: number): PublicAgendaStatus {
  if (now < new Date(agenda.startAt).getTime()) return 'upcoming'
  if (now <= new Date(agenda.endAt).getTime()) return 'ongoing'
  return 'completed'
}

function statusLabel(status: PublicAgendaStatus) {
  if (status === 'ongoing') return 'Sedang berlangsung'
  if (status === 'completed') return 'Selesai'
  return 'Akan datang'
}

function countdownLabel(agenda: PublicAgenda, now: number) {
  const status = getAgendaStatus(agenda, now)
  if (status === 'completed') return 'Kegiatan telah selesai'
  const target = status === 'upcoming'
    ? new Date(agenda.startAt).getTime()
    : new Date(agenda.endAt).getTime()
  const remaining = Math.max(0, target - now)
  const totalSeconds = Math.floor(remaining / 1_000)
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60
  const prefix = status === 'upcoming' ? 'Dimulai dalam' : 'Berakhir dalam'

  if (days > 0) return `${prefix} ${days} hari ${hours} jam`
  if (hours > 0) return `${prefix} ${hours} jam ${minutes} menit`
  return `${prefix} ${minutes} menit ${seconds} detik`
}

function dateParts(value: string) {
  const parts = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).formatToParts(new Date(value))
  return {
    day: parts.find((part) => part.type === 'day')?.value ?? '',
    month: (parts.find((part) => part.type === 'month')?.value ?? '').replace('.', '').toUpperCase(),
    year: parts.find((part) => part.type === 'year')?.value ?? '',
  }
}

function scheduleLabel(agenda: PublicAgenda) {
  return `${formatWibDateTime(agenda.startAt)} - ${formatWibDateTime(agenda.endAt)}`
}

function AgendaState({
  state,
  archive,
  error,
  onRetry,
}: {
  state: 'loading' | 'error' | 'empty'
  archive: boolean
  error?: string | null
  onRetry?: () => void
}) {
  if (state === 'loading') {
    return (
      <div className="agenda-public-state" role="status" aria-live="polite">
        <span className="agenda-public-loader" aria-hidden="true" />
        <p>Memuat agenda warga...</p>
      </div>
    )
  }

  return (
    <div className="agenda-public-state" role={state === 'error' ? 'alert' : 'status'}>
      {state === 'error' ? <RefreshCw size={36} /> : <CalendarDays size={40} />}
      <h2>{state === 'error' ? 'Agenda belum dapat dimuat' : archive ? 'Arsip masih kosong' : 'Belum ada agenda mendatang'}</h2>
      <p>{state === 'error' ? error : archive
        ? 'Kegiatan yang telah selesai akan tersimpan di halaman ini.'
        : 'Agenda publik berikutnya akan tampil setelah diterbitkan pengurus.'}</p>
      {state === 'error' && onRetry ? (
        <button className="button button--primary" type="button" onClick={onRetry}>Coba lagi</button>
      ) : null}
    </div>
  )
}

function AgendaCard({ agenda, now }: { agenda: PublicAgenda; now: number }) {
  const status = getAgendaStatus(agenda, now)
  const date = dateParts(agenda.startAt)
  return (
    <Link className="agenda-public-card" to={`/agenda/${agenda.slug}`}>
      <div className="agenda-public-date"><strong>{date.day}</strong><span>{date.month} {date.year}</span></div>
      <div className="agenda-public-card__main">
        <span className={`agenda-public-status agenda-public-status--${status}`}>{statusLabel(status)}</span>
        <h2>{agenda.title}</h2>
        <div className="agenda-public-card__facts">
          <span><Clock3 size={15} /> {scheduleLabel(agenda)}</span>
          <span><MapPin size={15} /> {agenda.location}</span>
        </div>
      </div>
      <div className="agenda-public-card__timing">
        <small>{agenda.referenceCode}</small>
        <strong>{countdownLabel(agenda, now)}</strong>
      </div>
      <span className="agenda-public-card__arrow" aria-hidden="true"><ArrowRight size={18} /></span>
    </Link>
  )
}

export function AgendaPage({ archive = false, detail = false }: { archive?: boolean; detail?: boolean }) {
  const { slug } = useParams()
  const [searchParams] = useSearchParams()
  const checkinToken = detail ? searchParams.get('checkin')?.trim() ?? '' : ''
  const [houseNumber, setHouseNumber] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const now = useNow()
  const {
    agendas,
    agenda,
    minutes,
    attendance,
    gallery,
    status,
    error,
    reload,
    checkinStatus,
    checkinMessage,
    submitCheckin,
  } = usePublicAgenda(detail ? slug : undefined)
  usePageMeta(detail && agenda ? {
    title: `${agenda.title} | Agenda D-Connect`,
    description: `${scheduleLabel(agenda)} · ${agenda.location}. ${agenda.description}`,
    keywords: `agenda warga Blok D, ${agenda.title}, kegiatan Nirwana Residence`,
    type: 'article',
  } : null)
  const visibleAgendas = useMemo(() => agendas
    .filter((item) => archive
      ? getAgendaStatus(item, now) === 'completed'
      : getAgendaStatus(item, now) !== 'completed')
    .sort((left, right) => archive
      ? new Date(right.endAt).getTime() - new Date(left.endAt).getTime()
      : new Date(left.startAt).getTime() - new Date(right.startAt).getTime()), [agendas, archive, now])

  if (detail && status === 'ready' && !agenda) return <NotFoundPage />

  if (detail && agenda) {
    const currentStatus = getAgendaStatus(agenda, now)
    const date = dateParts(agenda.startAt)
    const shareText = `${agenda.title}\n${scheduleLabel(agenda)}\n${window.location.href}`
    const shareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`

    return (
      <>
        <PublicPageHero
          eyebrow="Detail Agenda"
          title={agenda.title}
          description={`${agenda.referenceCode} - ${statusLabel(currentStatus)}`}
        >
          <a className="button button--soft" href={shareUrl} target="_blank" rel="noreferrer">
            <Share2 size={17} /> Bagikan ke WhatsApp
          </a>
        </PublicPageHero>
        <section className="section page-content-section">
          <div className="container">
            {error ? (
              <div className="agenda-public-inline-alert" role="alert">
                <span>Data terakhir masih ditampilkan, tetapi pembaruan terbaru gagal dimuat.</span>
                <button type="button" onClick={reload}>Muat ulang</button>
              </div>
            ) : null}
            <div className="agenda-public-detail">
              <article className="agenda-public-detail__main">
                <div className="agenda-public-detail__intro">
                  <div className="agenda-public-detail__date">
                    <strong>{date.day}</strong><span>{date.month} {date.year}</span>
                  </div>
                  <div className="agenda-public-detail__copy">
                    <span className={`agenda-public-status agenda-public-status--${currentStatus}`}>
                      {statusLabel(currentStatus)}
                    </span>
                    <h2>Informasi kegiatan</h2>
                    <p>{agenda.description}</p>
                    <ul className="agenda-public-detail__facts">
                      <li><Clock3 size={17} /> {scheduleLabel(agenda)}</li>
                      <li><MapPin size={17} /> {agenda.location}</li>
                      <li><CalendarDays size={17} /> {agenda.referenceCode}</li>
                    </ul>
                  </div>
                </div>
                <div className="agenda-public-countdown">
                  <Clock3 size={21} />
                  <span><small>Status waktu otomatis</small><strong>{countdownLabel(agenda, now)}</strong></span>
                </div>
                <section className="agenda-public-section">
                  <h3>Notulen publik</h3>
                  {minutes ? (
                    <p className="agenda-public-minutes">{minutes.content}</p>
                  ) : (
                    <p className="agenda-public-minutes">Belum ada notulen yang dipublikasikan.</p>
                  )}
                </section>
              </article>

              <aside className="agenda-public-detail__aside">
                {checkinToken ? (
                  <div className="agenda-public-panel">
                    <span className="agenda-public-panel__icon"><CalendarDays size={22} /></span>
                    <h2>Check-in kegiatan</h2>
                    <p>Masukkan nomor rumah. Permintaan akan diverifikasi pengurus sebelum tercatat sebagai hadir.</p>
                    <form
                      className="agenda-public-checkin"
                      onSubmit={(event) => {
                        event.preventDefault()
                        void submitCheckin({ qrToken: checkinToken, houseNumber, honeypot })
                      }}
                    >
                      <label>
                        Nomor rumah
                        <input
                          aria-label="Nomor rumah untuk check-in"
                          autoCapitalize="characters"
                          autoComplete="off"
                          maxLength={12}
                          onChange={(event) => setHouseNumber(event.target.value)}
                          placeholder="Contoh: D26"
                          required
                          value={houseNumber}
                        />
                      </label>
                      <label className="agenda-public-honeypot" aria-hidden="true">
                        Jangan isi bidang ini
                        <input
                          autoComplete="off"
                          onChange={(event) => setHoneypot(event.target.value)}
                          tabIndex={-1}
                          value={honeypot}
                        />
                      </label>
                      <button className="button button--primary" disabled={checkinStatus === 'submitting'} type="submit">
                        {checkinStatus === 'submitting' ? 'Mengirim...' : 'Kirim permintaan check-in'}
                      </button>
                      {checkinMessage ? (
                        <p
                          className={`agenda-public-checkin__feedback agenda-public-checkin__feedback--${checkinStatus === 'success' ? 'success' : 'error'}`}
                          role={checkinStatus === 'success' ? 'status' : 'alert'}
                        >
                          {checkinMessage}
                        </p>
                      ) : null}
                    </form>
                  </div>
                ) : null}
                <div className="agenda-public-panel">
                  <span className="agenda-public-panel__icon"><Users size={22} /></span>
                  <h2>Rekap kehadiran</h2>
                  <p>Hanya angka agregat yang ditampilkan tanpa nomor rumah, nama warga, atau alasan ketidakhadiran.</p>
                  {attendance ? (
                    <dl className="agenda-public-attendance">
                      <div><dt>Kehadiran</dt><dd>{attendance.attendancePercentage}%</dd></div>
                      <div><dt>Rumah tercatat</dt><dd>{attendance.trackedHouses}</dd></div>
                      <div><dt>Hadir</dt><dd>{attendance.presentHouses}</dd></div>
                      <div><dt>Izin</dt><dd>{attendance.excusedHouses}</dd></div>
                      <div><dt>Tidak hadir</dt><dd>{attendance.absentHouses}</dd></div>
                    </dl>
                  ) : <p>Belum ada rekap kehadiran untuk agenda ini.</p>}
                </div>

                {gallery ? (
                  <div className="agenda-public-panel">
                    <span className="agenda-public-panel__icon"><Images size={22} /></span>
                    <h2>{gallery.title}</h2>
                    <p>{gallery.description || `${gallery.photoCount} foto kegiatan telah dipublikasikan.`}</p>
                    <Link className="agenda-public-gallery-link" to={`/galeri/${gallery.slug}`}>
                      Lihat {gallery.photoCount} foto <ArrowRight size={17} />
                    </Link>
                  </div>
                ) : null}
              </aside>
            </div>
          </div>
        </section>
      </>
    )
  }

  const title = archive ? 'Jejak kegiatan yang telah selesai.' : 'Mari hadir dan bertumbuh bersama.'
  return (
    <>
      <PublicPageHero
        eyebrow={archive ? 'Arsip Agenda' : 'Agenda Warga'}
        title={detail ? 'Detail agenda warga' : title}
        description="Agenda publik Blok D dengan waktu, lokasi, dan informasi kegiatan yang jelas."
      >
        {!detail ? (
          <Link className="button button--soft" to={archive ? '/agenda' : '/agenda/arsip'}>
            <Archive size={17} /> {archive ? 'Lihat agenda aktif' : 'Buka arsip agenda'}
          </Link>
        ) : null}
      </PublicPageHero>
      <section className="section page-content-section">
        <div className="container">
          {status === 'loading' ? <AgendaState state="loading" archive={archive} /> : null}
          {status === 'error' ? <AgendaState state="error" archive={archive} error={error} onRetry={reload} /> : null}
          {status === 'ready' && error ? (
            <div className="agenda-public-inline-alert" role="alert">
              <span>Data terakhir masih ditampilkan, tetapi pembaruan terbaru gagal dimuat.</span>
              <button type="button" onClick={reload}>Muat ulang</button>
            </div>
          ) : null}
          {status === 'ready' && visibleAgendas.length === 0 ? <AgendaState state="empty" archive={archive} /> : null}
          {status === 'ready' && visibleAgendas.length > 0 ? (
            <div className="agenda-public-list">
              {visibleAgendas.map((item) => <AgendaCard agenda={item} key={item.id} now={now} />)}
            </div>
          ) : null}
        </div>
      </section>
    </>
  )
}
