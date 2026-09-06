# D-Connect Supabase Foundation

Folder ini berisi baseline database D-Connect v1.0.0 melalui 32 file migration lokal sampai `20260905000300`. Keberadaan file tidak berarti version yang sama sudah diterapkan pada project remote; periksa status remote sebelum deployment.

- `migrations/20260809000100_dconnect_core_schema.sql`: tabel, constraint, index, seed awal, helper permission, audit trigger, soft delete, dan event realtime aman.
- `migrations/20260809000200_dconnect_security_api.sql`: RLS, grant, public-safe views, RPC publik/authenticated, Storage policy, dan publication realtime.
- `migrations/20260810000100_residents_dues_vertical_slice.sql`: backfill profil Auth, hardening Trash/RLS, RPC atomik Data Warga, import awal, direktori Iuran terbatas, pembayaran multi-bulan, koreksi, dan nominal efektif per periode.
- `migrations/20260810000200_funds_vertical_slice.sql`: RPC transfer saldo Dana Kegiatan yang atomik, tervalidasi, dan tercatat sebagai dua transaksi terkait.
- `migrations/20260810000300_security_hardening.sql`: batas sesi dashboard delapan jam, proteksi Superadmin terakhir, RPC pengelolaan akun/role, pembatasan write langsung, hardening media/pembayaran publik, fondasi Trash, dan helper retensi realtime.
- `migrations/20260810000400_access_admin_api.sql`: API permission-aware untuk akun, role, assignment, dan lifecycle pengurus.
- `migrations/20260810000500_agenda_vertical_slice.sql`: Agenda, recurrence, notulen, absensi, QR check-in request, dan public-safe API.
- `migrations/20260810000600_aspirations_vertical_slice.sql`: moderation, response, Trash, vote, dan query Aspirasi.
- `migrations/20260810000700_announcements_vertical_slice.sql`: CRUD RPC, pin, scheduling, archive, dan soft delete Pengumuman.
- `migrations/20260810000800_media_gallery_history_vertical_slice.sql`: Storage hardening, WebP metadata, Media Library, Galeri, dan Sejarah.
- `migrations/20260810000900_audit_trash_vertical_slice.sql`: Audit viewer, Trash listing, dan restore terkontrol.
- `migrations/20260810001000_settings_cms_vertical_slice.sql`: Homepage Settings, System Settings/Information, maintenance, dan public views.
- `migrations/20260810001100_dashboard_live_api.sql`: overview, global search, dan notification center permission-aware.
- `migrations/20260810001200_homepage_live_api.sql`: statistik homepage, sanitasi transaksi publik, dan validasi referensi media lintas modul.
- `migrations/20260810001300_anonymous_media_hardening.sql`: recurrence Agenda aktual, override QRIS kegiatan, binding/rate limit upload Aspirasi, boundary lampiran arsip, dan whitelist embed Maps.
- `migrations/20260810001400_prd_access_statistics_consistency.sql`: tujuh permission administrasi inti dan API Audit/Trash khusus Superadmin, statistik `occupied`/`rented` sebagai rumah berpenghuni, serta sinkronisasi nominal default ke rate Iuran bulan berjalan tanpa mengubah histori.
- `migrations/20260810001500_public_general_fund.sql`: tujuan sisa saldo ke Kas Umum Publik, dengan kantong sistem dibuat/diambil atomik oleh RPC tanpa UUID seed, selalu publik, dan terlindung dari hide/soft delete/hard delete.
- `migrations/20260810001600_prd_bulk_actions.sql`: RPC atomik untuk pembayaran Iuran banyak rumah, arsip Pengumuman massal, serta publish/draft Galeri massal.
- `migrations/20260811000100_system_settings_asset_boundary.sql`: boundary aset System Settings yang mewajibkan Logo/QRIS berasal dari gambar publik aktif di bucket `dconnect-system`, termasuk validasi RPC/trigger dan public view fail-closed.
- `migrations/20260811000200_custom_role_permission_dependencies.sql`: dependency permission aksi ke permission view, backfill role lama, invariant database deferred, dan validasi `save_access_role`.
- `migrations/20260811000300_residents_import_permission.sql`: permission granular `residents.import`, dependency `residents.create`, tanpa grant role default; Superadmin dapat mendelegasikannya secara eksplisit.
- `migrations/20260811000400_module_media_trigger_table_guard.sql`: memperbaiki trigger media lintas tabel agar transaksi Dana tidak membaca kolom khusus Pengumuman, dan sebaliknya.
- `migrations/20260811000500_restore_core_security_guards.sql`: memulihkan hard session delapan jam di database, proteksi Superadmin terakhir, identitas role sistem, RPC assignment/revocation role, dan cleanup event publik pada remote yang pernah termigrasi sebagian.
- `migrations/20260811000600_restore_aspiration_admin_api.sql`: memulihkan daftar, moderasi, dan soft-delete Aspirasi admin pada remote yang melewatkan API migration aslinya.
- `migrations/20260811000700_restore_partial_vertical_slice_apis.sql`: memulihkan tabel QR check-in Agenda beserta 17 fungsi Agenda, Dana, dan Pengumuman pada remote yang melewatkan sebagian object vertical slice.
- `migrations/20260815000100_release_gate_security_consistency.sql`: mengunci media settings/homepage/system ke Superadmin, membuat `permissions.manage` non-delegable, menjaga minimal satu role per akun saat revocation concurrent, dan membatasi metadata akses ke akun aktif.
- `migrations/20260815000200_platform_acceptance_fixes.sql`: menyelaraskan filter Audit/Dashboard, membatasi ringkasan Iuran, memindahkan 17 proyeksi publik ke schema privat dengan wrapper `security_invoker`, dan mengunci ACL/default ACL fungsi ke allowlist anon yang eksplisit.
- `migrations/20260815000300_trash_integrity_hardening.sql`: mengeraskan invariant restore/hard delete, FK recurrence/album, referensi QRIS/media, serta lifecycle penghapusan media dua fase agar Storage dan metadata database tidak terpisah diam-diam.
- `migrations/20260906000100_public_dues_period_filter.sql`: memperbarui view publik Data Warga agar menampilkan nomor rumah D1-D56 (D13 dilewati) dan status Kas/Iuran Sampah untuk bulan lalu, bulan berjalan, serta bulan depan berdasarkan WIB.
- `migrations/20260906000200_final_vision_content.sql`: menerbitkan visi komunitas yang telah disetujui pada data awal tanpa menimpa visi custom yang sudah diedit admin.

