import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Images, Maximize2, RefreshCw, Share2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useParams } from 'react-router-dom'
import { useModalAccessibility } from '../../components/dialog/useModalAccessibility'
import { PublicPageHero } from '../../components/public/PublicPageHero'
import { usePageMeta } from '../../components/public/pageMeta'
import { PublicMediaAssetImage } from '../media/PublicMediaAssetImage'
import { NotFoundPage } from '../../pages/public/NotFoundPage'
import { publicGalleryService } from './galleryService'
import type { PublicGalleryItem, PublicGalleryService } from './types'
import { usePublicGallery } from './usePublicGallery'
import './gallery-public.css'

function galleryDate(value: string | null) {
  if (!value) return 'Dokumentasi warga'
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(new Date(value))
}

function GalleryState({ error, onRetry }: { error?: string | null; onRetry?: () => void }) {
  return <section className="section gallery-public-section"><div className="container gallery-public-state" role={error ? 'alert' : 'status'}>{error ? <RefreshCw size={34} /> : <span />}<h2>{error ? 'Galeri belum dapat dimuat' : 'Memuat dokumentasi warga...'}</h2>{error ? <p>{error}</p> : null}{error && onRetry ? <button className="button button--primary" onClick={onRetry} type="button">Coba lagi</button> : null}</div></section>
}

function Lightbox({ albumTitle, items, index, onClose, onIndex }: { albumTitle: string; items: PublicGalleryItem[]; index: number; onClose: () => void; onIndex: (index: number) => void }) {
  const touchStart = useRef<number | null>(null)
  const dialogRef = useModalAccessibility<HTMLDivElement>({ onClose })
  const selected = items[index]
  const previous = () => onIndex((index - 1 + items.length) % items.length)
  const next = () => onIndex((index + 1) % items.length)
  return createPortal(<div data-modal-root><div aria-label={`Lightbox ${albumTitle}`} aria-modal="true" className="gallery-lightbox" onKeyDown={(event) => { if (event.key === 'ArrowLeft') previous(); if (event.key === 'ArrowRight') next() }} onTouchEnd={(event) => { if (touchStart.current === null) return; const delta = event.changedTouches[0].clientX - touchStart.current; if (Math.abs(delta) > 45) { if (delta > 0) previous(); else next() } touchStart.current = null }} onTouchStart={(event) => { touchStart.current = event.touches[0].clientX }} ref={dialogRef} role="dialog" tabIndex={-1}><header><span>{index + 1} / {items.length}</span><strong>{albumTitle}</strong><button aria-label="Tutup lightbox" data-dialog-initial-focus onClick={onClose} type="button"><X /></button></header><div className="gallery-lightbox__stage"><button aria-label="Foto sebelumnya" onClick={previous} type="button"><ArrowLeft /></button><figure><PublicMediaAssetImage alt={selected.media.altText ?? selected.caption} asset={selected.media} fallbackSrc="/brand/d-connect-icon.webp" variant="large" /><figcaption>{selected.caption || selected.media.altText || 'Dokumentasi warga Blok D'}</figcaption></figure><button aria-label="Foto berikutnya" onClick={next} type="button"><ArrowRight /></button></div><div className="gallery-lightbox__strip">{items.map((item, itemIndex) => <button aria-label={`Buka foto ${itemIndex + 1}`} className={itemIndex === index ? 'is-active' : ''} key={item.id} onClick={() => onIndex(itemIndex)} type="button"><PublicMediaAssetImage alt="" asset={item.media} fallbackSrc="/brand/d-connect-icon.webp" variant="thumbnail" /></button>)}</div></div></div>, document.body)
}

