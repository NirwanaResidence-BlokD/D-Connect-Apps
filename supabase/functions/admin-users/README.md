# admin-users Edge Function

Operasi Supabase Auth yang memerlukan `service_role` hanya dijalankan di function ini. Browser mengirim JWT user aktif; function memverifikasi JWT dan `my_access_context().is_superadmin` sebelum membuat akun atau mereset password.

## Secrets

Built-in hosted secrets berikut harus tersedia:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Tambahkan allowlist origin, dipisahkan koma dan tanpa trailing slash:

```powershell
supabase secrets set ALLOWED_ORIGINS="https://d-connect.example.com,http://localhost:5173"
```

Jangan pernah menambahkan `SUPABASE_SERVICE_ROLE_KEY` ke `.env` Vite atau variabel berawalan `VITE_`.

## Deploy

Terapkan migration lebih dahulu, kemudian deploy dengan verifikasi JWT aktif:

```powershell
supabase db push
supabase functions deploy admin-users --project-ref dfcemphzlafytsrwlhrb
```

Function mendukung payload:

```json
{ "action": "create", "email": "user@example.com", "display_name": "Nama", "password": "password-final", "role_ids": ["uuid"] }
```

```json
{ "action": "reset_password", "user_id": "uuid", "password": "password-final-baru" }
```

Pembuatan akun menggunakan kompensasi: jika assignment role gagal, Auth user yang baru dibuat langsung dihapus kembali. Password tidak pernah ditulis ke log atau Audit Log.
