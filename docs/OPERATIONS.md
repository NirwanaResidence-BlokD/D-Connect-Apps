# D-Connect Operations

## Urutan Deployment

1. Backup project Supabase sebelum perubahan schema.
2. Terapkan migration sesuai nama timestamp dari `supabase/migrations` tanpa melompati urutan.
3. Rekonsiliasi migration history hanya untuk SQL yang benar-benar sudah dijalankan manual.
4. Jika RPC baru belum terlihat dan mengembalikan `PGRST202`, refresh schema cache PostgREST setelah SQL selesai.
5. Set `ALLOWED_ORIGINS` ke domain produksi/origin lokal dan `RATE_LIMIT_SALT` acak minimal 32 karakter, lalu deploy kedua Edge Function.
6. Generate ulang database types dari remote yang sudah terverifikasi, lalu jalankan lint, test, build, dan QA browser.

Migration lokal terakhir adalah `20260815000300_trash_integrity_hardening.sql`. Migration `20260815000200_platform_acceptance_fixes.sql` menyelaraskan contract Audit/Dashboard, membatasi ringkasan Iuran, mengubah 17 public view menjadi wrapper `security_invoker` di atas proyeksi privat, dan mengunci ACL/default ACL fungsi ke allowlist anon eksplisit. Migration `00300` mengeraskan invariant restore/hard delete, FK recurrence/album, referensi QRIS/media, serta lifecycle penghapusan media dua fase. Keduanya sudah diterapkan di remote dan diverifikasi.

Status migration remote tidak disimpulkan dari keberadaan file lokal. Periksa dengan `migration list`, struktur schema, dan smoke test RPC sebelum menandai version sebagai `applied`.

Jika schema cache perlu dimuat ulang, jalankan melalui SQL Editor setelah transaction migration berhasil:

```sql
notify pgrst, 'reload schema';
```

## Status Supabase Remote

- Marker deployment migration `008`-`017` seluruhnya terkonfirmasi `true`.
- Remote saat ini tidak memiliki relasi `supabase_migrations.schema_migrations` karena setup dilakukan melalui SQL Editor. Jangan menjalankan `db push` sampai seluruh version yang benar-benar sudah diterapkan direkonsiliasi melalui Supabase CLI pada sesi maintenance terkontrol.
- Schema cache PostgREST sudah dimuat ulang setelah migration terakhir.
- Edge Function `admin-users` sudah dideploy dengan JWT verification aktif.
- Edge Function `submit-aspiration` sudah dideploy dengan JWT verification gateway nonaktif; validasi origin dan rate limit internal tetap aktif.
- `ALLOWED_ORIGINS` sudah mengizinkan `http://localhost:5173`; origin produksi harus ditambahkan sebelum deployment domain publik.
- `RATE_LIMIT_SALT` sudah tersimpan sebagai secret Edge Function. Nilainya tidak boleh ditulis ke dokumentasi, `.env` frontend, log, atau repository.
- Full catalog audit remote setelah `00300` memeriksa 890 object dan menghasilkan `890 PASS, 0 FAIL`. Catalog lokal 28 migration juga menghasilkan 890 object.
- Platform acceptance remote sudah diverifikasi: `verify_platform_acceptance.sql` menghasilkan 83 baris tanpa `FAIL`, dan `npm run verify:remote` authenticated menghasilkan `95 PASS, 0 FAIL, 2 SKIP`. Security Advisor menunjukkan 0 error; denial matrix runtime lintas role masih memerlukan akun non-Superadmin.
- Browser QA terbaru pada viewport `390x844` berhasil untuk 14 route publik dan 19 route dashboard tanpa overflow, browser error, atau event console `Runtime`/`Log`; dashboard tidak menampilkan branded/full-screen preloader.

Maintenance gate frontend bersifat fail-closed pada initial loading atau initial error. Bila refresh berikutnya gagal, aplikasi mempertahankan status maintenance terakhir yang sudah tercache agar kegagalan jaringan tidak diam-diam membuka area publik.

## Migration dan Edge Function Manual

Jika migration dijalankan melalui SQL Editor, remote saat ini sudah berakhir pada `20260815000300_trash_integrity_hardening.sql`. Urutan yang telah dijalankan adalah:

1. `20260815000200_platform_acceptance_fixes.sql` — sukses.
2. `20260815000300_trash_integrity_hardening.sql` — sukses.
3. `notify pgrst, 'reload schema';` — dieksekusi oleh kedua migration.

Jangan menjalankan `00300` sebelum `00200` sukses. `migration repair --status applied` hanya boleh dijalankan sesudah isi SQL version tersebut benar-benar ada di remote; repair tidak menjalankan DDL.

