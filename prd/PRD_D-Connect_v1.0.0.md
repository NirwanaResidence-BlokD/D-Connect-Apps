# PRD — D-Connect

**Product Name:** D-Connect  
**Tagline:** Digital Community Platform for Blok D  
**Project:** Perumahan Nirwana Residence — Blok D  
**Document Version:** 1.0.0  
**Product Version Target:** v1.0.0  
**Status:** Ready for Development  
**Primary Language:** Bahasa Indonesia  
**Primary Device:** Mobile-first (Android mid-range), lalu iPhone, laptop/desktop  
**Last PRD Consolidation:** 8 Agustus 2026

---

## 1. Ringkasan Produk

D-Connect adalah platform komunitas digital untuk warga Blok D Perumahan Nirwana Residence. Produk ini bukan sekadar website profil, melainkan **live community dashboard** yang berfungsi sebagai pusat informasi, transparansi dana kegiatan, agenda warga, aspirasi publik, dokumentasi, sejarah lingkungan, serta administrasi internal pengurus.

Tujuan utama D-Connect:

1. Membuat profil digital Blok D yang modern, mudah diakses, dan memiliki identitas sendiri.
2. Meningkatkan transparansi penggunaan dana kegiatan warga.
3. Memusatkan agenda, pengumuman, aspirasi, dokumentasi, dan informasi lingkungan.
4. Membantu pengurus mendata warga dan iuran privat secara rapi.
5. Membuat aktivitas Blok D mudah dilacak, didokumentasikan, dan diwariskan sebagai arsip komunitas.
6. Memberikan pengalaman seperti aplikasi komunitas modern, bukan website RT/perumahan yang terasa statis.
7. Tetap ringan pada HP warga dan jaringan 4G biasa.

### Prinsip Produk

- **Transparan:** data publik yang memang perlu diketahui warga ditampilkan jelas.
- **Privacy-first:** data pribadi warga dan iuran individual tidak pernah ditampilkan publik.
- **Realtime:** perubahan penting seperti dana kegiatan, agenda, aspirasi, dan pengumuman dapat muncul tanpa refresh.
- **Mobile-first:** mayoritas warga diasumsikan mengakses melalui HP.
- **Mudah dipahami:** bahasa dashboard harus sederhana dan tidak teknis.
- **Permission-based:** hak akses pengurus selalu ditentukan oleh Superadmin.
- **Modern Residential + Premium SaaS:** visual terasa modern, premium, ramah, dan tetap relevan dengan identitas perumahan.
- **Ringan:** media teroptimasi, lazy loading, cache ringan, dan animasi adaptif.

---

## 2. Scope v1.0.0

### Termasuk dalam v1

- Homepage publik D-Connect.
- Transparansi Dana publik.
- Agenda warga + arsip.
- Absensi manual pengurus + QR check-in prototype/opsional.
- Aspirasi Warga anonim publik.
- Pengumuman admin / Info Warga publik.
- Statistik publik.
- Visi & Misi.
- Sejarah Blok D.
- Galeri per album.
- Maps/lokasi.
- Data Warga privat.
- Iuran Warga privat (Kas Bulanan + Sampah).
- Dashboard Superadmin & Pengurus.
- Role & Permission.
- Audit Log.
- Trash/Recycle Bin.
- Media Library.
- Homepage Settings.
- System Settings.
- System Information publik.
- PWA / Add to Home Screen.
- SEO + Open Graph.
- Kebijakan Privasi + Ketentuan Penggunaan.
- Maintenance mode.
- Import Data Warga via Excel/CSV.
- Export laporan tertentu ke Excel/PDF.

### Tidak termasuk / ditunda setelah v1

- Login warga.
- Push notification.
- 2FA.
- Forgot password otomatis via email.
- Pembayaran otomatis dengan webhook/polling.
- Konfirmasi pembayaran otomatis dari QRIS/bank.
- Video upload ke D-Connect.
- Staging environment permanen pada fase development awal.
- CAPTCHA.
- Download original foto.
- Sistem payment gateway.
- Komentar antarwarga pada Aspirasi.

---

## 3. Identitas & Branding

### 3.1 Nama

**D-Connect**

### 3.2 Tagline

**Digital Community Platform for Blok D**

### 3.3 Arah Visual

Kombinasi:

- Modern Residential.
- Premium SaaS.
- Mobile application feel.
- Background utama putih terang.
- Soft green sebagai primary brand color.
- Orange sebagai accent color.
- Putih untuk clean/transparency.
- Dashboard: off-white + white card + green primary + orange accent.

Proporsi visual homepage yang disarankan:

- ~70% white.
- ~25% green.
- ~5% orange accent.

Theme warna dikunci di source code untuk menjaga konsistensi brand dan tidak dapat diubah dari dashboard.

### 3.4 Logo

Filosofi logo D-Connect:

- **Rumah:** Nirwana Residence / lingkungan hunian.
- **D:** Blok D.
- **Connected nodes:** warga yang terhubung.
- **Hijau:** lingkungan, pertumbuhan, kehidupan.
- **Putih:** transparansi dan keterbukaan.

Logo baru harus tetap dapat diposisikan sebagai evolusi/remix identitas visual Blok D yang telah dibuat warga, bukan identitas yang sepenuhnya memutus hubungan dengan logo lama.

---

## 4. Arsitektur Teknologi

### 4.1 Stack Utama

**Frontend**
- React.
- TypeScript.
- Vite.

**Styling**
- Tailwind CSS.
- Custom D-Connect Design System.

**Animation**
- Motion for React / library setara yang ringan.
- Scroll-triggered animation.
- Micro-interaction.
- Count-up / number transition.
- Parallax ringan.
- Respect `prefers-reduced-motion`.

**PWA**
- `vite-plugin-pwa` atau implementasi setara.
- Add to Home Screen.
- App shell.
- Cache ringan untuk data terakhir yang pernah dibuka.

**Hosting**
- Netlify.

**Backend**
- Supabase.

**Supabase Components**
- PostgreSQL.
- Auth.
- Realtime.
- Storage.
- Row Level Security.
- Role/permission layer pada aplikasi + database.

### 4.2 Deployment

Alur utama:

```text
Git Repository
      |
      v
   Netlify
      |
      v
D-Connect Frontend
      |
      +----> Supabase PostgreSQL
      +----> Supabase Auth
      +----> Supabase Realtime
      +----> Supabase Storage
```

Staging environment tidak wajib pada fase awal development. Staging dapat ditambahkan ketika production sudah aktif dan terdapat perubahan besar.

---

## 5. User & Access Model

D-Connect v1 memiliki tiga tier akses konseptual.

### 5.1 Publik / Warga

Tidak perlu login pada v1.

Dapat mengakses:

- Homepage.
- Transparansi Dana.
- Agenda publik.
- Arsip agenda.
- Aspirasi Warga.
- Info Warga.
- Galeri.
- Statistik.
- Visi & Misi.
- Sejarah.
- Maps.
- System Information.
- Legal pages.
- Upvote/downvote Aspirasi.

Tidak dapat mengakses:

- Nama Kepala Keluarga.
- WhatsApp.
- Nomor Darurat.
- Iuran individual.
- Absensi lengkap.
- Audit Log.
- Role/Permission.
- Data internal pengurus.
- Data transaksi privat per rumah.

### 5.2 Pengurus

Pengurus login menggunakan email + password.

Role dapat berupa:

- Bendahara.
- Korling.
- Sekretaris.
- Role custom lain.

Tidak ada hardcode bahwa satu role selalu memiliki semua fitur tertentu. Seluruh permission dapat dikonfigurasi oleh Superadmin.

### 5.3 Superadmin

Memiliki akses penuh.

