# D-Connect Implementation Status

## Implementasi Lokal

- [x] React, TypeScript, Vite, PWA, responsive public/dashboard layout.
- [x] Branding assets, favicon, branded public/login preloader tetap aktif, dashboard hanya memakai inline loading dan tidak menampilkan branded/full-screen preloader.
- [x] Supabase schema/RLS/RPC/Storage policy lokal melalui 28 file migration sampai `20260815000300`.
- [x] Compatibility runtime migration: `008` memakai variable `reference_count`; `010` menyediakan fallback helper proyeksi publik untuk remote lama yang termigrasi sebagian.
- [x] Login fail-closed dengan error Bahasa Indonesia, absolute session 8 jam di frontend dan database, RBAC menu/route/action, dependency permission UI/database, serta lazy auth/dashboard bundle.
- [x] Data Warga, histori, import berbasis permission `residents.import`, Iuran, laporan, WhatsApp, soft delete, dan pembayaran bulk banyak rumah secara atomik. PDF Iuran memuat identitas D-Connect/Nirwana Residence Blok D serta nama pencetak dengan fallback `display_name` -> role -> email -> Pengurus Blok D.
- [x] Dana Kegiatan publik/admin, transfer atomik ke kegiatan lain atau Kas Umum Publik, media bukti, realtime.
- [x] Agenda, arsip, recurrence aktual, notulen autosave, absensi manual, QR check-in review.
- [x] Aspirasi anonim, attachment WebP tervalidasi dan tidak langsung publik, reservasi anti-spam perangkat/jaringan, finalisasi atomik/idempotent, vote, response, moderation.
- [x] Pengumuman, pin, scheduling, archive, autosave draft lokal, attachment, public detail/share, dan arsip bulk atomik.
- [x] Media Library dan Galeri: bucket aset sistem `dconnect-system`, source `settings`/`homepage`/`system` hanya dapat dikelola Superadmin pada UI dan database, JPG/PNG/WebP, SVG aman maksimal 2 MB yang disanitasi lalu dirasterisasi, optimized WebP variants, reorder, lightbox, serta publish/draft album secara bulk.
- [x] Sejarah, visi/misi, Homepage Settings draft/preview/apply; SVG aman memenuhi aset vector/visual 3D v1 melalui raster WebP responsif sesuai pipeline gambar PRD.
- [x] User/Role/Permission, Admin Auth Edge Function, Superadmin protection, `permissions.manage` non-delegable, guard pencabutan role terakhir, dan administrasi inti Superadmin-only.
- [x] Audit Log, Trash restore dengan validasi invariant, Dashboard overview/search/notification, dan permanent-delete media melalui alur `prepare` -> hapus seluruh path Storage -> `finalize`.
- [x] System Settings dengan boundary logo/QRIS `dconnect-system` di UI/RPC/trigger/public view, System Information, footer/maps live, whitelist embed Google Maps HTTPS, maintenance mode.
- [x] Maintenance gate publik fail-closed saat initial loading/error; kegagalan refresh mempertahankan status maintenance terakhir yang sudah tercache. Mode aktif tetap hanya memblokir area publik.
- [x] Homepage live, configurable section order/visibility, realtime fallback, deferred Maps iframe dengan `IntersectionObserver`, serta library motion dikeluarkan dari critical path runtime publik.
- [x] Netlify server-side metadata, branded 404, legal routes, PWA/offline app-shell publik/dashboard, aktivasi service worker langsung, icon maskable opaque, dan cache media publik stabil berbasis bucket/path.

## Validasi Lokal Terakhir

- [x] `npm run lint`: lulus tanpa warning.
- [x] `npm test`: 83 file dan 332 test lulus.
- [x] `npm run build`: lulus tanpa warning batas chunk.
- [x] `npm audit --omit=dev`: 0 vulnerability.
- [x] `deno check`: Edge Function `admin-users` dan `submit-aspiration` lulus.
- [x] Parse SQL/catalog generation: seluruh 28 migration lulus.
- [x] PWA build: precache 24 entry, total 837,01 KiB; `skipWaiting`/`clientsClaim`, dashboard app-shell fallback, icon maskable opaque, dan stable public-media cache terverifikasi oleh build-contract/unit test.
- [x] Runtime PWA lokal: service worker controlled `active/activated` tanpa `waiting`/`installing`, manifest 0 error, hard navigation offline `/agenda/arsip` dan `/dashboard` berhasil, fetch uncached gagal aman dengan `TypeError`, serta dashboard menampilkan `Akses belum dapat diperiksa`.
- [x] Cache media publik memiliki runtime path dan contract/unit test; live-image population belum terbukti karena remote `public_media` masih 0 row.
- [x] Artifact Lighthouse mobile lokal 15 Agustus 2026: `93/100/100/100` untuk Performance/Accessibility/Best Practices/SEO, Agentic Browsing `99`, dan `runWarnings=0`; ulangi setelah deployment/domain produksi.
- [x] Catalog lokal dari 28 migration: 890 object terdefinisi, terdiri dari 32 tabel, 333 kolom, 17 public view, 126 signature fungsi termasuk 4 helper proyeksi privat, 134 trigger, 73 policy `public` + 4 policy Storage, 32 index, 102 constraint, 32 `FORCE RLS`, 1 extension, 3 bucket, dan 1 publication.
- [x] Full catalog audit remote: `890 PASS, 0 FAIL` setelah migration `20260815000300`.

