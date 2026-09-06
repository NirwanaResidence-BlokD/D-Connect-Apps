begin;

-- Re-apply the settings writer for projects that already ran the original
-- settings migration. Payment destinations remain Superadmin-only remotely.
create or replace function public.save_system_settings(
  p_system_name text,
  p_tagline text,
  p_logo_media_id uuid,
  p_address text,
  p_map_config jsonb,
  p_default_qris_media_id uuid,
  p_default_dana jsonb,
  p_default_bank_va jsonb,
  p_default_monthly_cash numeric,
  p_default_waste_fee numeric,
  p_footer_text text,
  p_social_links jsonb,
  p_maintenance_mode boolean
)
returns public.system_settings
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  settings_row public.system_settings%rowtype;
  current_row public.system_settings%rowtype;
  current_cash numeric;
  current_waste numeric;
begin
  if not public.is_active_account() or not public.has_permission('settings.manage') then
    raise exception 'Anda tidak memiliki hak untuk mengelola pengaturan sistem.' using errcode = '42501';
  end if;

  perform public.assert_valid_system_settings_payload(
    p_system_name,
    p_tagline,
    p_address,
    coalesce(p_map_config, '{}'::jsonb),
    coalesce(p_default_dana, '{}'::jsonb),
    coalesce(p_default_bank_va, '{}'::jsonb),
    p_default_monthly_cash,
    p_default_waste_fee,
    coalesce(p_footer_text, ''),
    coalesce(p_social_links, '[]'::jsonb)
  );

  if p_logo_media_id is not null and not exists (
    select 1 from public.media
    where id = p_logo_media_id and deleted_at is null and is_public and mime_type like 'image/%'
  ) then
    raise exception 'Logo harus menggunakan gambar publik yang aktif.' using errcode = '22023';
  end if;

  if p_default_qris_media_id is not null and not exists (
    select 1 from public.media
    where id = p_default_qris_media_id and deleted_at is null and is_public and mime_type like 'image/%'
  ) then
    raise exception 'QRIS harus menggunakan gambar publik yang aktif.' using errcode = '22023';
  end if;

  select * into current_row from public.system_settings where singleton for update;

  if not public.is_superadmin()
     and (
       current_row.singleton is distinct from true
       or current_row.default_qris_media_id is distinct from p_default_qris_media_id
       or current_row.default_dana is distinct from coalesce(p_default_dana, '{}'::jsonb)
       or current_row.default_bank_va is distinct from coalesce(p_default_bank_va, '{}'::jsonb)
     ) then
    raise exception 'Hanya Superadmin yang dapat mengubah metode pembayaran.' using errcode = '42501';
  end if;

  if coalesce(current_row.maintenance_mode, false) is distinct from coalesce(p_maintenance_mode, false)
     and not public.is_superadmin() then
    raise exception 'Mode pemeliharaan hanya dapat diubah Superadmin.' using errcode = '42501';
  end if;

  select default_amount into current_cash from public.dues_categories where type = 'monthly_cash';
  select default_amount into current_waste from public.dues_categories where type = 'waste';

  if (current_cash is distinct from p_default_monthly_cash or current_waste is distinct from p_default_waste_fee)
     and not public.has_permission('dues.manage') then
    raise exception 'Mengubah nominal iuran juga memerlukan izin pengelolaan iuran.' using errcode = '42501';
  end if;

  insert into public.system_settings (
    singleton, system_name, tagline, logo_media_id, address, map_config,
    default_qris_media_id, default_dana, default_bank_va,
    default_monthly_cash, default_waste_fee, footer_text, social_links,
    maintenance_mode, updated_by
  ) values (
    true, btrim(p_system_name), btrim(p_tagline), p_logo_media_id, btrim(p_address),
    coalesce(p_map_config, '{}'::jsonb), p_default_qris_media_id,
    coalesce(p_default_dana, '{}'::jsonb), coalesce(p_default_bank_va, '{}'::jsonb),
    p_default_monthly_cash, p_default_waste_fee, btrim(coalesce(p_footer_text, '')),
    coalesce(p_social_links, '[]'::jsonb), coalesce(p_maintenance_mode, false), auth.uid()
  )
  on conflict (singleton) do update set
    system_name = excluded.system_name,
    tagline = excluded.tagline,
    logo_media_id = excluded.logo_media_id,
    address = excluded.address,
    map_config = excluded.map_config,
    default_qris_media_id = excluded.default_qris_media_id,
    default_dana = excluded.default_dana,
    default_bank_va = excluded.default_bank_va,
    default_monthly_cash = excluded.default_monthly_cash,
    default_waste_fee = excluded.default_waste_fee,
    footer_text = excluded.footer_text,
    social_links = excluded.social_links,
    maintenance_mode = excluded.maintenance_mode,
    updated_by = auth.uid()
  returning * into settings_row;

  insert into public.dues_categories (type, name, default_amount, active_from)
  values
    ('monthly_cash', 'Kas Bulanan', p_default_monthly_cash, date_trunc('month', current_date)::date),
    ('waste', 'Iuran Sampah', p_default_waste_fee, date_trunc('month', current_date)::date)
  on conflict (type) do update set default_amount = excluded.default_amount;

  return settings_row;
end;
$$;

revoke all on function public.save_system_settings(text, text, uuid, text, jsonb, uuid, jsonb, jsonb, numeric, numeric, text, jsonb, boolean) from public;
grant execute on function public.save_system_settings(text, text, uuid, text, jsonb, uuid, jsonb, jsonb, numeric, numeric, text, jsonb, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