export function PublicGalleryPage({ detail = false, service = publicGalleryService }: { detail?: boolean; service?: PublicGalleryService }) {
  const { slug } = useParams()
  const { albums, album, status, error, reload } = usePublicGallery(detail ? slug : undefined, service)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  usePageMeta(detail && album ? {
    title: `${album.title} | Galeri D-Connect`,
    description: album.description || `${album.photoCount} dokumentasi kebersamaan warga Blok D.`,
    image: album.cover?.urls.large,
    keywords: `galeri warga Blok D, ${album.title}, dokumentasi Nirwana Residence`,
    type: 'article',
    publishedTime: album.publishedAt || album.createdAt,
    modifiedTime: album.updatedAt,
  } : null)

  if (status === 'loading') return <><PublicPageHero eyebrow="Galeri Warga" title="Cerita kebersamaan dalam gambar." description="Dokumentasi kegiatan warga tersusun per album dan dioptimalkan untuk perangkat mobile." /><GalleryState /></>
  if (status === 'error') return <><PublicPageHero eyebrow="Galeri Warga" title="Cerita kebersamaan dalam gambar." description="Dokumentasi kegiatan warga tersusun per album dan dioptimalkan untuk perangkat mobile." /><GalleryState error={error} onRetry={reload} /></>
  if (detail && !album) return <NotFoundPage />

  if (detail && album) {
    const shareText = encodeURIComponent(`${album.title} - Galeri Blok D\n${window.location.href}`)
    return <><PublicPageHero eyebrow="Detail Album" title={album.title} description={album.description || `${album.photoCount} dokumentasi kebersamaan warga.`}><a className="button button--soft" href={`https://wa.me/?text=${shareText}`} rel="noreferrer" target="_blank"><Share2 size={17} /> Bagikan WhatsApp</a></PublicPageHero><section className="section gallery-public-section"><div className="container"><div className="gallery-detail-meta"><span><CalendarDays size={17} /> {galleryDate(album.publishedAt)}</span><span><Images size={17} /> {album.items.length} foto optimized</span></div>{album.items.length === 0 ? <div className="gallery-public-empty"><Images size={38} /><h2>Foto belum tersedia</h2><p>Album telah diterbitkan, tetapi dokumentasi belum dapat dimuat.</p></div> : <div className="gallery-detail-grid">{album.items.map((item, index) => <button aria-label={`Buka foto ${index + 1} dalam lightbox`} className={index === 0 ? 'is-featured' : ''} key={item.id} onClick={() => setLightboxIndex(index)} type="button"><PublicMediaAssetImage alt={item.media.altText ?? item.caption} asset={item.media} fallbackSrc="/brand/d-connect-icon.webp" loading={index < 3 ? 'eager' : 'lazy'} variant={index === 0 ? 'large' : 'medium'} /><span><Maximize2 size={17} /> {item.caption || `Foto ${index + 1}`}</span></button>)}</div>}<Link className="gallery-back-link" to="/galeri"><ArrowLeft size={16} /> Kembali ke semua album</Link></div></section>{lightboxIndex !== null ? <Lightbox albumTitle={album.title} index={lightboxIndex} items={album.items} onClose={() => setLightboxIndex(null)} onIndex={setLightboxIndex} /> : null}</>
  }

  return <><PublicPageHero eyebrow="Galeri Warga" title="Cerita kebersamaan dalam gambar." description="Dokumentasi kegiatan warga tersusun per album dan menggunakan variant WebP yang ringan." /><section className="section gallery-public-section"><div className="container">{albums.length === 0 ? <div className="gallery-public-empty"><Images size={42} /><h2>Belum ada album publik</h2><p>Dokumentasi warga akan tampil setelah diterbitkan pengurus.</p></div> : <div className="gallery-public-grid">{albums.map((item, index) => <Link className={index === 0 ? 'is-featured' : ''} key={item.id} to={`/galeri/${item.slug}`}><div className="gallery-public-grid__visual">{item.cover ? <PublicMediaAssetImage alt={item.cover.altText ?? item.title} asset={item.cover} fallbackSrc="/brand/d-connect-icon.webp" loading={index < 2 ? 'eager' : 'lazy'} variant={index === 0 ? 'large' : 'medium'} /> : <span><Images size={38} /></span>}<b><Images size={14} /> {item.photoCount} foto</b></div><div className="gallery-public-grid__body"><small>{galleryDate(item.publishedAt)}</small><h2>{item.title}</h2><p>{item.description || 'Dokumentasi kegiatan warga Blok D.'}</p><span>Lihat album <ArrowUpRight size={16} /></span></div></Link>)}</div>}</div></section></>
}