## Menjalankan migration

Gunakan Supabase CLI pada project yang sudah di-link:

```powershell
supabase db reset
supabase db lint
```

Untuk project remote, review history dan diff terlebih dahulu lalu jalankan alur migration resmi Supabase. Jangan menganggap remote sudah sama hanya karena migration lokal tersedia. Jangan menyalin `service_role` key ke Vite, browser, repository, atau environment Netlify yang diekspos ke frontend.

Project remote saat ini menggunakan ref `dfcemphzlafytsrwlhrb`. Deployment CLI membutuhkan dua environment server-side yang tidak memakai prefix `VITE_`:

```text
SUPABASE_ACCESS_TOKEN
SUPABASE_DB_PASSWORD
```

Setelah keduanya tersedia, jalankan:

```powershell
npx --yes supabase@latest link --project-ref dfcemphzlafytsrwlhrb
npx --yes supabase@latest db push --linked --include-all
npx --yes supabase@latest gen types typescript --linked --schema public | Set-Content -Encoding utf8 src\lib\database.types.ts
```

Jangan menaruh access token atau database password di source code, output build, atau variable `VITE_*`.

Jika migration pernah dijalankan manual melalui SQL Editor, samakan riwayat remote sebelum `db push`. Periksa terlebih dahulu bahwa struktur remote benar-benar sama dengan isi file lokal, lalu tandai hanya version yang memang sudah diterapkan:

```powershell
npx --yes supabase@latest migration list --linked
npx --yes supabase@latest migration repair 20260809000100 --status applied --linked
npx --yes supabase@latest migration repair 20260809000200 --status applied --linked
npx --yes supabase@latest migration repair 20260810000100 --status applied --linked
npx --yes supabase@latest migration repair 20260810000200 --status applied --linked
npx --yes supabase@latest migration repair 20260810000300 --status applied --linked
npx --yes supabase@latest migration repair 20260810000400 --status applied --linked
npx --yes supabase@latest migration repair 20260810000500 --status applied --linked
npx --yes supabase@latest migration repair 20260810000600 --status applied --linked
npx --yes supabase@latest migration repair 20260810000700 --status applied --linked
npx --yes supabase@latest migration repair 20260810000800 --status applied --linked
npx --yes supabase@latest migration repair 20260810000900 --status applied --linked
npx --yes supabase@latest migration repair 20260810001000 --status applied --linked
npx --yes supabase@latest migration repair 20260810001100 --status applied --linked
npx --yes supabase@latest migration repair 20260810001200 --status applied --linked
npx --yes supabase@latest migration repair 20260810001300 --status applied --linked
npx --yes supabase@latest migration repair 20260810001400 --status applied --linked
npx --yes supabase@latest migration repair 20260810001500 --status applied --linked
npx --yes supabase@latest migration repair 20260810001600 --status applied --linked
npx --yes supabase@latest migration repair 20260811000100 --status applied --linked
npx --yes supabase@latest migration repair 20260811000200 --status applied --linked
npx --yes supabase@latest migration repair 20260811000300 --status applied --linked
npx --yes supabase@latest migration repair 20260811000400 --status applied --linked
npx --yes supabase@latest migration repair 20260811000500 --status applied --linked
npx --yes supabase@latest migration repair 20260811000600 --status applied --linked
npx --yes supabase@latest migration repair 20260811000700 --status applied --linked
npx --yes supabase@latest migration repair 20260815000100 --status applied --linked
npx --yes supabase@latest migration repair 20260815000200 --status applied --linked
npx --yes supabase@latest migration repair 20260815000300 --status applied --linked
```

Jangan menjalankan `migration repair` untuk version yang belum benar-benar ada di database. Khusus remote saat ini, baris `20260815000200` dan `20260815000300` baru boleh dijalankan setelah kedua file SQL diterapkan sukses secara berurutan. Perintah repair hanya memperbaiki tabel riwayat migration; perintah itu tidak menjalankan SQL migration.

Jika RPC/view baru tetap menghasilkan `PGRST202` setelah SQL berhasil, refresh schema cache dari SQL Editor:

```sql
notify pgrst, 'reload schema';
```

## Full catalog audit

Generate query read-only dari seluruh migration lokal, lalu jalankan hasilnya melalui Supabase SQL Editor:

```powershell
npm run audit:catalog --silent
```

Generator saat ini membaca 28 migration dan memeriksa 896 object katalog: 32 tabel, 333 kolom, 17 public view, 130 signature fungsi termasuk 4 helper proyeksi privat, 136 trigger, 73 policy `public`, 4 policy Storage, 32 index, 102 constraint, 32 tabel `FORCE RLS`, extension `pgcrypto`, 3 bucket, dan publication Realtime. Baseline remote terakhir masih `863 PASS, 0 FAIL` dari schema sampai `20260815000100`; hasil 896 object baru menjadi bukti remote setelah `00200` dan `00300` diterapkan lalu query audit dijalankan ulang.

Setelah migration terverifikasi, set secrets dan deploy Edge Function:

```powershell
npx --yes supabase@latest secrets set ALLOWED_ORIGINS="https://domain-produksi.example,http://localhost:5173" RATE_LIMIT_SALT="GANTI_DENGAN_NILAI_ACAK_MINIMAL_32_KARAKTER" --project-ref dfcemphzlafytsrwlhrb
npx --yes supabase@latest functions deploy admin-users --project-ref dfcemphzlafytsrwlhrb
npx --yes supabase@latest functions deploy submit-aspiration --project-ref dfcemphzlafytsrwlhrb --no-verify-jwt
```

`supabase link`/`db push` membutuhkan Supabase Personal Access Token dan password database. Anon public key hanya untuk client aplikasi dan tidak memiliki hak menjalankan DDL. `admin-users` tetap memakai verifikasi JWT; hanya `submit-aspiration` yang dideploy dengan `--no-verify-jwt` karena menerima submit anonim.

## RPC Data Warga dan Iuran

Frontend vertical slice menggunakan RPC berikut agar perubahan lintas tabel berjalan dalam satu transaksi:

- `save_resident_house(...) returns jsonb`
- `soft_delete_resident_house(p_house_id uuid) returns void`
- `import_resident_houses(p_rows jsonb) returns jsonb` (`residents.import` + `residents.create`)
- `list_dues_house_directory() returns table (...)`
- `record_dues_payments(...) returns setof dues_payments`
- `correct_dues_payment(p_payment_id uuid) returns dues_payments`
- `set_dues_period_rate(...) returns dues_period_rates`

Pembayaran multi-bulan menghasilkan satu row per periode dengan `batch_id` yang sama. Nominal disalin ke `dues_payments.amount` saat pembayaran dicatat, sehingga perubahan rate berikutnya tidak mengubah histori lama.

## RPC akun, role, dan Trash

Mutation akun pengurus dan assignment role tidak lagi dilakukan dengan write tabel langsung. Gunakan RPC authenticated berikut; validasi Superadmin dan proteksi Superadmin aktif terakhir dijalankan di database:

- `set_staff_account_active(p_user_id uuid, p_is_active boolean) returns profiles`
- `assign_staff_role(p_user_id uuid, p_role_id uuid) returns user_roles`
- `revoke_staff_role(p_user_id uuid, p_role_id uuid) returns void`

Trash menggunakan:

- `list_trash_items(p_module text, p_limit integer, p_offset integer) returns table (...)`
- `restore_trash_item(p_table_name text, p_entity_id uuid) returns jsonb`
- `permanently_delete_trash_item(...) returns jsonb` untuk entity non-media
- `prepare_permanent_delete_media(...) returns jsonb` lalu `finalize_permanent_delete_media(...) returns jsonb` untuk media

Operasi Trash membutuhkan permission `trash.manage`; hard delete juga dibatasi ke Superadmin saat maintenance mode aktif. Restore memvalidasi parent dan invariant entity sebelum membuka soft delete. Untuk media, UI menjalankan `prepare` -> menghapus seluruh path Storage yang dikembalikan database -> `finalize`; kegagalan Storage menghentikan proses sebelum metadata dihapus. Restore rumah juga memulihkan seluruh histori household rumah yang ikut terhapus oleh operasi Data Warga.

## Bootstrap Superadmin

1. Buat user pertama melalui Supabase Dashboard atau Admin Auth API yang hanya berjalan di server.
2. Ambil UUID user dari `auth.users`.
3. Jalankan SQL berikut melalui SQL Editor dengan hak database admin:

```sql
insert into public.user_roles (user_id, role_id)
select 'GANTI-DENGAN-UUID-USER'::uuid, id
from public.roles
where key = 'superadmin'
on conflict do nothing;
```

Tidak ada auto-promote dari `raw_user_meta_data` karena metadata signup tidak boleh menjadi sumber hak Superadmin.

Pembuatan user pengurus dan reset password harus memakai Admin Auth API dari Edge Function/server tepercaya. Operasi tersebut tidak boleh dipanggil menggunakan `service_role` dari browser.

## Context akses frontend

Setelah login, frontend memanggil RPC authenticated berikut:

```ts
const { data, error } = await supabase.rpc('my_access_context')
```

Shape hasilnya:

```json
{
  "user_id": "00000000-0000-0000-0000-000000000000",
  "is_active": true,
  "is_superadmin": false,
  "roles": [
    { "key": "bendahara", "name": "Bendahara" }
  ],
  "permissions": [
    "funds.create",
    "funds.update",
    "funds.view"
  ]
}
```

- `roles` selalu array object `{ key, name }`.
- `permissions` selalu array string yang sudah unik dan terurut.
- Superadmin menerima seluruh permission key, selain `is_superadmin: true`.
- Akun nonaktif menerima role dan permission kosong.
- UI memakai context ini untuk menu/route guard, tetapi database RLS tetap menjadi pengaman utama.

Semua pemeriksaan permission dashboard juga memvalidasi `session_id` JWT terhadap `auth.sessions.created_at`. Sesi ditolak setelah usia absolut delapan jam, termasuk setelah access token di-refresh. Token tanpa `session_id`, session yang sudah tidak ada, dan akun nonaktif menerima context tanpa akses. Frontend tetap perlu menangani respons `42501` dengan logout dan kembali ke halaman login.

## Akses data publik

Client publik hanya diberi `SELECT` pada view yang sudah menghapus field privat:

