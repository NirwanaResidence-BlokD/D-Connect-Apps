import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  HeartHandshake,
  Images,
  Landmark,
  MapPin,
  Megaphone,
  MessageCircleMore,
  Pin,
  Quote,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  UsersRound,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Reveal } from '../../components/public/Reveal'
import { SectionHeading } from '../../components/public/SectionHeading'
import { fallbackConfiguration } from '../../features/homepage-live/homepageLiveService'
import type { HomepageLiveSnapshot } from '../../features/homepage-live/types'
import { useHomepageLive } from '../../features/homepage-live/useHomepageLive'
import { PublicMediaImage } from '../../features/media/PublicMediaImage'
import { isSafeHomepageCtaLink } from '../../features/settings-cms/settingsDomain'
import type { HomepageSectionKey } from '../../features/settings-cms/types'
import { formatRupiah, formatWibTime, WIB_LABEL } from '../../lib/utils'

const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

function dateText(value: string | null, options?: Intl.DateTimeFormatOptions) {
  if (!value) return 'Tanpa batas waktu'
  const formatOptions = options
    ? { ...options, timeZone: options.timeZone ?? 'Asia/Jakarta' }
    : { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' } satisfies Intl.DateTimeFormatOptions
  const formatted = new Intl.DateTimeFormat('id-ID', formatOptions).format(new Date(value))
  return options?.hour || options?.minute || options?.timeStyle ? `${formatted} ${WIB_LABEL}` : formatted
}

function timeText(value: string) {
  return formatWibTime(value)
}

function relativeText(value: string) {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime())
  const minutes = Math.floor(elapsed / 60_000)
  if (minutes < 60) return `${Math.max(1, minutes)} menit lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.floor(hours / 24)
  return days === 1 ? 'Kemarin' : `${days} hari lalu`
}

function excerpt(value: string, maximum = 150) {
  const normalized = value.replace(/\s+/g, ' ').trim()
  return normalized.length > maximum ? `${normalized.slice(0, maximum).trim()}...` : normalized
}

function splitHeading(value: string) {
  const words = value.trim().split(/\s+/)
  if (words.length < 3) return { lead: value, accent: '' }
  return { lead: words.slice(0, -2).join(' '), accent: words.slice(-2).join(' ') }
}

function HeroAction({ label, to }: { label: string; to: string }) {
  const safeTarget = isSafeHomepageCtaLink(to) ? to.trim() : '/aspirasi'
  if (/^\/(?!\/)/.test(safeTarget)) return <Link to={safeTarget} className="button button--primary">{label} <ArrowUpRight size={18} /></Link>
  return <a href={safeTarget} className="button button--primary" rel={safeTarget.startsWith('https://') ? 'noreferrer' : undefined} target={safeTarget.startsWith('https://') ? '_blank' : undefined}>{label} <ArrowUpRight size={18} /></a>
}

function HomepageState({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <section className="section homepage-state" role="alert">
      <div className="container">
        <img alt="" src="/brand/d-connect-icon.webp" width="96" height="96" />
        <h1>Homepage belum dapat disiapkan</h1>
        <p>{error}</p>
        <button className="button button--primary" onClick={onRetry} type="button"><RefreshCw size={17} /> Coba lagi</button>
      </div>
    </section>
  )
}

export function DeferredMapEmbed({ embedUrl, label, address }: { embedUrl: string; label: string; address: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [visibleEmbedUrl, setVisibleEmbedUrl] = useState<string | null>(null)
  const supportsIntersectionObserver = typeof IntersectionObserver !== 'undefined'

  useEffect(() => {
    if (!embedUrl || !supportsIntersectionObserver) return

    const container = containerRef.current
    if (!container) return
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      setVisibleEmbedUrl(embedUrl)
      observer.disconnect()
    }, { rootMargin: '320px 0px' })
    observer.observe(container)
    return () => observer.disconnect()
  }, [embedUrl, supportsIntersectionObserver])

  const mapLabel = label || address
  const shouldMountIframe = Boolean(embedUrl) && (!supportsIntersectionObserver || visibleEmbedUrl === embedUrl)
  return (
    <div className="maps-card__visual" aria-label={`Peta ${mapLabel}`} ref={containerRef}>
      {shouldMountIframe
        ? <iframe allowFullScreen loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={embedUrl} title={`Peta ${mapLabel}`} />
        : <><div className="map-road map-road--one" /><div className="map-road map-road--two" /><div className="map-pin"><MapPin size={25} /><span>{label || 'Blok D'}<small>{address}</small></span></div></>}
    </div>
  )
}

export function HomePage() {
  const { snapshot, loading, error, reload } = useHomepageLive()

  if (!snapshot && error) return <HomepageState error="Data publik sedang tidak tersedia. Silakan coba beberapa saat lagi." onRetry={reload} />

  const data: HomepageLiveSnapshot = snapshot ?? {
    configuration: fallbackConfiguration,
    fund: null,
    agendas: [],
    aspirations: [],
    announcements: [],
    gallery: null,
    story: {
      vision: fallbackConfiguration.homepage.published.vision,
      missions: fallbackConfiguration.homepage.published.missions,
      updatedAt: fallbackConfiguration.homepage.publishedAt,
      timeline: [],
    },
    statistics: { totalHouses: 0, occupiedHouses: 0, agendasThisYear: 0, completedActivities: 0, completedAspirations: 0 },
    warnings: [],
  }
  const homepage = data.configuration.homepage.published
  const system = data.configuration.system
  const mapTitle = system.map.label.trim() || system.address.trim() || 'Nirwana Residence Blok D'
  const mapAddress = system.address.trim() || mapTitle
  const heading = splitHeading(homepage.hero.heading)
  const firstAgenda = data.agendas[0]
  const fundProgress = data.fund?.activity.targetAmount
    ? Math.min(100, Math.round(data.fund.activity.totalIncome / data.fund.activity.targetAmount * 100))
    : null

  const sections: Record<HomepageSectionKey, ReactNode> = {
    funds: data.fund ? (
      <section className="section section--funds" id="transparansi">
        <div className="container">
          <Reveal><SectionHeading eyebrow="Transparansi Dana" title="Setiap rupiah punya cerita yang jelas." description="Ringkasan dana kegiatan terbaru tanpa menampilkan identitas pribadi warga." action={<Link className="text-link" to="/transparansi-dana">Lihat detail <ArrowUpRight size={17} /></Link>} /></Reveal>
          <div className="fund-dashboard">
            <Reveal className="fund-highlight">
              <div className="fund-highlight__top"><div><span className="status-pill"><span /> Kegiatan publik terbaru</span><h3>{data.fund.activity.title}</h3><p>{data.fund.activity.description}</p></div><span className="fund-highlight__icon"><Banknote size={26} /></span></div>
              <div className="fund-balance"><span>Saldo tersedia</span><strong>{formatRupiah(data.fund.activity.balance)}</strong></div>
              {fundProgress !== null ? <div className="fund-progress" aria-label={`Progres dana ${fundProgress} persen`}><span><span style={{ width: `${fundProgress}%` }} /></span><div><small>{fundProgress}% terkumpul</small><small>Target {formatRupiah(data.fund.activity.targetAmount ?? 0)}</small></div></div> : null}
              <div className="fund-metrics">
                <div><span className="metric-icon metric-icon--up"><TrendingUp size={18} /></span><span>Uang Masuk<small>{formatRupiah(data.fund.activity.totalIncome)}</small></span></div>
                <div><span className="metric-icon metric-icon--down"><TrendingDown size={18} /></span><span>Uang Keluar<small>{formatRupiah(data.fund.activity.totalExpense)}</small></span></div>
                <div><span className="metric-icon"><Clock3 size={18} /></span><span>Batas waktu<small>{dateText(data.fund.activity.deadline)}</small></span></div>
              </div>
            </Reveal>
            <Reveal className="transaction-card" delay={0.08}>
              <div className="transaction-card__header"><div><span>Aktivitas dana</span><h3>Transaksi terbaru</h3></div><span className="live-badge"><span /> LIVE</span></div>
              <div className="transaction-list">
                {data.fund.transactions.slice(0, 4).map((item) => { const label = item.direction === 'income' ? item.publicSourceCategory?.trim() || 'Pemasukan kegiatan' : item.description; return <div className="transaction-item" key={item.id}><span className={item.direction === 'income' ? 'transaction-item__icon is-income' : 'transaction-item__icon is-expense'}>{item.direction === 'income' ? <TrendingUp size={18} /> : <TrendingDown size={18} />}</span><div><strong>{label}</strong><small>{dateText(item.transactionAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })}</small></div><b>{item.direction === 'income' ? '+' : '-'} {formatRupiah(item.amount)}</b></div> })}
                {data.fund.transactions.length === 0 ? <p className="homepage-inline-empty">Belum ada transaksi publik.</p> : null}
              </div>
              <div className="transaction-card__privacy"><ShieldCheck size={16} /> Identitas penyumbang tidak ditampilkan.</div>
            </Reveal>
          </div>
        </div>
      </section>
    ) : null,
    agenda: (
      <section className="section section--agenda">
        <div className="container">
          <Reveal><SectionHeading eyebrow="Agenda Warga" title="Yang akan terjadi di lingkungan kita." description="Simpan tanggalnya, hadir, dan jadilah bagian dari cerita Blok D." action={<Link className="button button--soft" to="/agenda">Semua agenda <ArrowRight size={17} /></Link>} /></Reveal>
          {data.agendas.length ? <div className="agenda-list">{data.agendas.map((agenda, index) => <Reveal delay={index * 0.06} key={agenda.id}><Link to={`/agenda/${agenda.slug}`} className="agenda-card"><div className="agenda-date"><strong>{dateText(agenda.startAt, { day: '2-digit' })}</strong><span>{dateText(agenda.startAt, { month: 'short' }).toUpperCase()}</span></div><div className="agenda-card__main"><span className="status-pill status-pill--soft">{agenda.status === 'ongoing' ? 'Sedang Berjalan' : 'Akan Datang'}</span><h3>{agenda.title}</h3><p><Clock3 size={16} /> {timeText(agenda.startAt)} - {timeText(agenda.endAt)}</p><p><MapPin size={16} /> {agenda.location}</p></div><div className="agenda-card__reference"><small>Kode agenda</small><span>{agenda.referenceCode}</span></div><span className="agenda-card__arrow"><ArrowUpRight size={20} /></span></Link></Reveal>)}</div> : <div className="homepage-section-empty"><CalendarDays size={34} /><h3>Belum ada agenda terdekat</h3><p>Agenda baru akan muncul otomatis setelah dipublikasikan pengurus.</p></div>}
        </div>
      </section>
    ),
    aspirations: (
      <section className="section section--aspirations">
        <div className="aspiration-pattern" aria-hidden="true" />
        <div className="container aspirations-grid">
          <Reveal className="aspirations-copy"><span className="eyebrow eyebrow--light">Suara Warga</span><h2>Satu suara kecil bisa memulai perubahan besar.</h2><p>Kirim aspirasi dengan nomor rumah. Dukungan warga membantu pengurus melihat hal yang paling perlu diperhatikan.</p><Link to="/aspirasi" className="button button--cream">Tulis aspirasi <MessageCircleMore size={18} /></Link><div className="aspiration-privacy"><ShieldCheck size={19} /><span><strong>Privasi tetap terjaga</strong><small>Publik hanya melihat nomor rumah, bukan nama kepala keluarga.</small></span></div></Reveal>
          <div className="aspiration-stack">{data.aspirations.length ? data.aspirations.map((item, index) => <Reveal delay={index * 0.06} key={item.id}><article className="aspiration-card"><Quote size={24} aria-hidden="true" /><p>{item.content}</p><div><span>{item.reporterHouseNumber ?? 'Rumah'} - {relativeText(item.createdAt)}</span><span className="vote-score"><TrendingUp size={15} /> {item.voteScore}</span></div></article></Reveal>) : <div className="homepage-dark-empty"><MessageCircleMore size={32} /><p>Belum ada aspirasi berstatus Baru.</p></div>}</div>
        </div>
      </section>
    ),
    announcements: (
      <section className="section section--announcements">
        <div className="container"><Reveal><SectionHeading eyebrow="Info Warga" title="Kabar penting, tanpa tertinggal." description="Pengumuman dan pembaruan terbaru dari pengurus Blok D." action={<Link className="text-link" to="/pengumuman">Lihat semua <ArrowUpRight size={17} /></Link>} /></Reveal>
          {data.announcements.length ? <div className="announcement-grid">{data.announcements.map((item, index) => <Reveal delay={index * 0.06} key={item.id}><Link to={`/pengumuman/${item.slug}`} className={item.isPinned ? 'announcement-card announcement-card--pinned' : 'announcement-card'}><div className="announcement-card__top"><span className="announcement-card__icon">{item.isPinned ? <Pin size={20} /> : <Megaphone size={20} />}</span>{item.isPinned ? <span className="pin-label">Dipin</span> : null}</div><span className="announcement-card__date">{dateText(item.publishedAt ?? item.createdAt)}</span><h3>{item.title}</h3><p>{excerpt(item.content)}</p><span className="announcement-card__link">Baca selengkapnya <ChevronRight size={16} /></span></Link></Reveal>)}</div> : <div className="homepage-section-empty"><Megaphone size={34} /><h3>Belum ada Info Warga</h3><p>Pengumuman yang sedang tayang akan muncul di sini.</p></div>}
        </div>
      </section>
    ),
    statistics: (
      <section className="section stats-section"><div className="container stats-grid">{[
        { value: data.statistics.totalHouses, label: 'Rumah', icon: Landmark },
        { value: data.statistics.occupiedHouses, label: 'Rumah dihuni', icon: UsersRound },
        { value: data.statistics.agendasThisYear, label: 'Agenda tahun ini', icon: CalendarDays },
        { value: data.statistics.completedActivities, label: 'Kegiatan selesai', icon: CheckCircle2 },
        { value: data.statistics.completedAspirations, label: 'Aspirasi selesai', icon: MessageCircleMore },
      ].map((item, index) => { const Icon = item.icon; return <Reveal key={item.label} delay={index * 0.05} className="stat-card"><Icon size={22} /><strong>{item.value}</strong><span>{item.label}</span></Reveal> })}</div></section>
    ),
    vision_mission: (
      <section className="section vision-section"><div className="container vision-grid"><Reveal className="vision-card"><span className="eyebrow">Arah Bersama</span><h2>{homepage.vision}</h2><p>{homepage.hero.platformDescription}</p><div className="vision-sign">{system.logo ? <PublicMediaImage alt={`Logo ${system.systemName}`} fallbackSrc="/brand/d-connect-icon.webp" height={256} mediaId={system.logo.id} width={256} /> : <img src="/brand/d-connect-icon.webp" alt="" height="256" width="256" />}<span>{system.systemName}<small>{system.tagline}</small></span></div></Reveal><div className="mission-list">{homepage.missions.map((mission, index) => <Reveal key={`${mission}-${index}`} delay={index * 0.06} className="mission-item"><span>{String(index + 1).padStart(2, '0')}</span><div><h3>Misi {index + 1}</h3><p>{mission}</p></div><Target size={21} /></Reveal>)}</div></div></section>
    ),
    history: (
      <section className="section history-section"><div className="container"><Reveal><SectionHeading eyebrow="Sejarah Blok D" title="Jejak yang membawa kita sampai di sini." description="Bukan sekadar tanggal, tetapi momen yang mengikat lingkungan menjadi komunitas." align="center" /></Reveal>{data.story.timeline.length ? <div className="history-timeline"><div className="history-timeline__road" aria-hidden="true" />{data.story.timeline.map((item, index) => <Reveal key={item.id} delay={index * 0.06} className={index % 2 ? 'history-item history-item--right' : 'history-item'}><span className="history-item__marker">{index + 1}</span><div className="history-item__card"><span>{monthNames[item.month - 1]} {item.year}</span><h3>{item.title}</h3><p>{item.description}</p></div></Reveal>)}</div> : <div className="homepage-section-empty"><Landmark size={34} /><h3>Timeline sedang disiapkan</h3><p>Momen penting Blok D akan tampil setelah diterbitkan pengurus.</p></div>}</div></section>
    ),
    gallery: (
      <section className="section gallery-section"><div className="container"><Reveal><SectionHeading eyebrow="Galeri Warga" title="Kenangan yang layak disimpan." description="Potongan cerita dari kegiatan dan kebersamaan warga Blok D." action={<Link className="button button--soft" to="/galeri">Semua galeri <ArrowRight size={17} /></Link>} /></Reveal>{data.gallery ? <Reveal className="gallery-story"><Link className={`gallery-story__main gallery-shot gallery-shot--hero${data.gallery.cover ? ' is-media' : ''}`} to={`/galeri/${data.gallery.slug}`}>{data.gallery.cover ? <img alt={data.gallery.cover.altText ?? data.gallery.title} loading="lazy" src={data.gallery.cover.urls.large} /> : null}<span>Album terbaru<small>{data.gallery.title}</small></span></Link><div className="gallery-story__grid">{data.gallery.items.slice(1, 4).map((item, index) => <Link className={`gallery-shot gallery-shot--${['two', 'three', 'four'][index]} is-media`} key={item.id} to={`/galeri/${data.gallery?.slug}`}><img alt={item.media.altText ?? item.caption} loading="lazy" src={item.media.urls.medium} /><span>{item.caption || data.gallery?.title}</span></Link>)}</div></Reveal> : <div className="homepage-section-empty"><Images size={36} /><h3>Album warga segera hadir</h3><p>Album terbaru akan ditampilkan otomatis setelah dipublikasikan.</p></div>}</div></section>
    ),
    maps: (
      <section className="section maps-section" id="maps"><div className="container maps-card"><Reveal className="maps-card__copy"><span className="eyebrow">Temukan Kami</span><h2>{mapTitle}</h2><p>{mapAddress}</p><a className="button button--primary" href={system.map.externalUrl || 'https://maps.google.com'} target="_blank" rel="noreferrer">Buka Google Maps <ArrowUpRight size={17} /></a></Reveal><DeferredMapEmbed address={mapAddress} embedUrl={system.map.embedUrl} label={mapTitle} /></div></section>
    ),
  }
  const firstVisibleSection = homepage.sectionOrder.find(
    (section) => homepage.sectionVisibility[section] && (section !== 'funds' || data.fund),
  )

  return (
    <>
      <section className="hero-section">
        <div className="hero-section__noise" aria-hidden="true" /><div className="hero-orbit hero-orbit--one" aria-hidden="true" /><div className="hero-orbit hero-orbit--two" aria-hidden="true" />
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="hero-kicker"><Sparkles size={15} /> {homepage.hero.tagline}</span><h1>{heading.lead}{heading.accent ? <span> {heading.accent}</span> : null}</h1><p>{homepage.hero.description}</p><small className="hero-platform-description">{homepage.hero.platformDescription}</small>
            <div className="hero-actions"><HeroAction label={homepage.hero.ctaText} to={homepage.hero.ctaLink} /><Link to="/agenda" className="button button--ghost">Lihat Agenda <ArrowRight size={18} /></Link></div>
            <div className="hero-trust"><span><ShieldCheck size={17} /> Privacy-first</span><span><HeartHandshake size={17} /> Dari warga untuk warga</span></div>
          </div>
          <div className="hero-visual">
            <div className="hero-visual__halo" aria-hidden="true" /><div className="hero-house"><div className="hero-house__roof" /><div className="hero-house__body"><img className="hero-house__image" src="/brand/nirwana-hero.webp" alt="Perumahan Nirwana Residence Blok D" width="960" height="640" loading="eager" decoding="async" /></div><span className="connection-node connection-node--one" /><span className="connection-node connection-node--two" /><span className="connection-node connection-node--three" /></div>
            <div className="hero-float-card hero-float-card--agenda"><span><CalendarDays size={17} /> Agenda terdekat</span><strong>{firstAgenda?.title ?? 'Belum ada agenda'}</strong><small>{firstAgenda ? `${dateText(firstAgenda.startAt, { day: 'numeric', month: 'long' })} - ${timeText(firstAgenda.startAt)}` : 'Pantau pembaruan dari pengurus'}</small></div>
            <div className="hero-float-card hero-float-card--fund"><span><Landmark size={17} /> Dana kegiatan</span><strong>{data.fund ? formatRupiah(data.fund.activity.balance) : 'Transparan'}</strong><small>{data.fund?.activity.title ?? 'Diperbarui secara berkala'}</small></div>
          </div>
        </div>
        <a className="hero-scroll" href={firstVisibleSection ? `#homepage-${firstVisibleSection}` : '#main-content'} aria-label="Gulir ke konten homepage"><span>Jelajahi</span><ArrowDown size={17} /></a>
      </section>

      {loading && !snapshot ? <div className="homepage-live-status" role="status">Menyiapkan data komunitas...</div> : null}
      {snapshot?.warnings.length ? <div className="homepage-live-status" role="status">Sebagian data sedang disinkronkan. Konten yang tersedia tetap ditampilkan.</div> : null}
      {homepage.sectionOrder.map((section) => homepage.sectionVisibility[section] && (section !== 'funds' || data.fund) ? <div className="homepage-section-shell" id={`homepage-${section}`} key={section}>{sections[section]}</div> : null)}
    </>
  )
}
