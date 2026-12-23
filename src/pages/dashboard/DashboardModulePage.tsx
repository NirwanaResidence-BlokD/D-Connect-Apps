import { Construction, Database, Plus, ShieldCheck } from 'lucide-react'

const labels: Record<string, { title: string; description: string }> = {
  warga: { title: 'Data Warga', description: 'Kelola rumah, kepala keluarga aktif, kontak, dan histori penghuni secara privat.' },
  iuran: { title: 'Iuran Kas Warga', description: 'Catat Kas Bulanan dan Sampah per periode tanpa mengubah histori nominal.' },
  'dana-kegiatan': { title: 'Dana Kegiatan', description: 'Kelola kantong dana publik, transaksi, serta bukti pengeluaran.' },
  agenda: { title: 'Agenda', description: 'Buat agenda, status otomatis, notulen, dan dokumentasi kegiatan.' },
  absensi: { title: 'Absensi', description: 'Kelola kehadiran manual per rumah dan validasi QR prototype.' },
  aspirasi: { title: 'Aspirasi', description: 'Tinjau aspirasi anonim, berikan tanggapan resmi, dan kelola status.' },
  pengumuman: { title: 'Pengumuman', description: 'Terbitkan Info Warga, pin informasi penting, dan atur masa tayang.' },
  galeri: { title: 'Galeri', description: 'Susun album, cover, urutan foto, dan relasi dokumentasi agenda.' },
  media: { title: 'Galeri Media', description: 'Kelola gambar dan dokumentasi yang dipakai di berbagai halaman.' },
  sejarah: { title: 'Sejarah Blok D', description: 'Susun timeline perjalanan dan aset visual komunitas.' },
  'homepage-settings': { title: 'Pengaturan Beranda', description: 'Atur tulisan utama, urutan bagian, tampilan, dan pratinjau sebelum diterapkan.' },
  users: { title: 'Akun & Peran', description: 'Kelola akun pengurus, status, kata sandi, dan pembagian peran.' },
  roles: { title: 'Peran & Hak Akses', description: 'Atur bagian aplikasi yang dapat dibuka oleh setiap peran.' },
  'audit-log': { title: 'Riwayat Perubahan', description: 'Tinjau perubahan data penting beserta nilai sebelum dan sesudah.' },
  trash: { title: 'Data Terhapus', description: 'Pulihkan data yang dihapus atau hapus permanen dengan konfirmasi.' },
  settings: { title: 'Pengaturan Sistem', description: 'Kelola identitas, alamat, peta, pembayaran, dan nominal bawaan.' },
  'system-information': { title: 'Informasi Sistem', description: 'Kelola informasi versi dan catatan publik aplikasi.' },
}

export function DashboardModulePage({ module }: { module: string }) {
  const content = labels[module] ?? { title: 'Modul Dashboard', description: 'Modul ini sedang disiapkan.' }
  return (
    <section className="module-placeholder">
      <div className="module-placeholder__heading"><div><span>Fondasi modul</span><h2>{content.title}</h2><p>{content.description}</p></div><button className="dashboard-primary-action"><Plus size={18} /> Tambah Data</button></div>
      <div className="module-placeholder__panel"><span className="module-placeholder__icon"><Construction size={30} /></span><h3>Modul sedang disiapkan</h3><p>Halaman ini akan menampilkan daftar data dan formulir pengelolaan setelah modulnya diaktifkan.</p><div><span><Database size={17} /> Data tersimpan rapi</span><span><ShieldCheck size={17} /> Akses terkontrol</span></div></div>
    </section>
  )
}