- `public_media`
- `public_fund_activities`
- `public_fund_transactions`
- `public_agendas`
- `public_attendance_summary`
- `public_agenda_minutes`
- `public_aspirations`
- `public_announcements`
- `public_gallery_albums`
- `public_gallery_album_items`
- `public_history_timeline`
- `public_community_profile`
- `public_homepage_settings`
- `public_system_settings`
- `public_system_information`
- `public_legal_documents`
- `public_statistics`

Jangan memberi role `anon` akses ke tabel dasar. Setelah migration `00200`, 17 view publik menjadi wrapper `security_invoker` + `security_barrier` di atas proyeksi `security definer` dalam schema privat tanpa `USAGE` untuk client. Boundary ini menjaga nama warga, nomor kontak, iuran rumah, token anonim, actor UUID, internal note, draft, role, permission, dan audit log agar tidak ikut terkirim.

Allowlist execute `anon` setelah `00200` hanya `can_read_media_object`, `cast_aspiration_vote`, `public_homepage_statistics`, dan `submit_agenda_checkin_request`. Helper internal serta RPC admin tidak boleh dapat dipanggil `anon`.

Jika menambah kolom privat pada tabel dasar, jangan menambahkannya ke view publik tanpa security review.

## Aspirasi anonim dan voting

Voting tetap memakai RPC publik. Submit Aspirasi wajib melalui Edge Function `submit-aspiration`; migration `013` mencabut execute `submit_aspiration` dari `anon`/`authenticated`, sedangkan RPC reservasi, abort, dan finalisasi hanya dapat dijalankan `service_role` dari backend tepercaya.

Gunakan RPC berikut hanya untuk voting:

```ts
await supabase.rpc('cast_aspiration_vote', {
  p_aspiration_id: aspirationId,
  p_anonymous_token: deviceToken,
  p_vote: 1
})
```

Database hanya menyimpan SHA-256 token dan membatasi satu aspirasi per token per tanggal Asia/Jakarta. Edge Function membuat reservasi per percobaan berdasarkan token dan hash jaringan sebelum upload. Token browser tetap merupakan guard best-effort; rate limit platform/WAF tetap direkomendasikan untuk produksi.

Upload lampiran anonim tidak dibuka langsung melalui Storage RLS. Browser mengirim tiga variant WebP yang sudah dioptimalkan ke Edge Function; server memvalidasi signature, dimensi, ukuran, aspect ratio, dan konsistensi variant sebelum upload. Metadata lampiran disimpan dengan `is_public = false`, terikat ke hash perangkat, dan hanya view Aspirasi publik yang dapat mengekspos referensinya setelah aspirasi dipublikasikan.

`finalize_aspiration_upload` membuat row aspirasi, guard submit harian, dan perubahan reservasi menjadi `completed` dalam satu transaksi. Operasi ini idempotent untuk retry dengan reservation dan payload yang sama. Jika commit berhasil tetapi respons transport hilang, Edge Function memeriksa status reservasi dan mempertahankan media; rollback Storage/metadata hanya dilakukan saat reservasi dipastikan gagal.

## Media dan Storage

Bucket dibuat private:

- `dconnect-public`
- `dconnect-private`
- `dconnect-system`

Object publik dibaca melalui signed URL dan hanya jika memiliki row `media` aktif dengan `is_public = true`. Soft delete row `media` menghentikan pembuatan signed URL baru; signed URL lama tetap berlaku sampai masa berlakunya habis.

Batas sumber 10 MB, pemeriksaan dimensi, kompresi, konversi WebP, resize, thumbnail/preview/full optimized, multi-upload, progress, dan rollback object sudah diterapkan pada pipeline Media Library. Upload anonim Aspirasi memakai Edge Function `submit-aspiration`; prosedur audit dan cleanup orphan dijelaskan di `docs/OPERATIONS.md`.

## Realtime tanpa payload privat

Hanya `public_change_events` yang dimasukkan ke publication `supabase_realtime`. Payload berisi:

```text
id, module, entity_id, action, occurred_at
```

Frontend berlangganan tabel tersebut lalu melakukan refetch pada view publik terkait. Tabel dasar tidak perlu dipublikasikan, sehingga realtime tidak mengirim `created_by`, `internal_note`, data warga, iuran, token vote, atau field privat lain.