Untuk alur CLI yang sudah di-link:

```powershell
npx --yes supabase@latest migration list --linked
npx --yes supabase@latest db push --linked --include-all
npx --yes supabase@latest secrets set ALLOWED_ORIGINS="https://domain-produksi.example,http://localhost:5173" RATE_LIMIT_SALT="GANTI_DENGAN_NILAI_ACAK_MINIMAL_32_KARAKTER" --project-ref dfcemphzlafytsrwlhrb
npx --yes supabase@latest functions deploy admin-users --project-ref dfcemphzlafytsrwlhrb
npx --yes supabase@latest functions deploy submit-aspiration --project-ref dfcemphzlafytsrwlhrb --no-verify-jwt
npx --yes supabase@latest gen types typescript --linked --schema public | Set-Content -Encoding utf8 src\lib\database.types.ts
```

`admin-users` harus mempertahankan verifikasi JWT. `submit-aspiration` menerima pengunjung anonim sehingga dideploy dengan `--no-verify-jwt`, tetapi tetap fail-closed pada origin, identitas jaringan, dan secret rate limit. Perintah CLI membutuhkan Personal Access Token dan password database di environment terminal/server; jangan menaruh keduanya atau `service_role` pada `.env` frontend/variabel `VITE_*`.

## Smoke Test Supabase Remote

Sesudah migration, schema-cache refresh, dan deployment Edge Function, jalankan pemeriksaan read-only berikut:

```powershell
npm run verify:remote
```

Mode default menggunakan URL dan anon key dari `.env`. Pemeriksaan ini membaca seluruh view publik, memastikan tabel privat tidak membocorkan row ke `anon`, memeriksa allowlist RPC publik dan denial helper/admin RPC, memanggil probe publik aman, serta mengirim request `OPTIONS` aman ke kedua Edge Function. Tidak ada insert, update, delete, upload, atau pemanggilan RPC mutasi.

Hasil sebelum `00200`/`00300` bukan release gate final karena remote belum memiliki contract acceptance terbaru. Setelah kedua migration dan schema reload, jalankan query metadata read-only berikut melalui SQL Editor:

```text
supabase/manual/verify_platform_acceptance.sql
```

Query tersebut memeriksa 17 wrapper/proyeksi view dan signature-nya, ACL/default ACL fungsi, boundary schema privat, body Dashboard, fungsi Trash, serta FK/invariant. Sesudah query lulus, jalankan `npm run verify:remote` dalam mode publik dan authenticated. Kredensial pengujian hanya boleh dimasukkan sementara dan tidak boleh disimpan.

Riwayat migration tetap merupakan bukti utama. Setelah ledger Supabase CLI direkonsiliasi dan relasi `supabase_migrations.schema_migrations` tersedia, periksa version berikut sebelum menafsirkan hasil schema cache. Selama relasi belum ada, gunakan bukti eksekusi SQL, catalog audit, dan verifier tanpa menganggap ledger sudah tersinkron:

```sql
select version
from supabase_migrations.schema_migrations
where version in (
  '20260810000800',
  '20260810001400',
  '20260810001500',
  '20260810001600',
  '20260811000100',
  '20260811000500',
  '20260811000600',
  '20260811000700',
  '20260815000100',
  '20260815000200',
  '20260815000300'
)
order by version;
```

Smoke test memakai indikator unik: RPC media migration `008`, statistik homepage migration `014`, kolom `fund_kind` migration `015`, validation-only probe berisi array kosong untuk bulk RPC migration `016`, kolom bucket/path aset sistem migration `017`, serta tabel privat `agenda_checkin_requests` dan validation-only RPC check-in dari repair `20260811000700`. Probe bulk dan check-in mengharapkan error validasi sebelum operasi data sehingga tidak menulis apa pun.

## Full Catalog Audit Supabase

Generate query audit read-only dari seluruh migration lokal, lalu jalankan SQL yang dihasilkan melalui Supabase SQL Editor:

```powershell
npm run audit:catalog --silent
```

Generator saat ini membaca 28 migration dan mengaudit 890 object: 32 tabel, 333 kolom, 17 public view, 126 signature fungsi termasuk 4 helper proyeksi privat, 134 trigger, 73 policy `public`, 4 policy Storage, 32 index, 102 constraint, 32 tabel `FORCE RLS`, extension `pgcrypto`, 3 bucket, dan publication Realtime. Audit remote setelah `00200`/`00300` menghasilkan `890 PASS, 0 FAIL`. Setiap `FAIL` harus diperbaiki sebelum release; query ini tidak melakukan mutasi database.

