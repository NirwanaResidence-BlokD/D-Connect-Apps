import { ArrowUpRight, Images } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PublicPageHero } from '../../components/public/PublicPageHero'
import { galleryCards } from '../../data/publicContent'
import { NotFoundPage } from './NotFoundPage'

export function GalleryPage({ detail = false }: { detail?: boolean }) {
  const { slug } = useParams()
  const selected = galleryCards.find((item) => item.slug === slug)
  if (detail && !selected) return <NotFoundPage />
  const albums = detail && selected ? [selected] : [...galleryCards, ...galleryCards]
  return <><PublicPageHero eyebrow="Galeri Warga" title={selected?.title ?? 'Cerita kebersamaan dalam gambar.'} description="Dokumentasi kegiatan warga tersusun per album dan dioptimalkan untuk perangkat mobile." /><section className="section page-content-section"><div className="container gallery-page-grid">{albums.map((item, index) => <Link to={`/galeri/${item.slug}`} className={`${item.className} gallery-album-card`} key={`${item.id}-${index}`}><span className="gallery-album-card__badge"><Images size={16} /> {8 + index * 3} foto</span><div><small>{index + 2} Agustus 2026</small><h2>{item.title}</h2><span className="gallery-album-card__button" aria-hidden="true"><ArrowUpRight /></span></div></Link>)}</div></section></>
}