Helper `cleanup_public_change_events(p_retain, p_batch_limit)` menghapus event lama secara batch dan hanya dapat dijalankan Superadmin, `service_role`, atau database admin. Jadwalkan dari SQL Editor sebagai database admin, misalnya dengan `pg_cron` setelah extension tersebut diaktifkan:

```sql
select cron.schedule(
  'dconnect-cleanup-public-change-events',
  '17 * * * *',
  $$select public.cleanup_public_change_events(interval '30 days', 100000);$$
);
```

Pantau volume tabel dan sesuaikan retensi 7-30 hari. Jangan menjalankan helper maintenance ini dari client publik.

## Soft delete dan audit

- Tabel penting tidak memberi privilege `DELETE` kepada client authenticated.
- Delete normal dilakukan dengan mengisi `deleted_at`; trigger mengisi `deleted_by` dan memeriksa permission delete.
- Restore dilakukan dengan mengosongkan `deleted_at` dan membutuhkan `trash.manage` atau Superadmin.
- Penghapusan fisik Storage hanya diizinkan untuk Superadmin.
- `audit_logs` append-only dari sisi client: tidak ada policy/grant insert, update, atau delete.
- Restore Trash memvalidasi parent aktif; child hasil cascade hanya ikut dipulihkan bila metadata waktu/pelakunya sama dengan event delete parent.
- Hard delete entity non-media memakai `permanently_delete_trash_item` dan hanya berhasil untuk Superadmin saat maintenance mode aktif dengan frasa `HAPUS PERMANEN`; foreign key tetap fail-closed.
- Hard delete media tidak dapat melewati RPC umum. UI menjalankan `prepare_permanent_delete_media`, menghapus seluruh original/variant path dari Storage, lalu memanggil `finalize_permanent_delete_media` hanya jika penghapusan Storage sukses.

## Konfigurasi di luar migration

Hal berikut tetap perlu dikunci pada Supabase Dashboard, server, atau aplikasi:

- Nonaktifkan public signup; akun pengurus hanya dibuat Superadmin melalui backend.
- Selaraskan konfigurasi Auth dengan batas sesi absolut delapan jam yang sudah dipaksa oleh database, lalu pastikan frontend melakukan logout saat sesi ditolak.
- Simpan `service_role` hanya pada secret server/Edge Function.
- Terapkan rate limit jaringan untuk aspirasi/voting dan upload.
- Jadwalkan cleanup event realtime dan audit orphan media sesuai `docs/OPERATIONS.md`.
- Lengkapi konten legal sebelum mengubah `is_published` menjadi `true`.
- Jadwalkan backup dan uji restore melalui Supabase/provider sesuai `docs/OPERATIONS.md`.

## Verifikasi minimum sebelum production

Remote saat ini masih berada pada baseline katalog `863 PASS, 0 FAIL` sampai migration `20260815000100`. Hasil verifier sebelum `00200`/`00300` bukan release gate final. Setelah kedua migration diterapkan, jalankan `supabase/manual/verify_platform_acceptance.sql`, catalog audit 896 object, lalu `npm run verify:remote`; jangan menyimpan kredensial authenticated yang dipakai sementara.

1. Terapkan `20260815000200_platform_acceptance_fixes.sql`, lalu `20260815000300_trash_integrity_hardening.sql`; jangan membalik urutan.
2. Reload schema cache dan jalankan `supabase/manual/verify_platform_acceptance.sql` melalui SQL Editor.
3. Jalankan migration pada database kosong dan catalog audit 896 object.
4. Uji anon hanya dapat membaca view `public_*`, event realtime, dan empat RPC allowlist; submit Aspirasi wajib melewati Edge Function.
5. Uji anon gagal membaca tabel privat serta gagal menjalankan helper/admin RPC.
6. Uji setiap template role terhadap operasi select/insert/update/soft delete yang relevan.
7. Uji akun `is_active = false` kehilangan seluruh akses dashboard.
8. Uji invariant rumah/household, pembayaran aktif, restore Trash, dan lifecycle permanent-delete media.
9. Uji audit tidak dapat dimutasi melalui client dan signed URL media privat/soft-deleted ditolak.
10. Uji realtime hanya memuat event invalidasi tanpa data privat.