Hanya Superadmin yang dapat:

- Membuat akun pengurus.
- Membuat role baru.
- Mengatur permission per role.
- Menonaktifkan akun.
- Reset password.
- Mencabut role/permission.
- Melihat Audit Log.
- Mengakses Trash/Recycle Bin.
- Mengubah Homepage Settings.
- Mengubah System Settings.
- CRUD System Information.
- Mengatur maintenance mode.

Superadmin bypass seluruh permission aplikasi.

---

## 6. Authentication

### 6.1 Login

Metode:

- Email + Password.

### 6.2 Pembuatan Akun Pengurus

Superadmin dapat membuat akun pengurus langsung dengan:

- Email.
- Password final/paten.
- Role.

Tidak menggunakan credential sementara.

### 6.3 Password

- Pengurus boleh mengganti password sendiri.
- v1 tidak memiliki forgot password via email.
- Jika pengurus lupa password, harus menghubungi Superadmin.
- Superadmin dapat reset password.

### 6.4 Session

- Session dashboard maksimal 8 jam.
- Setelah batas waktu, pengguna harus login kembali.

### 6.5 2FA

Tidak digunakan pada v1.

---

# 7. Information Architecture Publik

## 7.1 Navbar Desktop

Gaya navbar:

- Floating/mengambang.
- Rounded/pill container.
- Tidak menempel ke tepi viewport.
- Sticky/fixed ketika scroll.
- Semi-transparent/glass ketika di posisi atas.
- Menjadi lebih solid setelah scroll.
- Active menu menggunakan soft rounded pill.
- Icon + tulisan **D-Connect** di kiri.
- Menu di tengah.
- Tombol **Masuk** di kanan.

Menu utama:

1. Beranda.
2. Kas.
3. Agenda.
4. Galeri.
5. Tentang.
6. Aspirasi.
7. Masuk.

Catatan:
- Label **Kas** mengarah ke area/halaman Transparansi Dana.
- Menu navbar fixed, bukan drag-and-drop dari dashboard.

## 7.2 Navbar Mobile

Tidak memaksa semua menu desktop tampil.

Default:

```text
[ Logo D-Connect ]                [ Menu ]
```

Ketika menu ditekan:

- Muncul drawer/bottom sheet.
- Touch target besar.
- Nyaman untuk penggunaan satu tangan.
- Tombol Masuk tetap mudah ditemukan.

---

# 8. Homepage Publik

Homepage adalah **live community dashboard**, bukan landing page statis.

## 8.1 Hero

Konten default:

**Heading**
> Selamat Datang di D-Connect

**Tagline**
> Digital Community Platform for Blok D

**Deskripsi**
> Tempat di mana seluruh warga Blok D dapat beraspirasi, berdiskusi, memperoleh informasi, dan bersama-sama membangun lingkungan yang lebih baik melalui satu platform digital.

**Deskripsi platform**
> Portal digital resmi Blok D Perumahan Nirwana Residence yang menghadirkan transparansi kas/dana kegiatan, agenda kegiatan warga, pengumuman, administrasi lingkungan, serta berbagai layanan digital dalam satu platform.

Hero memakai:

- Text besar.
- Visual abstrak.
- Visual mengambil bahasa bentuk logo: rumah, D, connection nodes, curve, green gradient, orange accent.
- Layout visual dikunci di code.
- Konten teks dapat diubah Superadmin.
- Hero tidak dapat disembunyikan atau dipindahkan.

## 8.2 Urutan Section Default

Urutan default homepage:

1. Floating Navbar.
2. Hero.
3. Transparansi Dana.
4. Agenda.
5. Aspirasi Warga.
6. Info Warga.
7. Statistik Blok D.
8. Visi & Misi.
9. Sejarah Blok D.
10. Galeri.
11. Maps.
12. Footer.

Section 3–11 dapat diubah urutannya melalui Homepage Settings.

Hero dan Footer fixed.

---

# 9. Transparansi Dana Publik

## 9.1 Pemisahan Sistem Keuangan

D-Connect memiliki dua sistem yang tidak boleh dicampur:

### A. Iuran Warga Privat

Untuk pendataan internal Korling:

- Kas Bulanan.
- Sampah.
- Per rumah.
- Tidak publik.

### B. Dana Kegiatan Publik

Untuk transparansi penggalangan dan penggunaan dana kegiatan:

- Dikelola Bendahara/pengurus berizin.
- Ditampilkan publik.
- Realtime.
- Tidak menampilkan nama penyumbang/warga.

## 9.2 Struktur Dana Kegiatan

Setiap kegiatan memiliki kantong dana terpisah.

Contoh:

- 17 Agustus 2026.
- Perbaikan Pos.
- Pengecatan Gapura.
- Kegiatan sosial.

Data:

- Nama kegiatan.
- Slug.
- Deskripsi.
- Target dana opsional.
- Deadline opsional.
- Saldo.
- Total pemasukan.
- Total pengeluaran.
- Metode pembayaran.
- Transaksi.
- Bukti transaksi opsional.
- Created/updated metadata.

Tidak membutuhkan lifecycle status khusus.

## 9.3 Homepage Transparansi Dana

Homepage menampilkan:

- Kegiatan terbaru secara otomatis.
- 1 highlight utama.
- Beberapa card kegiatan lain bila relevan.
- Saldo.
- Total uang masuk.
- Total uang keluar.
- Live transaction feed.

Contoh:

```text
Saldo
Rp4.850.000

Uang Masuk
+ Rp7.250.000

Uang Keluar
- Rp2.400.000
```

Feed:

```text
+ Rp500.000 — Donasi Warga
- Rp275.000 — Konsumsi Rapat
- Rp850.000 — Pembelian Dekorasi
```

Jika tidak ada Dana Kegiatan aktif, section homepage otomatis disembunyikan.

## 9.4 Privasi Transaksi

Publik hanya melihat:

- Nominal.
- Deskripsi.
- Arah transaksi.
- Tanggal/waktu yang relevan.

Publik tidak melihat:

- Nama warga.
- Nomor rumah.
- Identitas penyumbang.

Kategori sumber pemasukan dapat menggunakan kategori umum seperti:

- Donasi Warga.
- Sponsor.
- Sumber umum lain.

## 9.5 Bukti Pengeluaran

- Mendukung upload nota/foto.
- Opsional.
- Dapat ditampilkan publik bila diizinkan.

## 9.6 Sisa Saldo

Setelah kegiatan selesai, Bendahara dapat memilih:

1. Tetap menjadi saldo kegiatan.
2. Dipindah ke kegiatan lain.
3. Dipindah ke kas umum publik.

## 9.7 Pembayaran Publik

Homepage/detail dapat menampilkan:

- QRIS statis.
- DANA.
- Bank/VA.

Konfigurasi:

- Ada default global.
- Dapat dioverride per kegiatan.

Tidak ada:

- Webhook.
- Polling pembayaran.
- Rekonsiliasi otomatis.
- Konfirmasi otomatis warga.

Bendahara melakukan update manual setelah mengecek pembayaran.

---

# 10. Agenda Warga

## 10.1 Data Agenda

Field utama:

- Judul.
- Slug.
- Deskripsi.
- Lokasi.
- Penanggung jawab.
- `start_at`.
- `end_at`.
- Reference code.
- Recurrence opsional.
- Visibility publik.
- Notulen.
- Relasi galeri.
- QR check-in prototype.

## 10.2 Reference Code

Format human-readable:

```text
NRBD-{KATEGORI}-{DD}-{MM}-{YYYY}
```

Contoh:

```text
NRBD-RAPAT-01-08-2026
NRBD-KERBAK-17-08-2026
NRBD-ARISAN-12-09-2026
```

