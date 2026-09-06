# D-Connect v1 Feature Matrix

Status audit kode: 15 Agustus 2026. Implementasi lokal mencakup seluruh vertical slice PRD dan release checks lokal lulus. Remote sudah aktif sampai `20260815000300_trash_integrity_hardening.sql`; acceptance verifier dan catalog audit remote sudah lulus. Rekonsiliasi ledger migration CLI serta gate deployment eksternal tetap harus diselesaikan sebelum production.

| Area | Status kode | Catatan |
| --- | --- | --- |
| Branding, public layout, preloader, responsive shell | Selesai | Branded loader logo tetap aktif untuk publik/login; dashboard hanya memakai skeleton inline. |
| Supabase schema, RLS, audit, public-safe API | Lulus lokal dan remote | 28 migration sampai `20260815000300`; catalog audit remote `890 PASS, 0 FAIL`; acceptance verifier 83 baris tanpa `FAIL`. |
| Login, session 8 jam, RBAC route/menu | Selesai | Fail-closed, error login dilokalkan, batas absolut delapan jam ditegakkan frontend/database, permission aksi otomatis membawa dependency view, dan `residents.import` membutuhkan view/create; login Superadmin remote berhasil. |
| Data Warga | Selesai | CRUD, histori penghuni, import CSV/XLSX, soft delete, data demo D26. |
| Iuran Warga | Selesai | Kas/Sampah, multi-bulan, koreksi, rate historis, tunggakan, WhatsApp, Excel/PDF, serta pencatatan pembayaran banyak rumah secara atomik. PDF memuat identitas D-Connect/Nirwana Residence Blok D dan nama pengurus yang mencetak. |
| Dana Kegiatan | Selesai | Kantong terpisah, transaksi, transfer atomik termasuk tujuan Kas Umum Publik yang selalu publik, override QRIS/DANA/Bank, bukti media, dan public feed realtime. |
| Agenda, Absensi, Notulen, QR | Selesai | Agenda publik/arsip, seri mingguan/bulanan menjadi kejadian nyata, autosave notulen, rekap aman, QR request dan review pengurus. |
| Aspirasi | Selesai | Anonim, vote, moderasi, realtime, guard perangkat/jaringan per percobaan, upload WebP privat-terikat, serta finalisasi database atomik dan idempotent via Edge Function. |
| Pengumuman / Info Warga | Selesai | CRUD, pin, schedule/archive, autosave draft lokal, lampiran Media Library, share WhatsApp, serta arsip banyak item secara atomik. |
| Galeri dan Media Library | Selesai | Multi-upload, thumbnail/medium/large WebP, SVG aman maksimal 2 MB yang disanitasi lalu dirasterisasi, bucket aset sistem `dconnect-system`, source `settings`/`homepage`/`system` Superadmin-only pada UI/database, metadata, reorder, lightbox mobile, soft delete, dan publish/draft banyak album secara atomik. |
| Sejarah, Visi/Misi, Homepage Settings | Selesai | Timeline live, draft/preview/apply, reorder dan show/hide section; aset vector/visual 3D v1 memakai SVG aman yang dirasterisasi ke WebP sesuai pipeline gambar PRD, bukan GLB/GLTF interaktif. |
| User, Role, Permission | Selesai dan terverifikasi | CRUD role, assignment, proteksi Superadmin terakhir, `permissions.manage` non-delegable, guard role terakhir yang concurrency-safe, dependency permission, dan Admin Auth Edge Function tersedia. |
| Audit Log dan Trash | Selesai lokal | Filter, before/after JSON, restore dengan confirmation dan validasi invariant; hard delete maintenance-only. Media memakai alur UI `prepare` -> hapus semua Storage path -> `finalize`, bukan cleanup terpisah. |
| System Settings, Information, maintenance | Selesai | Logo/QRIS wajib aset publik aktif dari `dconnect-system` pada pilihan UI, RPC, trigger, dan public view; footer/maps/payment defaults live, embed Maps dibatasi ke URL Google HTTPS. Maintenance fail-closed saat initial loading/error dan mempertahankan nilai cache saat refresh gagal. |
| Homepage live dan realtime | Selesai | Dana kegiatan, agenda, aspirasi, info, statistik, sejarah, galeri, maps, dan CMS order/visibility; iframe Maps baru dipasang saat section mendekati viewport dan library motion tidak lagi masuk critical path runtime publik. |
| SEO/OG, legal, PWA/offline | Selesai kode dan runtime lokal | Netlify Edge metadata; precache 24 entry/837,01 KiB; `skipWaiting` + `clientsClaim`; app-shell fallback publik/dashboard; icon maskable opaque; SW controlled aktif; manifest 0 error; dan reduced motion maksimum 0,01 ms. Legal final serta verifikasi domain masih tugas deployment. |
| Validasi lokal | Lulus | ESLint tanpa warning; Vitest 83 file/332 test; production build; `npm audit --omit=dev` 0 vulnerability; dan parse/catalog generation seluruh 28 migration. |
| Lighthouse mobile lokal | Lulus | Artifact 15 Agustus 2026 menghasilkan `93/100/100/100` untuk Performance/Accessibility/Best Practices/SEO, Agentic Browsing `99`, dan `runWarnings=0`; pengujian domain produksi masih perlu dilakukan. |
| Supabase full catalog audit | Lulus lokal dan remote | Lokal dan remote: 890 object dari 28 migration; remote `890 PASS, 0 FAIL`. |
| Supabase remote smoke test | Lulus publik dan authenticated | `verify_platform_acceptance.sql`: 83 baris tanpa `FAIL`; `npm run verify:remote`: `95 PASS, 0 FAIL, 2 SKIP`; Security Advisor 0 error. Denial matrix runtime lintas role menunggu akun non-Superadmin. |
| Browser/PWA runtime QA | Lulus lokal | Viewport 390x844: 14 route publik + 19 dashboard tanpa overflow/browser error/event console Runtime atau Log; dashboard tanpa branded/full-screen preloader. Offline `/agenda/arsip` dan `/dashboard` berhasil via app shell, fetch uncached gagal aman, serta state akses dashboard tetap ramah. |
| Production QA eksternal | Pending | Perangkat/browser nyata, domain HTTPS, live-image media cache, backup restore, origin produksi, dan QA lintas role tetap pending. |