Untuk memeriksa RPC dashboard dan memastikan RPC penting dapat dipanggil melalui schema cache, gunakan akun Superadmin pengujian melalui environment terminal sementara:

```powershell
$env:D_CONNECT_TEST_EMAIL = 'email-akun-pengujian'
$env:D_CONNECT_TEST_PASSWORD = 'password-sementara'
npm run verify:remote
Remove-Item Env:D_CONNECT_TEST_EMAIL, Env:D_CONNECT_TEST_PASSWORD
```

Alternatif yang lebih aman untuk otomasi adalah `D_CONNECT_TEST_ACCESS_TOKEN` berumur pendek. Jangan menulis password/token ke `.env`, script, dokumentasi, log CI, atau repository. Hasil `FAIL` harus diselesaikan sebelum QA akhir. Endpoint OpenAPI project ini hanya menerima `service_role`, sehingga pemeriksaan tersebut dicatat `SKIP`; verifier sengaja tidak meminta key berprivilege tinggi itu. Jika seluruh rangkaian authenticated berstatus `SKIP`, hanya lapisan publik yang telah diuji.

Smoke test memeriksa CORS memakai `VITE_SITE_URL`. Untuk domain lain, set `D_CONNECT_TEST_ORIGIN` sementara ke origin yang sudah masuk `ALLOWED_ORIGINS`.

## PWA dan Offline

- Production build terbaru melakukan precache 24 entry dengan total 837,01 KiB; chunk dashboard/admin tidak lagi dipaksa masuk precache publik.
- `skipWaiting` dan `clientsClaim` mengaktifkan service worker baru tanpa menunggu seluruh tab ditutup.
- Navigation fallback memakai app shell untuk halaman publik, login, dan hard navigation dashboard; response data privat dashboard tidak dimasukkan ke runtime cache.
- Icon maskable 512 px memiliki background opaque sampai tepi dan aman dipotong oleh launcher Android.
- Hard navigation offline `/agenda/arsip` dan `/dashboard` sudah berhasil melalui app shell. Fetch uncached menghasilkan `TypeError` yang diharapkan; dashboard merespons dengan state ramah `Akses belum dapat diperiksa`.
- Service worker terkontrol dalam state `active/activated` tanpa worker `waiting` atau `installing`; manifest diperiksa dengan 0 error.
- Reduced-motion smoke test mencatat durasi maksimum `0,01 ms`.
- Media publik dari bucket `dconnect-public`/`dconnect-system` memakai identitas cache stabil bucket + immutable storage path, bukan signed URL yang berubah. Contract/unit test dan runtime path sudah siap, tetapi live-image population belum dapat dibuktikan karena remote `public_media` masih 0 row.
- Install/update PWA pada domain HTTPS, live-image cache setelah data tersedia, dan browser/device nyata tetap menjadi QA eksternal.

## Backup

Backup tidak menjadi fitur aplikasi. Gunakan fasilitas Supabase/provider dan simpan artefak di lokasi terenkripsi dengan akses terbatas.

Sebelum migration besar:

```powershell
npx supabase db dump --linked --file ..\dconnect-before-release.sql
```

Database dump tidak otomatis mencakup binary Supabase Storage. Catat bucket, object path, dan kebijakan retensinya; gunakan mekanisme backup Storage/provider terpisah bila dokumentasi foto harus dapat dipulihkan.

Jangan memasukkan database password, access token, service role, dump warga, atau export iuran ke repository.

## Restore Drill

1. Buat project/staging database kosong yang terisolasi.
2. Restore schema/data dump ke staging, bukan langsung ke production.
3. Verifikasi jumlah row tabel kritis, Auth mapping, RLS, RPC, public views, dan Storage references.
4. Jalankan login serta smoke test Data Warga, Iuran, Dana, Agenda, Aspirasi, Pengumuman, Galeri, dan Settings.
5. Catat durasi, error, dan langkah koreksi sebelum prosedur dinyatakan siap produksi.

Restore production hanya dilakukan setelah backup terbaru tervalidasi dan ada maintenance window.

## Trash Permanent Delete Window

Penghapusan permanen row database hanya boleh dilakukan dari menu Trash oleh Superadmin pada maintenance window terkontrol.