NRBD = Nirwana Residence Blok D.

Database tetap menggunakan internal ID/UUID sebagai primary key.

Reference code hanya untuk manusia/administrasi.

## 10.3 Status Agenda

Status dihitung otomatis:

- **Akan Datang:** current time < `start_at`.
- **Berlangsung:** `start_at` <= current time <= `end_at`.
- **Selesai:** current time > `end_at`.

Countdown mengarah ke `start_at`.

Saat countdown mencapai 0, status menjadi **Berlangsung**, bukan langsung Selesai.

Setelah `end_at`, status menjadi **Selesai**.

Tampilan tanggal harus dapat menampilkan:

- Hari.
- Tanggal.
- Bulan.
- Tahun.
- Jam mulai.
- Jam selesai.

## 10.4 Agenda Berulang

Didukung tetapi opsional.

## 10.5 Homepage Agenda

- Menampilkan 3 agenda mendatang.
- Gaya feed modern.
- Jika tidak ada agenda, section tetap tampil dengan:
  > Belum ada agenda terdekat

## 10.6 Arsip Agenda

Agenda selesai:

- Masuk halaman arsip.
- Tetap dapat dilihat warga.
- Ditandai status Selesai.
- Menjadi bagian riwayat kegiatan Blok D.

## 10.7 Detail & Share

Setiap agenda memiliki URL shareable:

```text
/agenda/{slug}
```

Halaman detail memiliki tombol **Bagikan ke WhatsApp**.

## 10.8 Notulen

Agenda dapat memiliki notulen.

Hak menulis notulen ditentukan melalui permission oleh Superadmin.

Role seperti:

- Sekretaris.
- Bendahara.
- Korling.

dapat diberi permission tersebut.

Konten notulen mendukung autosave draft.

## 10.9 Dokumentasi Agenda

Setelah agenda selesai:

- Dapat dibuat album dokumentasi.
- Galeri agenda dianggap penting untuk arsip/kenang-kenangan warga.

---

# 11. Absensi Agenda

## 11.1 Metode Utama

Absensi v1 menggunakan pencatatan manual oleh pengurus yang memiliki permission.

Sumber daftar peserta berasal dari Data Warga.

Status dapat berupa:

- Hadir.
- Izin.
- Tidak hadir / belum hadir.

## 11.2 QR Check-in

Setiap agenda dapat memiliki QR unik.

QR bersifat:

- Opsional.
- Prototype pada v1.
- Bisa ditampilkan/dibagikan saat acara.
- Tidak menjadi satu-satunya sumber kebenaran.

Karena warga v1 tidak login, implementasi QR harus dianggap sebagai helper/check-in request. Pengurus tetap dapat memvalidasi dan mengoreksi kehadiran manual.

## 11.3 Privasi

Absensi lengkap tidak tampil publik.

Publik hanya boleh melihat agregat bila dibutuhkan, misalnya:

```text
32 dari 40 rumah hadir
Tingkat kehadiran 80%
```

Tidak boleh menampilkan:

- Nama yang tidak hadir.
- Alasan tidak hadir.
- Riwayat absensi individual.
- Data pribadi.

---

# 12. Aspirasi Warga

## 12.1 Akses

- Publik.
- Tanpa login.
- Boleh anonim.
- Tidak wajib mengisi nama, nomor rumah, WhatsApp, atau identitas lain.

## 12.2 Form

Satu form bebas tanpa kategori.

Field minimal:

- Isi aspirasi.
- Foto/lampiran opsional.

## 12.3 Publishing

Setelah submit:

- Aspirasi langsung tampil realtime.
- Pengurus dapat menyembunyikan/private.
- Pengurus dapat soft delete.

## 12.4 Status

Hanya tiga status:

1. Baru.
2. Selesai.
3. Ditutup.

`Ditutup` berarti aspirasi ditutup/ditanggapi dan tetap tersimpan di backend sebagai riwayat.

## 12.5 Tanggapan Pengurus

Pengurus dapat memberikan tanggapan resmi di bawah aspirasi.

Contoh:

> Tanggapan Pengurus: Akan dibahas pada rapat warga berikutnya.

Tidak ada komentar warga lain pada v1.

## 12.6 Voting

Warga dapat:

- Upvote.
- Downvote.

Tujuan:

- Menentukan prioritas isu yang dirasakan warga.
- Membantu pengurus melihat aspirasi dengan dukungan terbesar.

Tanpa login:

- Satu browser/device hanya boleh satu vote per aspirasi secara best-effort.
- Menggunakan local token + server-side guard ringan.
- Sistem tidak mengklaim sebagai identitas kuat dan tetap dapat memiliki keterbatasan jika browser storage dihapus.

## 12.7 Homepage

Homepage menampilkan:

- Maksimal 4 aspirasi.
- Aspirasi dengan status **Baru**.
- Diurutkan dari skor vote tertinggi.
- Tidak ada manual pin.
- Tombol **Lihat Semua Aspirasi**.

## 12.8 Halaman Aspirasi

Default:

- Urutan Terbaru.

Mendukung filter yang relevan seperti:

- Terbaru.
- Prioritas/populer.
- Baru.
- Selesai.
- Ditutup.

## 12.9 Anti-Spam

Submit aspirasi:

- Maksimal 1 kali per hari per device/session/token ringan.
- Tanpa CAPTCHA.
- Gunakan:
  - rate limit,
  - honeypot,
  - cooldown,
  - server-side guard.

---

# 13. Pengumuman / Info Warga

## 13.1 Penamaan

Dashboard:

**Pengumuman**

Publik:

**Info Warga**

## 13.2 Model

Satu kategori umum.

Tidak perlu urgency level khusus.

Field:

- Judul.
- Slug.
- Isi.
- Gambar/lampiran opsional.
- Pin.
- Masa tayang opsional.
- Publish state.
- Created/updated metadata.

## 13.3 Pin

Pengumuman dapat dipin.

Pinned selalu diprioritaskan paling atas.

## 13.4 Masa Tayang

Opsional.

Jika masa tayang habis:

- Pengumuman masuk arsip.
- Tidak perlu dihapus.

## 13.5 Homepage

Menampilkan 3 terbaru termasuk pinned.

## 13.6 Realtime

Publish/update pengumuman harus dapat muncul tanpa refresh.

## 13.7 Detail & Share

Setiap pengumuman memiliki URL shareable.

Contoh:

```text
/pengumuman/{slug}
```

Halaman detail memiliki tombol:

**Bagikan ke WhatsApp**

---

# 14. Statistik Blok D

Statistik publik yang disepakati:

- Jumlah rumah.
- Rumah dihuni.
- Total agenda tahun berjalan.
- Kegiatan selesai.
- Aspirasi terselesaikan.

Tidak menampilkan jumlah/identitas detail anggota keluarga.

---

# 15. Visi & Misi

Visi & Misi tampil publik.

Superadmin dapat mengubah:

- Teks visi.
- Daftar misi.
- Urutan misi.

Contoh arah visi:

> Mewujudkan lingkungan Blok D yang aman, harmonis, transparan, aktif, dan terhubung melalui pemanfaatan teknologi.

---

# 16. Sejarah Blok D

## 16.1 Konsep

Bagian sejarah menjadi storytelling visual, bukan hanya paragraf.

Arah desain:

- Timeline perjalanan.
- Jalur seperti aspal/jalan.
- Bentuk zig-zag/berbelok.
- Marker di setiap momen sejarah.
- Visual 3D/vector muncul di titik tertentu.
- Animasi mengikuti scroll.

## 16.2 Data Timeline

Setiap item:

- Bulan.
- Tahun.
- Judul.
- Deskripsi.
- Aset visual 3D/vector opsional.
- Urutan.

