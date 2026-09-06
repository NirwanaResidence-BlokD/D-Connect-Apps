import { ArrowLeft, ArrowUpRight, Clock3, Megaphone, Pin, RefreshCw, Share2 } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PublicPageHero } from '../../components/public/PublicPageHero'
import { usePageMeta } from '../../components/public/pageMeta'
import { formatWibDateTime } from '../../lib/utils'
import type { PublicAnnouncement, PublicAnnouncementService } from '../../features/announcements/types'
import { usePublicAnnouncements } from '../../features/announcements/usePublicAnnouncements'
import { PublicMediaImage } from '../../features/media/PublicMediaImage'
import '../../features/announcements/announcements-public.css'
import { NotFoundPage } from './NotFoundPage'

function formatDate(value: string) {
  return formatWibDateTime(value, { dateStyle: 'long', timeStyle: 'short' })
}

function excerpt(value: string, length = 190) {
  const normalized = value.replace(/\s+/g, ' ').trim()
  return normalized.length > length ? `${normalized.slice(0, length).trimEnd()}...` : normalized
}

function AnnouncementCard({ item }: { item: PublicAnnouncement }) {
  return <Link className={item.isPinned ? 'public-announcement-card is-pinned' : 'public-announcement-card'} to={`/pengumuman/${item.slug}`}><header><span className="public-announcement-icon">{item.isPinned ? <Pin size={19} /> : <Megaphone size={19} />}</span>{item.isPinned ? <span className="public-announcement-pin">Dipin</span> : null}</header><time>{formatDate(item.publishedAt || item.createdAt)}</time><h2>{item.title}</h2><p>{excerpt(item.content)}</p><footer><span>{item.isArchived ? 'Arsip Info Warga' : 'Baca selengkapnya'}</span><ArrowUpRight size={17} /></footer></Link>
}

function PublicState({ loading, error, archive, onRetry }: { loading: boolean; error: string | null; archive: boolean; onRetry: () => void }) {
  return <div className="public-announcement-state" role={error ? 'alert' : 'status'}>{loading ? <span className="public-announcement-spinner" /> : <Megaphone size={36} />}<h2>{loading ? 'Memuat Info Warga...' : error ? 'Info Warga belum dapat dimuat' : archive ? 'Belum ada arsip' : 'Belum ada pengumuman aktif'}</h2>{error ? <><p>{error}</p><button className="button button--primary" onClick={onRetry} type="button"><RefreshCw size={16} /> Coba lagi</button></> : null}</div>
}

export function AnnouncementsPage({ archive = false, detail = false, service }: { archive?: boolean; detail?: boolean; service?: PublicAnnouncementService }) {
  const { slug } = useParams()
  const { items, item, loading, error, reload } = usePublicAnnouncements({ archive, slug: detail ? slug : undefined, service })
  usePageMeta(detail && item ? {
    title: `${item.title} | Info Warga D-Connect`,
    description: excerpt(item.content),
    keywords: `info warga Blok D, ${item.title}, pengumuman Nirwana Residence`,
    type: 'article',
    publishedTime: item.publishedAt || item.createdAt,
    modifiedTime: item.updatedAt,
  } : null)
  if (detail && !loading && !error && !item) return <NotFoundPage />

  if (detail && item) {
    const shareText = `${item.title}\n${excerpt(item.content, 260)}\n${window.location.href}`
    const shareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`
    return <><PublicPageHero eyebrow={item.isArchived ? 'Arsip Info Warga' : 'Info Warga'} title={item.title} description={`Diterbitkan ${formatDate(item.publishedAt || item.createdAt)}`}><a className="button button--soft" href={shareUrl} rel="noreferrer" target="_blank"><Share2 size={17} /> Bagikan ke WhatsApp</a></PublicPageHero><section className="section page-content-section"><article className="container public-announcement-article">{item.isPinned ? <span className="status-pill"><Pin size={14} /> Pengumuman dipin</span> : null}{item.attachmentMediaId ? <PublicMediaImage alt={`Lampiran ${item.title}`} className="public-announcement-attachment" mediaId={item.attachmentMediaId} /> : null}<div className="public-announcement-body">{item.content.split(/\n{2,}/).map((paragraph, index) => <p key={`${index}-${paragraph.slice(0, 20)}`}>{paragraph}</p>)}</div><footer><span><Clock3 size={15} /> Terakhir diperbarui {formatDate(item.updatedAt)}</span><Link to={item.isArchived ? '/pengumuman/arsip' : '/pengumuman'}><ArrowLeft size={16} /> Kembali ke daftar</Link></footer></article></section></>
  }

  return <><PublicPageHero eyebrow={archive ? 'Arsip Info Warga' : 'Info Warga'} title={archive ? 'Informasi lama tetap mudah ditemukan.' : 'Kabar resmi dari lingkungan kita.'} description={archive ? 'Pengumuman yang masa tayangnya berakhir tetap tersimpan sebagai arsip publik.' : 'Pengumuman terbaru, terjadwal, dan dapat dibagikan kepada warga.'}>{archive ? <Link className="button button--soft" to="/pengumuman"><ArrowLeft size={17} /> Info aktif</Link> : <Link className="button button--soft" to="/pengumuman/arsip">Lihat arsip <ArrowUpRight size={17} /></Link>}</PublicPageHero><section className="section page-content-section"><div className="container">{loading || error ? <PublicState archive={archive} error={error} loading={loading} onRetry={reload} /> : items.length === 0 ? <PublicState archive={archive} error={null} loading={false} onRetry={reload} /> : <div className="public-announcement-grid">{items.map((announcement) => <AnnouncementCard item={announcement} key={announcement.id} />)}</div>}</div></section></>
}