1. Pastikan backup terbaru tersedia dan restore drill terakhir lulus.
2. Aktifkan maintenance mode dari System Settings agar endpoint hard delete dapat dibuka.
3. Tinjau modul, tabel, entity ID, serta dependensi parent/child yang ditampilkan Trash.
4. Pilih **Hapus permanen** dan ketik frasa `HAPUS PERMANEN`. RPC tetap memvalidasi ulang Superadmin, maintenance mode, allowlist tabel, dan foreign key.
5. Jika database menolak karena dependensi, hapus atau pindahkan child terkait lebih dahulu; jangan menonaktifkan constraint.
6. Untuk row `media`, UI otomatis memanggil `prepare_permanent_delete_media`, menghapus seluruh original/variant path Storage yang dikembalikan database, lalu memanggil `finalize_permanent_delete_media`. Bila penghapusan Storage gagal, UI tidak melakukan finalize dan metadata database tetap ada untuk investigasi/retry.
7. Jangan memakai `permanently_delete_trash_item` untuk melewati lifecycle media; migration `00300` menolaknya.
8. Nonaktifkan maintenance mode setelah pemeriksaan Audit Log dan smoke test selesai.

## Orphan Media Cleanup

Media menjadi orphan ketika object Storage ada tetapi row `media` tidak tercatat, atau row media aktif tidak lagi direferensikan. Jangan langsung hard delete.

1. Cari row media dengan `media_reference_count(id) = 0` dan umur lebih dari masa tenggang, misalnya 30 hari.
2. Tinjau `source_module`, uploader, caption, dan kebutuhan arsip.
3. Soft delete metadata melalui dashboard bila memang tidak digunakan.
4. Setelah masa retensi dan backup terverifikasi, hapus object fisik menggunakan proses maintenance/service role berdasarkan `variant_paths` yang eksplisit.
5. Catat jumlah object, total byte, operator, dan waktu cleanup.

Submit Aspirasi memakai reservasi sebelum upload dan `finalize_aspiration_upload` untuk membuat aspirasi, guard harian, serta status reservasi dalam satu transaksi database yang atomik. Finalisasi idempotent mengembalikan ID yang sama saat retry dengan payload identik; jika respons transport hilang setelah commit, Edge Function mempertahankan media dan retry memulihkan hasil yang sudah selesai. Object/metadata hanya dibersihkan secara kompensasi ketika database memastikan reservasi gagal. Tetap audit prefix `anonymous-aspirations/` secara berkala untuk object lama yang tidak direferensikan.

## Realtime Retention

Jadwalkan helper berikut sebagai database admin, bukan dari browser:

```sql
select public.cleanup_public_change_events(interval '30 days', 100000);
```

## Release Gate

- Seluruh 28 file migration lokal ter-parse sampai `20260815000300_trash_integrity_hardening.sql`; remote sudah menerapkan `00200` dan `00300` dengan hasil sukses.
- `npm run lint`, `npm test` (`83 file/332 test`), `npm run build`, dan `npm audit --omit=dev` (`0 vulnerability`) lulus.
- Catalog lokal dan remote memuat 890 object; audit remote menghasilkan `890 PASS, 0 FAIL` dan `verify_platform_acceptance.sql` menghasilkan 83 baris tanpa `FAIL`.
- PWA build memuat 24 precache entry/837,01 KiB, app-shell dashboard, aktivasi langsung, maskable opaque, SW/manifest runtime sehat, dan reduced motion maksimum 0,01 ms. Stable public-media cache baru terbukti melalui contract/unit test karena remote belum memiliki row media publik.
- Artifact Lighthouse mobile lokal 15 Agustus 2026 bernilai `93/100/100/100`, Agentic Browsing `99`, dan `runWarnings=0`; hardening terbaru sudah tercakup, sedangkan pengujian domain produksi masih perlu dilakukan.
- PDF Iuran memuat logo/identitas D-Connect, Nirwana Residence Blok D, judul/periode, waktu cetak, dan nama pengurus; unit test terkait lulus.
- Tidak ada secret pada bundle frontend.
- Public views tidak mengekspos field privat.
- Kedua Edge Function sudah dideploy dengan mode JWT yang benar: `admin-users` aktif, `submit-aspiration` nonaktif.
- Origin lokal sudah di allowlist; origin domain final tetap harus ditambahkan sebelum production.
- `RATE_LIMIT_SALT` tersedia hanya sebagai secret Edge Function.
- HTTP verifier authenticated sudah dijalankan ulang (`95 PASS, 0 FAIL, 2 SKIP`); Security Advisor menunjukkan 0 error. Denial matrix lintas role tetap memerlukan akun non-Superadmin.
- Browser QA mobile terbaru lulus pada 14 route publik dan 19 route dashboard di viewport `390x844`, tanpa overflow/browser error/event console `Runtime`/`Log`, serta tanpa branded/full-screen dashboard preloader.
- Retry submit Aspirasi tidak menghasilkan row atau media ganda.
- Backup production dan restore drill staging masih menjadi gate eksternal yang wajib dibuktikan sebelum production.