CRUD melalui dashboard.

## 16.3 Media Sejarah

Aset 3D/vector dapat diupload dari dashboard.

Sistem harus:

- Membatasi ukuran.
- Membatasi dimensi.
- Menormalkan aspect ratio bila diperlukan.
- Menghindari overlay berlebihan.
- Responsive di mobile.
- Lazy load aset berat.

---

# 17. Galeri

## 17.1 Struktur

Galeri berdasarkan album/kegiatan.

Contoh:

- Kerja Bakti Agustus 2026.
- Rapat Warga.
- 17 Agustus 2026.

Album dapat terhubung ke Agenda.

## 17.2 Album

Data:

- Judul.
- Slug.
- Deskripsi.
- Cover.
- Draft/Publik.
- Batas jumlah foto opsional.
- Relasi Agenda opsional.
- Created/updated metadata.

## 17.3 Homepage

- Menampilkan 1 album terbaru.
- Gaya premium highlight story:
  - 1 foto besar.
  - beberapa foto kecil.
  - nama kegiatan.
  - tanggal.
- Tombol **Lihat Semua Galeri**.

## 17.4 Detail Album

Pola:

```text
Album Cards
    |
    v
Detail Album
    |
    v
Grid / Lightbox
```

Mendukung:

- Fullscreen lightbox.
- Swipe kiri/kanan di mobile.
- Share.
- Tidak ada download original pada v1.

## 17.5 Upload

Pengurus dapat:

- Upload banyak foto sekaligus.
- Melihat progress upload.
- Menentukan cover.
- Drag-and-drop urutan foto.
- Menambah caption opsional.

## 17.6 Share

Setiap album memiliki URL:

```text
/galeri/{slug}
```

dan tombol share WhatsApp.

---

# 18. Media Pipeline & Storage

## 18.1 Aturan Global Gambar

Berlaku untuk semua modul:

- Galeri.
- Agenda.
- Aspirasi.
- Pengumuman.
- Bukti transaksi.
- Sejarah.
- Media lain.

Aturan:

- File sumber maksimal 10 MB.
- Gambar dikompresi.
- Dikonversi ke WebP.
- Resize otomatis.
- Tidak menyimpan file source besar jika tidak diperlukan.

## 18.2 Variants

Sistem membuat beberapa ukuran:

- Thumbnail.
- Preview/card.
- Full optimized.

Full optimized:

- Maksimal ±1920px pada sisi terpanjang.

Target ukuran yang ideal, bukan batas keras:

- Thumbnail: ±80–150 KB.
- Preview: ±150–350 KB.
- Full optimized: ±300–700 KB.

Target dapat disesuaikan terhadap kualitas visual.

## 18.3 Metadata Foto

Database cukup menyimpan:

- Width.
- Height.
- Tanggal upload.
- Uploader.
- Caption opsional.
- Storage path/URL.
- Module/source relation.

File disimpan di Supabase Storage.

Database tidak menyimpan binary file.

## 18.4 System Assets

Aset seperti:

- Logo.
- QRIS.
- Favicon.
- Banner default.
- UI assets.
- 3D/vector tertentu.

disimpan di folder/bucket terpisah seperti:

```text
system-assets/
```

## 18.5 Soft Delete Media

Foto di-soft-delete lebih dulu.

Pembersihan file fisik storage dapat dilakukan terpisah oleh Superadmin/proses maintenance.

## 18.6 Media Library

Dashboard memiliki menu Media Library untuk role berizin.

Menampilkan:

- Seluruh media.
- Ukuran.
- Asal modul.
- Penggunaan storage.
- Metadata relevan.

---

# 19. Data Warga

## 19.1 Privasi

Data Warga sepenuhnya private.

Tidak boleh tersedia di public endpoint.

## 19.2 Satu Rumah

Satu nomor rumah memiliki satu kepala keluarga aktif pada satu waktu.

Jika penghuni berganti:

- Data lama tidak ditimpa.
- Masuk histori penghuni.

## 19.3 Format Nomor Rumah

Format resmi:

```text
D1
D2
D3
...
```

## 19.4 Field Data Warga

Minimal:

- Nomor rumah.
- Nama Kepala Keluarga.
- WhatsApp opsional.
- Nomor Darurat opsional.
- Status Rumah.
- Data keluarga opsional.

Status Rumah:

- Dihuni.
- Kosong.
- Disewakan.
- Nonaktif.

Data keluarga opsional:

- Pasangan.
- Jumlah anak/anggota keluarga.

Contoh:

```text
Kepala Keluarga: Bapak X
Pasangan: 1
Anak: 2
```

## 19.5 Import

Superadmin dapat import Data Warga awal melalui:

- Excel.
- CSV.

## 19.6 Delete

Menggunakan soft delete.

Histori iuran lama tidak boleh hilang karena data warga dihapus/nonaktif.

---

# 20. Iuran Warga Privat

## 20.1 Tujuan

Iuran Warga adalah alat pendataan internal Korling/pengurus.

Tidak ditampilkan publik.

## 20.2 Jenis

### Kas Bulanan

- Wajib.
- Default awal Rp30.000/bulan.
- Nominal dapat diubah mulai periode tertentu.
- Perubahan nominal tidak mengubah histori lama.

### Sampah

- Opsional/tidak wajib.
- Default awal Rp25.000/bulan.
- Memiliki toggle per rumah:
  > Ikut Iuran Sampah: Ya/Tidak

Pembukuan Sampah terpisah dari Kas Bulanan.

## 20.3 Status

Kas Bulanan:

- Lunas.
- Belum Bayar.

Sampah:

- Jika dibayar: tercatat Lunas.
- Jika tidak dibayar: tidak perlu diberi status/tunggakan.

Sampah tidak pernah disebut "tunggakan".

## 20.4 Data Pembayaran

Saat ditandai Lunas, simpan:

- Rumah.
- Jenis iuran.
- Periode.
- Nominal.
- Tanggal bayar.
- Metode.
- Pencatat.
- Catatan opsional.

Tanggal bayar:

- Diisi otomatis.
- Dapat diedit jika user memiliki permission.

Metode:

- Cash ke Korling.
- Transfer ke Korling.

## 20.5 Multi-Bulan

Mendukung pembayaran beberapa bulan sekaligus.

Contoh flow:

```text
Pilih D12
-> Kas Bulanan
-> Pilih Agustus, September, Oktober
-> Tandai Lunas
```

## 20.6 Koreksi

User berizin dapat membatalkan Lunas menjadi Belum Bayar.

Perubahan masuk Audit Log.

## 20.7 Tunggakan

Untuk Kas Bulanan:

Dashboard otomatis menghitung:

```text
D12
Menunggak 3 bulan
Rp90.000
```

## 20.8 Dashboard Korling

Ringkasan:

- Total rumah.
- Kas lunas bulan ini.
- Kas belum bayar.
- Total Kas tercatat.
- Pembayaran terbaru.
- Shortcut Checklist Iuran.

## 20.9 WhatsApp Manual

Korling dapat melihat nomor WhatsApp dan menekan tombol:

**Hubungi via WhatsApp**

Tidak ada pengiriman otomatis.

Template formal awal:

> Selamat malam Bapak/Ibu. Izin mengingatkan bahwa iuran Kas Blok D untuk periode {periode} masih tercatat belum lunas. Apabila pembayaran sudah dilakukan, mohon dapat menginformasikan kepada Korling untuk dilakukan pengecekan. Terima kasih atas perhatian dan kerja samanya.

Template dapat disesuaikan di implementasi.

## 20.10 Export

Wajib mendukung Excel/PDF untuk:

- Rekap Kas per bulan.
- Daftar belum bayar Kas.
- Riwayat satu rumah.
- Rekap Sampah.
- Rekap seluruh periode.

