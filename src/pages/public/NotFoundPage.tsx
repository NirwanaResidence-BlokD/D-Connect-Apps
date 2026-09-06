import { ArrowLeft, Home } from 'lucide-react'
import { Link } from 'react-router-dom'
import { usePageMeta } from '../../components/public/pageMeta'

export function NotFoundPage({ dashboard = false }: { dashboard?: boolean }) {
  usePageMeta(dashboard ? null : {
    title: 'Halaman Tidak Ditemukan | D-Connect',
    description: 'Halaman yang Anda cari tidak tersedia di D-Connect.',
  })
  return <section className="not-found"><div className="not-found__mark">404</div><img src="/brand/d-connect-icon.webp" alt="" width="110" height="110" /><span>Sepertinya Anda mengambil belokan yang berbeda.</span><h1>Halaman tidak ditemukan.</h1><p>Tautan mungkin sudah berubah atau halaman belum tersedia.</p><div><Link className="button button--primary" to={dashboard ? '/dashboard' : '/'}><Home size={17} /> {dashboard ? 'Kembali ke dashboard' : 'Kembali ke beranda'}</Link><button className="button button--ghost" onClick={() => history.back()}><ArrowLeft size={17} /> Kembali</button></div></section>
}