## Deployment Supabase Remote

- [x] Marker remote `008`-`017` seluruhnya `true`.
- [ ] Rekonsiliasi ledger Supabase CLI; remote belum memiliki `supabase_migrations.schema_migrations` karena migration sebelumnya dijalankan manual melalui SQL Editor.
- [x] Migration `20260810000400`, `20260811000200`, `20260811000300`, perbaikan trigger media `20260811000400`, pemulihan security guard `20260811000500`, repair API admin Aspirasi `20260811000600`, repair partial vertical slice `20260811000700`, dan release-gate security consistency `20260815000100` sudah diterapkan melalui SQL Editor.
- [x] Terapkan `20260815000200_platform_acceptance_fixes.sql`, lalu `20260815000300_trash_integrity_hardening.sql`; schema cache sudah dimuat ulang oleh migration.
- [x] Secret `RATE_LIMIT_SALT` dikonfigurasi dan `ALLOWED_ORIGINS` mengizinkan `http://localhost:5173`; nilai secret tidak disimpan dalam repository.
- [x] Edge Function `admin-users` dideploy dengan JWT verification aktif.
- [x] Edge Function `submit-aspiration` dideploy dengan JWT verification nonaktif untuk submit anonim; origin/rate-limit internal tetap berlaku.
- [x] Jalankan `supabase/manual/verify_platform_acceptance.sql` (83 baris tanpa `FAIL`), catalog audit remote (`890 PASS, 0 FAIL`), dan `npm run verify:remote` authenticated (`95 PASS, 0 FAIL, 2 SKIP`). Security Advisor menunjukkan 0 error; denial matrix runtime lintas role menunggu akun non-Superadmin.
- [x] `src/lib/database.types.ts` mencakup 32 tabel, 17 view, serta contract RPC Trash terbaru; migration remote sudah diterapkan dan schema cache sudah dimuat ulang.
- [ ] Isi konten legal, alamat/maps, metode pembayaran, social links, dan OG image produksi.
- [ ] Tambahkan origin domain produksi ke `ALLOWED_ORIGINS` dan konfigurasi Netlify environment server-side untuk Edge metadata.

## Verifikasi Produksi

- [x] Ulangi smoke test remote setelah `00200`/`00300`; `anon` hanya menerima empat RPC allowlist, tidak dapat membaca tabel/helper privat, dan `public_change_events` hanya mengekspos feed minimal yang disengaja.
- [ ] Uji seluruh role terhadap RLS/RPC, termasuk akun nonaktif dan Superadmin terakhir; remote saat ini hanya memiliki 1 akun ter-assign sebagai Superadmin, sedangkan role Bendahara/Korling/Sekretaris belum memiliki akun uji.
- [x] Browser QA viewport `390x844`: 14 route publik dan 19 route dashboard memuat tanpa overflow, browser error, atau event console `Runtime`/`Log`; dashboard tidak menampilkan branded/full-screen preloader.
- [ ] Jalankan QA desktop/lintas role menggunakan data walkthrough yang sudah di-seed; User/Role Superadmin sudah terverifikasi.
- [x] Reduced-motion smoke test lokal lulus dengan durasi maksimum `0,01 ms`.
- [ ] Ulangi browser/device support pada perangkat nyata, install/update PWA pada domain HTTPS, live-image media cache setelah data publik tersedia, dan Lighthouse pada deployment final.
- [ ] Uji upload/rollback media, orphan cleanup, backup, dan restore ke staging.

Lihat `docs/OPERATIONS.md` untuk prosedur migration, backup/restore, cleanup, dan release gate.
