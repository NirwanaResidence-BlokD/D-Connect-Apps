# Manual Supabase Catch-up

Status 5 September 2026: remote project `dfcemphzlafytsrwlhrb` sudah sampai `20260815000300_trash_integrity_hardening.sql`. Migration `00200` dan `00300` telah dijalankan berurutan melalui SQL Editor dan keduanya sukses.

## Platform acceptance dan Trash integrity

1. Review lalu jalankan `../migrations/20260815000200_platform_acceptance_fixes.sql` sebagai satu eksekusi SQL Editor.
2. Hanya setelah langkah pertama sukses, review lalu jalankan `../migrations/20260815000300_trash_integrity_hardening.sql` sebagai eksekusi terpisah.
3. Jangan menandai version `00200`/`00300` sebagai applied melalui CLI sebelum SQL masing-masing benar-benar sukses.
4. Reload schema cache:

```sql
notify pgrst, 'reload schema';
```

5. Jalankan `verify_platform_acceptance.sql`. Query ini read-only dan memeriksa view wrapper/proyeksi, ACL fungsi, boundary schema privat, Dashboard, Trash, FK, dan invariant acceptance.
6. Generate catalog audit dengan `npm run audit:catalog --silent`, lalu jalankan query hasilnya. Audit remote setelah kedua migration menghasilkan `890 PASS, 0 FAIL`.
7. Jalankan `npm run verify:remote` dalam mode publik dan authenticated, lalu periksa Security Advisor serta denial matrix.

## Data Warga publik

Setelah migration dasar dan hardening selesai, jalankan `../migrations/20260906000100_public_dues_period_filter.sql` sebagai satu eksekusi SQL Editor. Migration ini memperbarui view `public.public_dues_status` dengan 165 baris (55 rumah D1-D56, D13 dilewati, untuk bulan lalu, berjalan, dan depan), periode otomatis `Asia/Jakarta`, dan hanya kolom nomor rumah serta status pembayaran Kas/Sampah. Setelah sukses, jalankan `notify pgrst, 'reload schema';`, `verify_platform_acceptance.sql`, dan `npm run verify:remote`.

Untuk menerbitkan visi komunitas yang telah disetujui, jalankan `../migrations/20260906000200_final_vision_content.sql` setelah migration Data Warga. Query hanya mengubah nilai seed lama dan tidak menimpa visi custom yang sudah diedit admin.

## Aspirasi dengan identitas rumah

Setelah perubahan modul Aspirasi ini, jalankan `../migrations/20260905000100_aspiration_reporter_identity.sql` sebagai satu eksekusi SQL Editor. Migration ini menambahkan snapshot nomor rumah/nama kepala keluarga, memperbarui projection publik yang aman, dan menonaktifkan signature finalisasi lama yang tidak meminta nomor rumah. Setelah sukses, deploy ulang Edge Function `submit-aspiration` agar form baru dapat mengirim `house_number`.

Baseline remote sebelum dua migration ini adalah 863 object dengan `863 PASS, 0 FAIL`. Setelah keduanya, catalog audit remote menjadi `890 PASS, 0 FAIL` dan acceptance verifier tidak menemukan `FAIL`.

## Catch-up marker lama

1. Jalankan `verify_remote_migrations_008_017.sql` melalui SQL Editor.
2. Terapkan hanya migration dengan hasil `applied = false`, tetap dalam urutan `008` sampai `017`.
3. Jalankan satu file migration per eksekusi dan tunggu status sukses sebelum melanjutkan.
4. Jika satu migration gagal, hentikan urutan dan simpan pesan error lengkap.
5. Setelah semua bernilai `true`, jalankan:

```sql
notify pgrst, 'reload schema';
```

6. Jalankan kembali `verify_remote_migrations_008_017.sql`, lalu dari terminal project jalankan `npm run verify:remote`.

## Repair access-admin dan RBAC

QA authenticated 11 Agustus 2026 menemukan lima RPC migration `20260810000400_access_admin_api.sql` tidak ada di remote meskipun marker `008`-`017` lulus. Terapkan berurutan:

1. `../migrations/20260810000400_access_admin_api.sql`
2. `../migrations/20260811000200_custom_role_permission_dependencies.sql`
3. `../migrations/20260811000300_residents_import_permission.sql`
4. `../migrations/20260811000400_module_media_trigger_table_guard.sql`
5. `notify pgrst, 'reload schema';`

Sesudahnya, pastikan halaman `/dashboard/users` dan `/dashboard/roles` memuat snapshot akun/permission. Migration `20260811000400` juga wajib sebelum menjalankan seed walkthrough agar insert transaksi Dana tidak gagal pada trigger lampiran Pengumuman.

## Seed walkthrough opsional

`seed_demo_public_walkthrough.sql` mengisi data publik demo secara idempotent tanpa menyentuh D26, warga, Auth, Media, atau Storage. Cleanup ada di bagian akhir dan default-nya nonaktif. Remote project `dfcemphzlafytsrwlhrb` sudah menjalankan seed ini pada 11 Agustus 2026.

Deployment `admin-users` dan `submit-aspiration` bukan operasi SQL Editor dan dilakukan setelah migration database selesai.
