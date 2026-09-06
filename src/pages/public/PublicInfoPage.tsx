import { ArrowUpRight, MapPin, Pin } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PublicPageHero } from '../../components/public/PublicPageHero'
import { announcements, historyItems } from '../../data/publicContent'
import { NotFoundPage } from './NotFoundPage'

type Props = { archive?: boolean; detail?: boolean; about?: boolean; system?: boolean }

export function PublicInfoPage({ archive = false, detail = false, about = false, system = false }: Props) {
  const { slug } = useParams()

  if (system) {
    return <><PublicPageHero eyebrow="Informasi Sistem" title="D-Connect v1.0.0" description="Informasi versi dan status platform komunitas Blok D." /><section className="section page-content-section"><div className="container content-panel system-info-grid"><div><span>Nama sistem</span><strong>D-Connect</strong></div><div><span>Versi</span><strong>v1.0.0</strong></div><div><span>Pembaruan terakhir</span><strong>9 Agustus 2026</strong></div><div><span>Catatan</span><strong>Built with care for Blok D</strong></div></div></section></>
  }

  if (about) {
    return <><PublicPageHero eyebrow="Tentang Blok D" title="Lingkungan dibangun oleh orang-orang yang peduli." description="D-Connect menjaga informasi hari ini sekaligus menyimpan perjalanan komunitas untuk masa depan." /><section className="section page-content-section"><div className="container about-grid"><div className="content-panel"><h2>Visi kami</h2><p>Menjadikan Blok D Nirwana Residence sebagai lingkungan yang rukun, peduli, transparan, dan maju melalui kolaborasi serta gotong royong seluruh warga.</p><h3 className="subheading">Perjalanan singkat</h3>{historyItems.map((item) => <div className="about-history" key={item.year}><strong>{item.year}</strong><span><b>{item.title}</b><small>{item.description}</small></span></div>)}</div><aside className="side-panel"><img className="legacy-logo" src="/brand/nirwana-legacy.webp" alt="Logo lama Nirwana Block D" /><h2>Identitas yang berevolusi</h2><p>D-Connect tetap membawa unsur rumah, Blok D, lingkungan hijau, dan keterhubungan warga.</p><p><MapPin size={17} /> Nirwana Residence Blok D</p></aside></div></section></>
  }

  const selected = announcements.find((item) => `info-${item.id}` === slug)
  if (detail) {
    if (!selected) return <NotFoundPage />
    const shareUrl = `https://wa.me/?text=${encodeURIComponent(`${selected.title}\n${window.location.href}`)}`
    return <><PublicPageHero eyebrow="Info Warga" title={selected.title} description={`${selected.date} · Pengumuman resmi pengurus`}><a className="button button--soft" href={shareUrl} target="_blank" rel="noreferrer">Bagikan <ArrowUpRight size={17} /></a></PublicPageHero><section className="section page-content-section"><article className="container article-panel"><p>{selected.excerpt}</p><p>Informasi lengkap akan dikelola melalui dashboard pengurus dan diperbarui secara realtime setelah Supabase tersambung.</p></article></section></>
  }

  return <><PublicPageHero eyebrow={archive ? 'Arsip Info Warga' : 'Info Warga'} title={archive ? 'Informasi lama tetap mudah ditemukan.' : 'Kabar resmi dari lingkungan kita.'} description="Pengumuman terpilih, terjadwal, dan dapat dibagikan kepada warga." /><section className="section page-content-section"><div className="container announcement-list-page">{announcements.map((item) => <Link to={`/pengumuman/info-${item.id}`} key={item.id} className="announcement-row"><span className="announcement-card__icon">{item.pinned ? <Pin size={20} /> : item.id.toString().padStart(2, '0')}</span><div><span>{item.date}</span><h2>{item.title}</h2><p>{item.excerpt}</p></div><ArrowUpRight /></Link>)}</div></section></>
}
