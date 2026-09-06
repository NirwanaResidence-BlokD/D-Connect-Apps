import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { applyPageMeta, type PageMeta } from './pageMeta'

const notFoundMeta: PageMeta = {
  title: 'Halaman Tidak Ditemukan | D-Connect',
  description: 'Halaman yang Anda cari tidak tersedia di D-Connect.',
  keywords: 'halaman tidak ditemukan, D-Connect, Blok D',
  noindex: true,
}

const routeMeta: Array<PageMeta & { match: RegExp }> = [
  { match: /^\/$/, title: 'D-Connect | Blok D Nirwana Residence', description: 'Pusat informasi, transparansi, agenda, aspirasi, dan dokumentasi warga Blok D.', keywords: 'D-Connect, Blok D Nirwana Residence, informasi warga, agenda warga, transparansi dana, aspirasi warga' },
  { match: /^\/transparansi-dana/, title: 'Transparansi Dana | D-Connect', description: 'Pantau pemasukan, pengeluaran, dan saldo dana kegiatan Blok D secara transparan.', keywords: 'transparansi dana Blok D, laporan kas warga, dana kegiatan, iuran warga' },
  { match: /^\/data-warga\/?$/, title: 'Data Warga | D-Connect', description: 'Lihat status pembayaran Kas dan Iuran Sampah rumah Blok D untuk bulan lalu, bulan ini, atau bulan depan tanpa menampilkan nama warga.', keywords: 'data warga Blok D, pembayaran kas warga, iuran sampah, Nirwana Residence' },
  { match: /^\/agenda\/arsip\/?$/, title: 'Arsip Agenda | D-Connect', description: 'Telusuri kegiatan warga Blok D yang telah selesai.', keywords: 'arsip agenda Blok D, kegiatan warga, dokumentasi agenda' },
  { match: /^\/agenda/, title: 'Agenda Warga | D-Connect', description: 'Lihat agenda mendatang dan arsip kegiatan warga Blok D.', keywords: 'agenda warga Blok D, kegiatan Nirwana Residence, jadwal warga' },
  { match: /^\/aspirasi/, title: 'Aspirasi Warga | D-Connect', description: 'Sampaikan aspirasi lingkungan dan bantu pengurus memahami kebutuhan warga Blok D.', keywords: 'aspirasi warga Blok D, laporan lingkungan, saran warga, pengaduan warga' },
  { match: /^\/pengumuman\/arsip\/?$/, title: 'Arsip Info Warga | D-Connect', description: 'Baca kembali pengumuman warga yang masa tayangnya telah selesai.', keywords: 'arsip pengumuman warga, informasi Blok D, berita lingkungan' },
  { match: /^\/pengumuman/, title: 'Info Warga | D-Connect', description: 'Pengumuman dan informasi resmi terbaru dari pengurus Blok D.', keywords: 'pengumuman warga Blok D, info Nirwana Residence, berita warga' },
  { match: /^\/galeri/, title: 'Galeri Warga | D-Connect', description: 'Dokumentasi kegiatan dan kebersamaan warga Blok D.', keywords: 'galeri warga Blok D, foto kegiatan warga, dokumentasi Nirwana Residence' },
  { match: /^\/tentang/, title: 'Tentang Blok D | D-Connect', description: 'Visi, identitas, dan perjalanan komunitas Blok D Nirwana Residence.', keywords: 'tentang Blok D, Nirwana Residence, komunitas warga' },
  { match: /^\/system-information\/?$/, title: 'System Information | D-Connect', description: 'Informasi versi dan pembaruan platform D-Connect.', keywords: 'informasi sistem D-Connect, pembaruan platform warga' },
  { match: /^\/kebijakan-privasi\/?$/, title: 'Kebijakan Privasi | D-Connect', description: 'Penjelasan perlindungan dan pemisahan data warga pada D-Connect.', keywords: 'kebijakan privasi D-Connect, perlindungan data warga' },
  { match: /^\/ketentuan-penggunaan\/?$/, title: 'Ketentuan Penggunaan | D-Connect', description: 'Ketentuan penggunaan layanan komunitas D-Connect.', keywords: 'ketentuan penggunaan D-Connect, aturan layanan warga' },
  { match: /^\/login/, title: 'Masuk Pengurus | D-Connect', description: 'Halaman masuk aman untuk pengurus D-Connect.', keywords: 'login pengurus D-Connect', noindex: true },
]

export function RouteMeta() {
  const location = useLocation()

  useEffect(() => {
    applyPageMeta(routeMeta.find((item) => item.match.test(location.pathname)) ?? notFoundMeta, location.pathname)
  }, [location.pathname])

  return null
}
