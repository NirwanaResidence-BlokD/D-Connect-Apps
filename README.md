# D-Connect

Digital Community Platform untuk warga Blok D, Nirwana Residence.

Implementasi v1 mencakup homepage live, transparansi Dana Kegiatan, Agenda/Notulen/Absensi, Aspirasi anonim, Info Warga, Galeri, Sejarah, Data Warga, Iuran, RBAC, Audit Log, Trash, Media Library, Homepage/System Settings, maintenance mode, PWA/offline, dan metadata sosial server-side.

## Menjalankan Project

```powershell
npm install
npm run assets:build
npm run dev
```

Environment frontend:

```text
VITE_SUPABASE_PROJECT_ID=
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_SITE_URL=http://localhost:5173
```

Jangan pernah menaruh `service_role`, database password, atau Supabase access token pada variable `VITE_*`.

## Quality Checks

```powershell
npm run lint
npm test
npm run build
npm audit --omit=dev
npm run audit:catalog
npm run verify:remote
```

`verify:remote` bersifat non-mutating. Tanpa kredensial pengujian, command memeriksa view publik, isolasi tabel privat untuk `anon`, allowlist RPC publik, denial helper/admin RPC, probe publik aman, dan CORS kedua Edge Function. Mode authenticated Superadmin dijelaskan di `docs/OPERATIONS.md`.

Metadata SEO per rute mencakup title, description, keywords Bahasa Indonesia, canonical, robots, Open Graph, Twitter Card, dan JSON-LD. Netlify menyediakan `robots.txt` serta `sitemap.xml` host-aware melalui Edge Function; isi `VITE_SITE_URL` dengan domain HTTPS production sebelum deployment agar canonical client-side konsisten.

Status QA lokal terakhir: Vitest `83 file/332 test`, lint/build lulus, dan `npm audit --omit=dev` tanpa vulnerability. Artifact Lighthouse mobile lokal 15 Agustus 2026 bernilai `93/100/100/100` untuk Performance/Accessibility/Best Practices/SEO dengan Agentic Browsing `99` serta `runWarnings=0`; jalankan ulang pada domain produksi.

PWA build terbaru hanya melakukan precache 24 entry (`837,01 KiB`). Service worker memakai `skipWaiting` + `clientsClaim`, menyediakan app-shell fallback untuk navigasi dashboard tanpa mencache data privat, memakai icon maskable opaque, dan menyimpan media publik dengan cache key stabil berbasis bucket/path.

Browser QA terbaru pada viewport `390x844` mencakup 14 route publik dan 19 route dashboard tanpa overflow, browser error, maupun event console `Runtime`/`Log`. Dashboard tidak menampilkan branded/full-screen preloader. Hard navigation offline ke `/agenda/arsip` dan `/dashboard` berhasil melalui app shell; fetch uncached gagal aman dengan `TypeError`, dan dashboard menampilkan state ramah `Akses belum dapat diperiksa`.

Service worker terkontrol dalam state `active/activated` tanpa worker `waiting`/`installing`, manifest menghasilkan 0 error, dan reduced motion mencatat durasi maksimum `0,01 ms`. Jalur cache media publik siap dan contract/unit tested, tetapi belum ada live-image cache proof karena view remote `public_media` masih 0 row.

`audit:catalog` menghasilkan query read-only dari seluruh 28 migration lokal. Katalog lokal terakhir memuat 890 object: 32 tabel, 333 kolom, 17 public view, 126 signature fungsi termasuk 4 helper proyeksi privat, 134 trigger, 73 policy `public` + 4 policy Storage, 32 index, 102 constraint, 32 tabel `FORCE RLS`, 1 extension, 3 bucket, dan 1 publication.

Status remote sudah mencakup `20260815000300_trash_integrity_hardening.sql`. Catalog audit remote menghasilkan `890 PASS, 0 FAIL`; `verify_platform_acceptance.sql` menghasilkan 83 baris tanpa `FAIL`; dan `npm run verify:remote` dengan akun pengujian menghasilkan `95 PASS, 0 FAIL, 2 SKIP` (OpenAPI introspection tetap `SKIP`). Security Advisor menunjukkan 0 error.

## Supabase

- Migration: `supabase/migrations/`
- Admin Auth Edge Function: `supabase/functions/admin-users/`
- Public aspiration upload: `supabase/functions/submit-aspiration/`
- Deployment/database notes: `supabase/README.md`
- Backup, restore, cleanup, dan release gate: `docs/OPERATIONS.md`

Marker Supabase remote `008`-`017`, kedua Edge Function, CORS lokal, isolasi anon, access-admin/RBAC, permission import, trigger media, security guard inti, API admin Aspirasi, repair Agenda/Dana/Pengumuman, serta migration `20260815000100`, `20260815000200`, dan `20260815000300` sudah lulus. Ledger Supabase CLI tetap harus direkonsiliasi sebelum memakai `db push`. `admin-users` mempertahankan JWT verification, sedangkan `submit-aspiration` memakai validasi origin/rate-limit internal untuk submit anonim.

Dua compatibility fix migration juga sudah masuk:

- Migration `008` mengganti nama variable PL/pgSQL yang bentrok dengan output column menjadi `reference_count`.
- Migration `010` menyertakan fallback helper proyeksi publik agar dapat dijalankan pada remote lama yang sebelumnya baru ter-migrate sebagian.

`src/lib/database.types.ts` mencakup 32 tabel, 17 view, serta contract RPC Trash terbaru. Generate ulang dari remote hanya setelah `00200` dan `00300` diterapkan serta schema cache dimuat ulang.

Seed walkthrough publik yang idempotent tersedia di `supabase/manual/seed_demo_public_walkthrough.sql`; script tersebut tidak menyentuh D26, data warga, Auth, Media, atau Storage.

## Loader

- Area publik dan `/login` menggunakan branded preloader icon D-Connect.
- `/dashboard/*` tidak memakai full-screen/logo loader; loading data menggunakan skeleton atau indikator inline.

PRD utama berada di `prd/PRD_D-Connect_v1.0.0.md`; refinement loader berada di `docs/PRD_ADDENDUM.md`.