PDF memiliki:

- Logo/identitas D-Connect.
- Nirwana Residence Blok D.
- Judul laporan.
- Periode.
- Tanggal/jam cetak.
- Nama pengurus yang mencetak.

---

# 21. Dashboard Admin/Pengurus

## 21.1 Layout Desktop

- Sidebar kiri selalu full.
- Topbar atas.
- Content area kanan.
- Breadcrumb.
- Light mode only.

## 21.2 Layout Mobile

- Sidebar menjadi drawer/hamburger.
- Tabel menjadi card/list bila diperlukan.
- Filter menggunakan bottom sheet.
- Quick action menjadi grid/button yang nyaman disentuh.
- Form menggunakan bottom sheet/modal besar.

## 21.3 Sidebar Superadmin

Urutan:

1. Dashboard.
2. Data Warga.
3. Iuran Warga.
4. Dana Kegiatan.
5. Agenda.
6. Absensi.
7. Aspirasi.
8. Pengumuman.
9. Galeri.
10. Media Library.
11. Sejarah Blok D.
12. Homepage Settings.
13. User & Role.
14. Audit Log.
15. Trash.
16. System Settings.
17. System Information.

Menu yang tidak diizinkan untuk suatu role:

- Disembunyikan total.
- Tidak ditampilkan disabled.

## 21.4 Dashboard Overview

Menampilkan:

- Total rumah.
- Kas bulan ini.
- Dana kegiatan aktif.
- Agenda terdekat.
- Aspirasi baru.
- Pengumuman aktif.
- Aktivitas terbaru.

Tidak perlu card storage media.

## 21.5 Quick Actions

Tampil sesuai permission, contoh:

- Tambah Agenda.
- Tambah Transaksi.
- Checklist Iuran.
- Buat Pengumuman.
- Upload Galeri.

## 21.6 Activity Feed

Dashboard utama memiliki feed aktivitas:

```text
Bendahara menambahkan pengeluaran Rp250.000
Korling menandai D12 lunas
Sekretaris membuat agenda baru
Superadmin mengubah permission
```

## 21.7 Global Search

Topbar mendukung pencarian lintas data yang user tersebut berhak akses:

- D12.
- Nama warga.
- Agenda.
- Aspirasi.
- Transaksi.

Global search harus menghormati permission dan tidak membocorkan data dari modul yang tidak diizinkan.

## 21.8 Notification Center

Icon lonceng.

Notifikasi disesuaikan dengan permission role.

Contoh:

- Aspirasi baru.
- Agenda mendekat.
- Upload gagal.
- Perubahan data penting.
- Alert operasional terkait modul yang diizinkan.

## 21.9 Pattern Tabel

Semua tabel mengikuti pola konsisten:

- Search.
- Filter.
- Sort.
- Pagination.
- Bulk action.
- Export jika relevan.

## 21.10 Bulk Actions

Didukung sejak v1.

Contoh:

- Tandai beberapa pembayaran.
- Export beberapa data.
- Publish beberapa album.
- Archive beberapa pengumuman.

## 21.11 Form CRUD

Default edit form:

- Modal/bottom sheet besar.
- Muncul dari bawah.
- Area konsisten.
- Dioptimalkan agar keyboard mobile tidak menyebabkan zoom/layout shift.

Untuk konten panjang:

- Autosave draft.

## 21.12 Bahasa UI

Harus menggunakan Bahasa Indonesia sederhana.

Gunakan:

- Tambah Data.
- Simpan.
- Simpan Perubahan.
- Hapus.
- Arsipkan.
- Hak Akses.
- Tandai Lunas.
- Pilih Beberapa.
- Kembalikan Data.

Hindari istilah teknis yang tidak perlu.

---

# 22. Role & Permission

## 22.1 Konsep

Role hanya kumpulan permission.

Superadmin menentukan menu/tugas yang aktif untuk setiap role.

## 22.2 Contoh Permission Keys

```text
residents.view
residents.create
residents.update
residents.delete

dues.view
dues.manage
dues.export

funds.view
funds.create
funds.update
funds.delete

agenda.view
agenda.create
agenda.update
agenda.delete

attendance.manage

minutes.view
minutes.manage

aspiration.view
aspiration.manage
aspiration.hide
aspiration.delete

announcements.view
announcements.manage

gallery.view
gallery.manage

history.manage

media.view
media.manage

users.manage
roles.manage
permissions.manage

homepage.manage
settings.manage
system_info.manage

audit.view
trash.manage
```

Nama implementasi final dapat disesuaikan, tetapi pola permission granular harus dipertahankan.

## 22.3 Default Template Role

### Bendahara

Default fokus:

- Dana Kegiatan.
- Transaksi.
- Bukti pengeluaran.
- Modul tambahan sesuai permission.

### Korling

Default fokus:

- Data Warga.
- Iuran Warga.
- Absensi.
- Aspirasi.

### Sekretaris

Default fokus:

- Agenda.
- Notulen.
- Pengumuman.
- Galeri.
- Sejarah.

Semua tetap dapat diubah oleh Superadmin.

## 22.4 Agenda Permission

Membuat agenda adalah permission khusus.

Tidak otomatis diberikan ke seluruh pengurus.

---

# 23. Audit Log

## 23.1 Akses

Terutama untuk Superadmin.

## 23.2 Data Audit

Simpan:

- Pelaku.
- Aksi.
- Modul.
- Data sebelum.
- Data sesudah.
- Waktu.

Tidak perlu menyimpan:

- IP.
- Device.

## 23.3 Contoh

```text
10:42 — Korling
Menandai Iuran Kas D17 sebagai Lunas

10:38 — Bendahara
Mengubah pengeluaran Rp150.000 menjadi Rp175.000

09:15 — Sekretaris
Mengubah tanggal agenda NRBD-RAPAT-10-08-2026

Kemarin — Superadmin
Memberikan agenda.create kepada role Sekretaris
```

---

# 24. Soft Delete & Trash

Data penting menggunakan soft delete.

Contoh:

- Kas/transaksi.
- Agenda.
- Aspirasi.
- Data warga.
- Pengumuman.
- Media.
- Data penting lain.

Superadmin memiliki:

**Trash / Recycle Bin**

Fungsi:

- Melihat data terhapus.
- Restore data.
- Penghapusan permanen dapat dibatasi pada Superadmin/maintenance.

---

# 25. Homepage Settings

Menu khusus Superadmin, terpisah dari System Settings.

## 25.1 Hero Editable Content

Superadmin dapat mengubah:

- Heading.
- Tagline.
- Deskripsi.
- Teks tombol.
- Link tombol.

Tidak dapat mengubah:

- Layout.
- Core animation.
- Visual abstract design.
- Theme.

## 25.2 Section Order

Dapat drag-and-drop:

- Transparansi Dana.
- Agenda.
- Aspirasi Warga.
- Info Warga.
- Statistik.
- Visi & Misi.
- Sejarah.
- Galeri.
- Maps.

Fixed:

- Hero.
- Footer.

## 25.3 Visibility

Section dapat:

- Tampilkan.
- Sembunyikan.

Hero wajib tampil.

## 25.4 Selection Rules

Transparansi Dana:
- Kegiatan terbaru otomatis.
- Jika kosong, section hidden.

Agenda:
- Fixed 3 agenda mendatang.

Aspirasi:
- Status Baru.
- Vote score tertinggi.
- Maksimal 4.
- Tidak ada pin manual.

Info Warga:
- Pinned memiliki prioritas.

Galeri:
- Album terbaru otomatis.

Maps:
- Membaca data dari System Settings.

## 25.5 Preview

Flow:

```text
Edit
  ->
Preview Stack
  ->
Simpan & Terapkan
```

Preview cukup ringkas dan tidak perlu merender seluruh live data.

Perubahan tidak langsung berlaku saat masih diedit.

---

# 26. System Settings

Field:

- Nama sistem.
- Tagline.
- Logo.
- Alamat.
- Maps.
- Default QRIS.
- Default DANA.
- Default Bank/VA.
- Nominal default Kas Bulanan.
- Nominal default Sampah.
- Footer text.
- Social links opsional.

Tidak perlu:

- WhatsApp global.

Theme/warna tidak editable dari dashboard.

---

# 27. System Information

Halaman publik:

**System Information**

CRUD oleh Superadmin.

Field minimal:

- Nama sistem.
- Version.
- Last update.
- Flexible note/textarea.

Contoh note:

```text
Built With Love
```

atau teks lain yang ditentukan kemudian.

Version awal:

```text
v1.0.0
```

---

# 28. Footer

Minimal:

- D-Connect.
- Nirwana Residence Blok D.
- Quick links.
- Lokasi.
- Copyright.
- System Information.
- Kebijakan Privasi.
- Ketentuan Penggunaan.
- Social links bila ada.

---

# 29. Legal

Sediakan halaman sederhana:

- Kebijakan Privasi.
- Ketentuan Penggunaan.

Dapat diakses dari footer.

Fokus privacy harus menjelaskan secara sederhana:

- Data warga dikelola untuk administrasi internal.
- Tidak ditampilkan publik.
- Aspirasi dapat dikirim anonim.
- Data publik dan privat dipisahkan.

---

# 30. Realtime

Modul yang membutuhkan realtime tanpa refresh:

- Transparansi Dana.
- Agenda jika datanya berubah.
- Aspirasi.
- Pengumuman/Info Warga.
- Dashboard notification/activity bila relevan.

Jika Supabase Realtime gagal:

- Frontend fallback ke fetch biasa.
- Website tetap usable.
- Data terbaru yang tersedia tetap ditampilkan.

Realtime bukan satu-satunya jalur membaca data.

---

# 31. PWA & Offline

## 31.1 PWA

D-Connect harus dapat:

- Add to Home Screen.
- Memiliki app name/icon.
- Dibuka seperti aplikasi.

## 31.2 Offline

v1 menyediakan:

- App shell.
- Cache ringan.
- Data terakhir yang pernah dibuka bila memungkinkan.
- Offline/error fallback yang ramah.

Tidak perlu full offline editing/sync.

---

# 32. Performance & Loading

## 32.1 Target Lighthouse

Minimum:

- Performance: **90**.
- Accessibility: **90**.
- SEO: **90**.
- Best Practices: **95**.

## 32.2 Target Device

Prioritas:

1. Android mid-range.
2. iPhone.
3. Laptop/Desktop.

## 32.3 Network

Harus nyaman pada:

- 4G biasa.
- Koneksi yang sesekali tidak stabil.

## 32.4 Lazy Loading

Prioritas awal:

- Hero.
- Navbar.
- Konten above-the-fold.

Lazy load:

- Galeri.
- Maps.
- Aset sejarah.
- Section berat.
- Gambar di bawah fold.

## 32.5 Maps

Jangan load Google Maps/embed saat initial render.

Gunakan:

- Lightweight placeholder.
- Load ketika section mendekati viewport.

## 32.6 Global Loader

Pertimbangkan global loading system konsisten untuk:

- Homepage.
- Dashboard.

Loader tidak boleh menahan konten lebih lama dari yang diperlukan.

Prefer:

- Skeleton.
- Inline loading.
- Global loader hanya untuk transisi penting.

---

# 33. Animation & Motion

Homepage boleh cinematic tetapi tetap performant.

Contoh:

- Hero reveal.
- Connected node animation.
- Count-up saldo.
- Card transaction masuk.
- Timeline sejarah bergerak saat scroll.
- Parallax ringan.

Aturan:

- Animasi adaptif pada perangkat lemah.
- Hormati `prefers-reduced-motion`.
- Matikan/kurangi parallax dan cinematic effect jika diperlukan.
- Hindari animasi berat yang memblok main thread.
- Jangan mengorbankan Lighthouse demi visual.

---

# 34. SEO & Open Graph

Halaman publik wajib SEO-ready:

- Homepage.
- Agenda.
- Pengumuman.
- Galeri.
- Transparansi Dana.
- Aspirasi.
- Tentang/Sejarah bila memiliki halaman detail.

Setiap halaman relevan memiliki:

- Title.
- Meta description.
- Canonical URL jika diperlukan.
- Slug.
- Open Graph title.
- Open Graph description.
- Open Graph image.
- Share preview.

WhatsApp share harus menghasilkan preview yang baik.

Contoh agenda:

```text
Rapat Warga Agustus 2026
10 Agustus 2026 · 19.30 WIB
D-Connect
```

---

# 35. Accessibility

Minimum:

- Kontras teks cukup.
- Touch target nyaman.
- Keyboard navigation.
- Focus state terlihat.
- Alt text.
- Label form jelas.
- Semantic HTML.
- Error message mudah dipahami.
- Reduced motion support.

Dashboard juga mengikuti prinsip ini.

---

# 36. Browser Support

Browser modern:

- Chrome.
- Safari.
- Edge.
- Firefox.

Tidak mendukung Internet Explorer.

---

# 37. Security

## 37.1 Data Separation

Public frontend tidak boleh menerima field private.

Data yang tidak boleh dikirim ke endpoint/public query:

- Nama warga.
- WhatsApp.
- Nomor darurat.
- Iuran per rumah.
- Histori penghuni.
- Audit Log.
- Role & Permission.
- Data internal pengurus.
- Data privat lain.

Jangan hanya menyembunyikan field melalui CSS/UI.

Proteksi harus ada di:

- Query.
- API.
- Supabase RLS.
- Permission layer.

## 37.2 Confirmation Modal

Semua aksi tulis/perubahan penting di dashboard membutuhkan confirmation step yang proporsional.

Contoh:

- Tambah/edit data penting.
- Hapus.
- Publish.
- Ubah status.
- Tandai lunas.
- Batalkan lunas.
- Reset password.
- Ubah permission.
- Restore/hapus permanen.

Aksi baca/navigasi tidak perlu confirmation.

Tujuan:

- Mengurangi human error.
- Membuat pengurus memahami efek tindakan.

## 37.3 Maintenance Mode

Superadmin memiliki toggle maintenance mode sederhana untuk website publik.

Dashboard Superadmin tetap harus dapat diakses.

---

# 38. Error Handling

Sediakan custom:

- 404 Page Not Found.
- Offline fallback.
- Error state yang jelas pada komponen/fetch.

404 menggunakan branding D-Connect.

Jangan tampilkan stack trace/technical error ke warga.

---

# 39. Backup & Data Recovery

Backup tidak menjadi fitur di D-Connect v1.

Backup dilakukan manual melalui:

- Supabase.
- Provider terkait.

Tetap siapkan dokumentasi sederhana proses backup/restore di repository/developer documentation.

---

# 40. Dashboard Confirmation & Human Error Prevention

Karena pengurus tidak selalu teknis:

- Gunakan wording sederhana.
- Confirmation modal menjelaskan akibat tindakan.
- Destructive action memiliki label jelas.
- Default action tidak boleh destruktif.
- Bulk action menampilkan jumlah data terpilih.
- Perubahan permission harus menampilkan ringkasan sebelum diterapkan.
- Reset password harus dikonfirmasi.
- Penghapusan default menggunakan soft delete.

---

# 41. Route Recommendation

Routes final dapat disesuaikan developer, tetapi disarankan konsisten:

