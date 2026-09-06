export const fundSummary = {
  slug: 'semarak-kemerdekaan-blok-d',
  title: 'Semarak Kemerdekaan Blok D',
  description: 'Gotong royong warga untuk rangkaian acara 17 Agustus 2026.',
  balance: 4_850_000,
  income: 7_250_000,
  expense: 2_400_000,
  target: 9_000_000,
  deadline: '14 Agustus 2026',
}

export const transactions = [
  { id: 1, direction: 'income', amount: 500_000, label: 'Donasi Warga', time: 'Hari ini, 10.42' },
  { id: 2, direction: 'expense', amount: 275_000, label: 'Konsumsi rapat', time: 'Kemarin, 19.15' },
  { id: 3, direction: 'expense', amount: 850_000, label: 'Pembelian dekorasi', time: '7 Agustus, 16.20' },
]

export const agendas = [
  {
    id: 1,
    day: '10',
    month: 'AGS',
    title: 'Rapat Persiapan HUT RI',
    time: '19.30 – 21.00 WIB',
    location: 'Pos Warga Blok D',
    reference: 'NRBD-RAPAT-10-08-2026',
    status: 'Akan Datang',
  },
  {
    id: 2,
    day: '14',
    month: 'AGS',
    title: 'Kerja Bakti Lingkungan',
    time: '07.00 – 10.00 WIB',
    location: 'Titik kumpul taman Blok D',
    reference: 'NRBD-KERBAK-14-08-2026',
    status: 'Akan Datang',
  },
  {
    id: 3,
    day: '17',
    month: 'AGS',
    title: 'Malam Puncak Kemerdekaan',
    time: '18.30 – 22.00 WIB',
    location: 'Lapangan Nirwana Residence',
    reference: 'NRBD-HUTRI-17-08-2026',
    status: 'Akan Datang',
  },
]

export const aspirations = [
  { id: 1, content: 'Mohon penambahan lampu di area tikungan D18 agar lebih aman saat malam.', score: 24, age: '2 jam lalu' },
  { id: 2, content: 'Usulan jadwal kerja bakti dibuat rutin setiap bulan dengan pembagian area.', score: 18, age: 'Kemarin' },
  { id: 3, content: 'Perlu penanda kecepatan kendaraan di akses masuk Blok D.', score: 15, age: '2 hari lalu' },
  { id: 4, content: 'Sediakan sudut baca kecil di pos warga untuk anak-anak.', score: 11, age: '3 hari lalu' },
]

export const announcements = [
  {
    id: 1,
    pinned: true,
    title: 'Pendataan ulang nomor kontak warga',
    excerpt: 'Pengurus sedang memperbarui data kontak untuk keperluan administrasi internal.',
    date: '8 Agustus 2026',
  },
  {
    id: 2,
    pinned: false,
    title: 'Perubahan jadwal pengangkutan sampah',
    excerpt: 'Mulai pekan depan pengangkutan dilakukan setiap Selasa, Kamis, dan Sabtu pagi.',
    date: '7 Agustus 2026',
  },
  {
    id: 3,
    pinned: false,
    title: 'Penggunaan area parkir saat kegiatan warga',
    excerpt: 'Mohon kendaraan tidak diparkir di area lapangan pada 16–17 Agustus.',
    date: '6 Agustus 2026',
  },
]

export const historyItems = [
  { year: '2018', month: 'Januari', title: 'Awal penghuni Blok D', description: 'Rumah-rumah pertama mulai dihuni dan lingkungan bertumbuh.' },
  { year: '2020', month: 'Agustus', title: 'Tradisi warga dimulai', description: 'Kegiatan kemerdekaan menjadi ruang kebersamaan lintas keluarga.' },
  { year: '2023', month: 'Maret', title: 'Pengurus lingkungan terbentuk', description: 'Administrasi dan agenda warga mulai dikelola lebih terstruktur.' },
  { year: '2026', month: 'Agustus', title: 'D-Connect diluncurkan', description: 'Informasi, transparansi, dan arsip komunitas hadir dalam satu platform.' },
]

export const galleryCards = [
  { id: 1, slug: 'kerja-bakti-agustus-2026', title: 'Kerja Bakti Agustus 2026', className: 'gallery-shot gallery-shot--one' },
  { id: 2, slug: 'persiapan-hut-ri', title: 'Persiapan HUT RI', className: 'gallery-shot gallery-shot--two' },
  { id: 3, slug: 'rapat-warga', title: 'Rapat Warga', className: 'gallery-shot gallery-shot--three' },
  { id: 4, slug: 'taman-blok-d', title: 'Taman Blok D', className: 'gallery-shot gallery-shot--four' },
]
