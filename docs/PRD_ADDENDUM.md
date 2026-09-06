# PRD Addendum - 9 Agustus 2026

Dokumen ini mencatat refinement yang diberikan setelah PRD D-Connect v1.0.0 dikonsolidasikan.

## Branded Preloader

Keputusan final:

1. Area publik, termasuk homepage hingga halaman login, menggunakan branded preloader dengan icon D-Connect.
2. Dashboard admin dan seluruh route `/dashboard/*` tidak menggunakan full-screen atau branded preloader.
3. Dashboard tetap menggunakan skeleton atau inline loading untuk proses data asynchronous.
4. Preloader tidak memiliki artificial minimum duration.
5. Preloader memiliki batas tunggu maksimum agar kegagalan font atau image decoding tidak mengunci halaman.
6. Animasi mengikuti `prefers-reduced-motion`.
7. Ketika login berhasil, perpindahan ke dashboard tidak memunculkan branded preloader.

Addendum ini menggantikan bagian PRD 32.6 sejauh terdapat perbedaan mengenai penggunaan global loader pada Dashboard.

## Logo Runtime

- Source brand icon: `assets/icon_tittle.png`.
- Source legacy logo: `assets/old-logo.png`.
- Navbar menggunakan brand icon teroptimasi dan teks HTML `D-Connect` agar kontras serta ketajaman terjaga.
- Runtime derivatives dibuat melalui `npm run assets:build` dan disimpan di `public/brand` serta `public/icons`.
- Source images tetap dipertahankan tanpa modifikasi.

## Media Sejarah v1

- Istilah "aset visual 3D/vector" pada PRD 16 berarti visual storytelling dua dimensi bergaya 3D atau vector, bukan model interaktif GLB/GLTF.
- Dasarnya, PRD 18.1 secara eksplisit memasukkan Sejarah ke pipeline gambar yang dikompresi, di-resize, dibuat dalam beberapa variant, dan dikonversi ke WebP. PRD juga tidak menetapkan GLB, GLTF, `model-viewer`, canvas 3D, atau MIME model 3D.
- SVG aman maksimal 2 MB dapat diunggah dari dashboard, disanitasi, dibatasi aspect ratio/dimensinya, lalu dirasterisasi menjadi variant WebP responsif dan lazy-loaded. Ini memenuhi kebutuhan vector/visual 3D v1 tanpa menambah payload model berat pada prioritas Android mid-range dan koneksi 4G.
- Dukungan model 3D interaktif merupakan ekspansi scope setelah v1 dan memerlukan PRD tersendiri untuk format, material/texture, batas polygon, viewer fallback, accessibility, dan budget performa.

## Boundary Aset Sistem

- Logo dan QRIS pada System Settings hanya boleh memilih gambar publik aktif dari bucket `dconnect-system`.
- Referensi lama yang menunjuk bucket lain dilepas oleh migration; metadata bucket tidak diubah karena perubahan metadata tidak memindahkan object Supabase Storage.