## Public

```text
/
 /transparansi-dana
 /transparansi-dana/{slug}

 /agenda
 /agenda/{slug}
 /agenda/arsip

 /aspirasi

 /pengumuman
 /pengumuman/{slug}
 /pengumuman/arsip

 /galeri
 /galeri/{slug}

 /tentang
 /system-information

 /kebijakan-privasi
 /ketentuan-penggunaan

 /login
```

## Dashboard

```text
/dashboard
/dashboard/warga
/dashboard/iuran
/dashboard/dana-kegiatan
/dashboard/agenda
/dashboard/absensi
/dashboard/aspirasi
/dashboard/pengumuman
/dashboard/galeri
/dashboard/media
/dashboard/sejarah
/dashboard/homepage-settings
/dashboard/users
/dashboard/roles
/dashboard/audit-log
/dashboard/trash
/dashboard/settings
/dashboard/system-information
```

---

# 42. High-Level Data Model

Ini bukan schema SQL final, tetapi baseline entity.

## Users

```text
users
- id
- email
- display_name
- is_active
- created_at
- updated_at
```

## Roles & Permissions

```text
roles
- id
- name
- description
- is_system

permissions
- id
- key
- description

role_permissions
- role_id
- permission_id

user_roles
- user_id
- role_id
```

## Residents / Houses

```text
houses
- id
- house_number
- status
- participates_waste_fee
- created_at
- deleted_at

resident_households
- id
- house_id
- head_name
- whatsapp
- emergency_contact
- spouse_count / spouse_data (implementation choice)
- children_count
- active_from
- active_until
- is_active
- deleted_at
```

## Dues

```text
dues_categories
- id
- type (monthly_cash / waste)
- name
- default_amount
- active_from

dues_period_rates
- id
- category_id
- period
- amount

dues_payments
- id
- house_id
- category_id
- period
- amount
- paid_at
- payment_method
- recorded_by
- note
- deleted_at
```

Kas "Belum Bayar" dapat dihitung berdasarkan periode wajib yang belum memiliki payment record.

## Public Funds

```text
fund_activities
- id
- title
- slug
- description
- target_amount nullable
- deadline nullable
- payment_config_override nullable
- created_by
- deleted_at

fund_transactions
- id
- fund_activity_id
- direction (income/expense)
- amount
- description
- public_source_category
- receipt_media_id nullable
- transaction_at
- created_by
- deleted_at
```

## Agenda

```text
agendas
- id
- reference_code
- title
- slug
- description
- location
- person_in_charge
- start_at
- end_at
- recurrence_config nullable
- is_public
- created_by
- deleted_at
```

Status tidak perlu disimpan sebagai source of truth; dihitung dari `start_at` dan `end_at`.

## Attendance

```text
attendance_records
- id
- agenda_id
- house_id
- status
- checked_at
- checked_by
- source (manual/qr)
- note
```

## Minutes

```text
agenda_minutes
- id
- agenda_id
- content
- draft_content
- updated_by
- updated_at
```

## Aspirations

```text
aspirations
- id
- content
- status (new/completed/closed)
- is_public
- official_response
- created_at
- deleted_at
```

## Aspiration Votes

```text
aspiration_votes
- id
- aspiration_id
- anonymous_token_hash
- vote (+1/-1)
- created_at
```

## Announcements

```text
announcements
- id
- title
- slug
- content
- is_pinned
- publish_from nullable
- publish_until nullable
- published_at
- deleted_at
```

## Gallery

```text
gallery_albums
- id
- agenda_id nullable
- title
- slug
- description
- cover_media_id
- visibility
- max_photos nullable
- created_at
- deleted_at

gallery_album_items
- id
- album_id
- media_id
- caption nullable
- sort_order
```

## Media

```text
media
- id
- storage_path
- width
- height
- file_size
- uploaded_at
- uploaded_by
- caption nullable
- source_module
- deleted_at
```

## History

```text
history_timeline
- id
- month
- year
- title
- description
- media_id nullable
- sort_order
- deleted_at
```

## Audit

```text
audit_logs
- id
- actor_user_id
- action
- module
- entity_id
- before_data
- after_data
- created_at
```

## Homepage Settings

```text
homepage_settings
- hero_content
- section_order
- section_visibility
- updated_by
- updated_at
```

## System Settings

```text
system_settings
- system_name
- tagline
- logo_media_id
- address
- map_config
- default_qris_media_id
- default_dana
- default_bank_va
- default_monthly_cash
- default_waste_fee
- footer_text
- social_links
```

## System Information

```text
system_information
- system_name
- version
- last_update
- note
```

---

# 43. Key User Flows

## 43.1 Bendahara Menambah Dana Kegiatan

```text
Login
-> Dashboard
-> Dana Kegiatan
-> Pilih/Buat Kegiatan
-> Tambah Pemasukan/Pengeluaran
-> Isi nominal + deskripsi
-> Upload bukti opsional
-> Confirmation
-> Simpan
-> Realtime update ke halaman publik
```

## 43.2 Korling Menandai Iuran

```text
Login
-> Iuran Warga
-> Pilih bulan
-> Pilih rumah
-> Pilih Kas Bulanan
-> Tandai Lunas
-> Metode Cash/Transfer
-> Tanggal otomatis
-> Confirmation
-> Simpan
-> Audit Log
```

## 43.3 Pembayaran Multi-Bulan

```text
Pilih rumah
-> Kas Bulanan
-> Pilih beberapa periode
-> Tandai Lunas
-> Simpan satu aksi
-> Sistem membuat record per periode
```

## 43.4 Sekretaris Membuat Agenda

```text
Login
-> Agenda
-> Tambah Agenda
-> Judul
-> Lokasi
-> start_at
-> end_at
-> Deskripsi
-> Penanggung jawab
-> Publish
-> Generate reference code
-> Generate QR prototype
-> Homepage realtime update
```

## 43.5 Warga Mengirim Aspirasi

```text
Buka Aspirasi Warga
-> Isi aspirasi
-> Upload foto opsional
-> Anti-spam check
-> Submit
-> Aspirasi muncul realtime
-> Pengurus mendapat notifikasi
```

## 43.6 Pengurus Menanggapi Aspirasi

```text
Dashboard
-> Aspirasi
-> Pilih aspirasi
-> Tulis tanggapan resmi
-> Ubah status jika perlu
-> Confirmation
-> Publish
-> Halaman publik realtime update
```

## 43.7 Superadmin Mengubah Permission

```text
Dashboard
-> User & Role
-> Pilih role
-> Toggle permission
-> Review ringkasan
-> Confirmation
-> Simpan
-> Audit Log
```

---

# 44. Acceptance Criteria Utama

## Homepage

- Floating navbar berjalan baik desktop/mobile.
- Homepage dapat dibuka nyaman pada Android mid-range.
- Hero tampil cepat.
- Section order dapat diatur dari Homepage Settings.
- Hero/Footer tidak dapat dipindahkan.
- Section dapat show/hide.
- Preview tersedia sebelum apply.
- Dana/Agenda/Aspirasi/Info Warga dapat update realtime.

## Transparansi Dana

- Setiap kegiatan memiliki saldo terpisah.
- Publik tidak pernah melihat identitas penyumbang.
- Target/deadline opsional.
- QRIS/DANA/bank default dapat dioverride.
- Transaksi public feed realtime.
- Soft delete.
- Audit untuk perubahan penting.

## Agenda

- `start_at` dan `end_at` wajib.
- Status otomatis benar.
- Countdown benar.
- 3 agenda mendatang tampil homepage.
- Arsip agenda dapat diakses.
- QR unik dapat dibuat sebagai prototype.
- Manual attendance selalu tersedia.
- Agenda dapat memiliki notulen dan galeri.

