# submit-aspiration Edge Function

Function publik ini menjadi satu-satunya jalur submit Aspirasi, baik dengan maupun tanpa lampiran. Lampiran dioptimalkan browser menjadi tiga variant WebP. Service role hanya digunakan di server untuk reservasi rate limit, upload Storage, registrasi metadata, dan finalisasi database atomik melalui `finalize_aspiration_upload`.

## Konfigurasi

Set origin website produksi dan lokal:

```powershell
supabase secrets set ALLOWED_ORIGINS="https://domain-d-connect.example,http://localhost:5173"
supabase secrets set RATE_LIMIT_SALT="GANTI_DENGAN_NILAI_ACAK_MINIMAL_32_KARAKTER"
```

Built-in hosted secrets `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` wajib tersedia. Jangan menaruh service role di `.env` Vite.

## Deploy

Terapkan migration sampai `20260811000100_system_settings_asset_boundary.sql` terlebih dahulu dan pastikan RPC migration `013` sudah terlihat pada schema cache.

```powershell
supabase functions deploy submit-aspiration --project-ref dfcemphzlafytsrwlhrb --no-verify-jwt
```

`--no-verify-jwt` diperlukan karena pengirim dapat anonim; keamanan function tetap fail-closed melalui origin allowlist, entri pertama `x-forwarded-for`, `RATE_LIMIT_SALT`, dan RPC yang hanya menerima `service_role`.

## Alur Aman dan Retry

1. Request body dibatasi berdasarkan byte yang benar-benar dibaca sampai 12 MB; `Content-Length` hanya dipakai untuk penolakan awal bila tersedia.
2. Function memvalidasi origin wajib, honeypot, isi aspirasi, signature/dimensi WebP, batas tiap variant, aspect ratio, dan konsistensi metadata.
3. `reserve_aspiration_upload` membuat reservasi per percobaan sebelum Storage ditulis dan membatasi token perangkat serta hash jaringan.
4. Media anonim dicatat dengan `is_public = false`, path tanpa hash perangkat, dan ownership hash terpisah agar tidak dapat dipakai ulang perangkat lain.
5. `finalize_aspiration_upload` secara atomik membuat aspirasi, guard harian, dan menandai reservasi selesai. Pemanggilan ulang dengan payload identik mengembalikan ID aspirasi yang sama.
6. Bila commit berhasil tetapi respons hilang, status reservasi dipakai untuk memulihkan ID tanpa menghapus media. Bila database memastikan kegagalan, metadata dan object Storage dibersihkan secara kompensasi.

Setelah deploy, uji request tanpa origin, body di atas batas, variant palsu/tidak konsisten, retry payload identik, retry payload berbeda, dan kegagalan sesudah upload untuk memastikan tidak ada row atau object ganda.