## Validasi Lokal Terakhir

- `npm run lint`: lulus tanpa warning.
- `npm test`: 83 file dan 332 test lulus.
- `npm run build`: lulus tanpa warning batas chunk.
- `npm audit --omit=dev`: 0 vulnerability.
- `deno check`: `admin-users` dan `submit-aspiration` lulus.
- Parse SQL/catalog generation: seluruh 28 migration lulus.
- PWA build/runtime: precache 24 entry/833,36 KiB; SW `active/activated` tanpa `waiting`/`installing`; app-shell offline publik/dashboard; manifest 0 error; maskable opaque; reduced motion maksimum 0,01 ms.
- Stable public-media cache lulus contract/unit test dan runtime path siap; live-image population belum terbukti karena remote `public_media` 0 row.
- Browser QA 390x844: 14 route publik + 19 dashboard tanpa overflow, browser error, atau event console `Runtime`/`Log`; tidak ada branded/full-screen dashboard preloader.
- Artifact Lighthouse mobile lokal 15 Agustus 2026: `93/100/100/100`, Agentic Browsing `99`, `runWarnings=0`; perlu diulang pada deployment final.
- Supabase catalog lokal dan remote: 890 object dari 28 migration; 32 tabel, 333 kolom, 17 public view, 126 signature fungsi termasuk 4 helper proyeksi privat, 134 trigger, 73 policy `public` + 4 Storage, 32 index, 102 constraint, 32 `FORCE RLS`, 1 extension, 3 bucket, dan 1 publication; remote `890 PASS, 0 FAIL`.
- Supabase acceptance verifier: 83 baris tanpa `FAIL`; smoke test authenticated `95 PASS, 0 FAIL, 2 SKIP`; Security Advisor 0 error.

## Status Remote dan Langkah Rilis

1. Selesai: marker remote `008`-`017`, migration `20260810000400`, `20260811000200`, `20260811000300`, `20260811000400`, `20260811000500`, `20260811000600`, `20260811000700`, `20260815000100`, `20260815000200`, `20260815000300`, dan reload schema cache.
2. Selesai: deploy `admin-users` dengan JWT verification aktif dan `submit-aspiration` dengan JWT verification nonaktif.
3. Selesai: konfigurasi `RATE_LIMIT_SALT` serta `ALLOWED_ORIGINS` untuk `http://localhost:5173`; tambahkan origin domain produksi saat tersedia.
4. Selesai: terapkan `20260815000200` lalu `20260815000300`, reload schema cache, dan buktikan hasil sukses di SQL Editor.
5. Selesai: catalog audit `890 PASS, 0 FAIL`, `verify_platform_acceptance.sql` tanpa `FAIL`, `npm run verify:remote` authenticated `95 PASS, 0 FAIL, 2 SKIP`, dan Security Advisor 0 error. Tersisa denial matrix akun non-Superadmin, QA lintas role, Netlify/konten legal, serta backup/restore; rekonsiliasi ledger CLI sengaja dilewati untuk workflow SQL manual.