## Aspirasi

- Bisa anonim.
- Tidak perlu login.
- Maksimal 1 submit per hari secara best-effort.
- Realtime.
- Bisa private/soft delete.
- Hanya 3 status.
- Tanggapan resmi pengurus.
- Upvote/downvote 1 per browser/device per aspirasi secara best-effort.
- Homepage menampilkan 4 aspirasi Baru dengan skor tertinggi.

## Data Warga

- Tidak ada data pribadi di public query.
- Satu rumah satu kepala keluarga aktif.
- Histori penghuni terjaga.
- Format nomor D1, D2, D3.
- Import Excel/CSV.
- Soft delete.

## Iuran

- Kas Bulanan wajib.
- Sampah opsional.
- Nominal historis tidak ikut berubah.
- Multi-bulan.
- Tanggal otomatis editable.
- Cash/Transfer.
- Tunggakan Kas otomatis.
- Tidak ada konsep tunggakan Sampah.
- Export Excel/PDF.

## Media

- Reject file source >10 MB.
- Convert WebP.
- Resize.
- Variants dibuat.
- Full optimized <= ±1920px sisi panjang.
- Multi-upload.
- Drag reorder.
- Lightbox mobile.

## Security

- RLS/permission mencegah akses data private.
- Hidden menu bukan satu-satunya pengamanan.
- Session 8 jam.
- Confirmation modal untuk write actions.
- Audit Log.
- Trash restore.
- Maintenance mode.

## NFR

- Lighthouse Performance >=90.
- Accessibility >=90.
- SEO >=90.
- Best Practices >=95.
- Reduced motion support.
- Maps lazy load.
- Open Graph bekerja.
- PWA dapat di-install.
- 404 branded.
- Realtime memiliki fallback fetch.

---

# 45. Audit Ulang Requirement — Konflik yang Telah Diselesaikan

Bagian ini mencatat keputusan akhir setelah mengaudit seluruh diskusi.

## 45.1 "Kas" Publik vs Kas Korling

**Diselesaikan: dipisahkan total.**

- Kas/Iuran per rumah = private.
- Transparansi Dana Kegiatan = publik.
- Tidak ada data pembayaran rumah yang bocor ke homepage.

## 45.2 Status Agenda Saat Countdown 0

**Diselesaikan:**

- Countdown ke `start_at`.
- Saat 0 -> Berlangsung.
- Setelah `end_at` -> Selesai.

## 45.3 Poster Agenda vs URL Share

**Diselesaikan:**

Agenda tidak membutuhkan poster sebagai media utama.

Setiap agenda memiliki detail page + URL shareable + Share WhatsApp.

Foto/dokumentasi tetap dapat ada melalui Galeri.

## 45.4 Login Warga

**Diselesaikan:**

Tidak ada login warga pada v1.

Hanya Superadmin dan Pengurus login.

## 45.5 Role "3 Role"

**Diselesaikan menjadi 3 tier akses:**

1. Publik/Warga tanpa login.
2. Pengurus dengan role configurable.
3. Superadmin.

Role Pengurus dapat bertambah tanpa mengubah arsitektur.

## 45.6 QR Absensi Tanpa Login

**Diselesaikan sebagai prototype/opsional.**

Manual attendance tetap source of truth.

QR tidak boleh menjadi mekanisme keamanan utama sampai identifikasi warga pada flow QR dikunci pada fase berikutnya.

## 45.7 Backup

**Diselesaikan:**

Tidak ada fitur backup di aplikasi.

Backup manual lewat Supabase/provider.

## 45.8 Homepage Section

**Diselesaikan dengan keputusan terbaru:**

Hero dan Footer fixed.

Section tengah dapat reorder + show/hide.

## 45.9 Aspirasi "Realtime langsung publik" vs Moderasi

**Diselesaikan:**

Langsung publik realtime.

Pengurus dapat hide/private/soft delete setelahnya.

Anti-spam diterapkan tanpa CAPTCHA.

## 45.10 QRIS Publik

**Diselesaikan:**

Statis/pasif.

Tidak ada callback/polling/payment gateway pada v1.

---

# 46. Open Items Non-Blocking

Item berikut tidak menghambat development v1, tetapi perlu keputusan saat implementasi mendekati modul terkait:

1. Domain production final D-Connect.
2. Exact logo file final yang digunakan.
3. Exact soft green/orange color tokens.
4. Final font family.
5. Detail mekanisme QR absensi jika ingin naik dari prototype menjadi fitur tepercaya.
6. Exact Open Graph default image.
7. Detail wording Kebijakan Privasi dan Ketentuan Penggunaan.
8. Final konten Visi & Misi.
9. Final sejarah/timeline Blok D.
10. Final alamat/embed Maps.
11. Final QRIS/DANA/bank production.
12. Exact schema SQL dan RLS policies setelah migration plan dibuat.

---

# 47. Prioritas Implementasi

## Phase 1 — Foundation

- Vite + React + TypeScript.
- Tailwind design tokens.
- Routing.
- Supabase.
- Auth Pengurus.
- Role & Permission.
- Dashboard shell.
- System Settings.
- Media pipeline.

## Phase 2 — Core Admin

- Data Warga.
- Iuran Warga.
- Dana Kegiatan.
- Agenda.
- Absensi manual.
- Audit Log.
- Trash.

## Phase 3 — Public Community

- Homepage.
- Transparansi Dana.
- Agenda public.
- Aspirasi.
- Info Warga.
- Statistik.
- Visi/Misi.
- Maps.

## Phase 4 — Storytelling & Media

- Galeri.
- Media Library.
- Sejarah zig-zag/3D.
- Animations.
- Open Graph.
- Share WhatsApp.

## Phase 5 — PWA & Hardening

- PWA.
- Cache.
- Offline shell.
- Realtime fallback.
- Performance tuning.
- Accessibility.
- Security/RLS audit.
- Lighthouse tuning.
- 404.
- Maintenance mode.
- Legal pages.

---

# 48. Definition of Done v1.0.0

D-Connect v1.0.0 dianggap siap production ketika:

1. Seluruh public/private data boundary telah diuji.
2. Role & permission bekerja di UI dan database.
3. Superadmin dapat membuat role dan akun pengurus.
4. Data Warga dan Iuran dapat dioperasikan Korling.
5. Dana Kegiatan dapat dioperasikan Bendahara dan realtime ke publik.
6. Agenda dapat dibuat, memiliki status otomatis, arsip, attendance, notulen, dan dokumentasi.
7. Aspirasi anonim, voting, tanggapan pengurus, dan anti-spam berjalan.
8. Info Warga realtime dan shareable.
9. Galeri menggunakan optimized media.
10. Homepage dapat diatur dari Homepage Settings.
11. Audit Log dan Trash bekerja.
12. PWA dapat di-install.
13. Public page memiliki SEO/Open Graph.
14. Website usable pada Android mid-range + 4G.
15. Target Lighthouse utama tercapai.
16. Confirmation modal tersedia untuk write/destructive actions.
17. Error/404/maintenance state tersedia.
18. System Information menunjukkan versi minimal v1.0.0.

---

# 49. Product Statement Final

> **D-Connect adalah pusat digital Blok D Nirwana Residence yang membantu warga mengetahui apa yang sedang terjadi di lingkungannya secara transparan, mengikuti agenda, menyampaikan aspirasi, memperoleh informasi, dan menikmati dokumentasi komunitas; sekaligus membantu pengurus mengelola administrasi warga, iuran, dana kegiatan, kehadiran, media, dan histori secara terstruktur dalam satu platform modern yang ringan dan mobile-first.**

---

**End of PRD — D-Connect v1.0.0**
