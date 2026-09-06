begin;

create or replace function public.assert_system_settings_media_asset(
  p_media_id uuid,
  p_label text
)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if p_media_id is null then
    return;
  end if;

  if not exists (
    select 1
    from public.media media
    where media.id = p_media_id
      and media.deleted_at is null
      and media.is_public
      and media.storage_bucket = 'dconnect-system'
      and media.mime_type like 'image/%'
  ) then
    raise exception '% harus menggunakan gambar publik aktif dari bucket aset sistem.', p_label
      using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.assert_system_settings_media_asset(uuid, text) from public;

-- Do not relabel storage metadata: stale legacy references are detached because
-- changing the recorded bucket would not move the corresponding Storage object.
update public.system_settings settings
set logo_media_id = null
where settings.logo_media_id is not null
  and not exists (
    select 1
    from public.media media
    where media.id = settings.logo_media_id
      and media.deleted_at is null
      and media.is_public
      and media.storage_bucket = 'dconnect-system'
      and media.mime_type like 'image/%'
  );

update public.system_settings settings
set default_qris_media_id = null
where settings.default_qris_media_id is not null
  and not exists (
    select 1
    from public.media media
    where media.id = settings.default_qris_media_id
      and media.deleted_at is null
      and media.is_public
      and media.storage_bucket = 'dconnect-system'
      and media.mime_type like 'image/%'
  );

create or replace function public.enforce_system_settings_media_boundary()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  perform public.assert_system_settings_media_asset(new.logo_media_id, 'Logo');
  perform public.assert_system_settings_media_asset(new.default_qris_media_id, 'QRIS');
  return new;
end;
$$;

revoke all on function public.enforce_system_settings_media_boundary() from public;

drop trigger if exists enforce_system_settings_media_boundary on public.system_settings;
create trigger enforce_system_settings_media_boundary
  before insert or update of logo_media_id, default_qris_media_id
  on public.system_settings
  for each row execute function public.enforce_system_settings_media_boundary();

create or replace function public.list_settings_media_choices()
returns table (
  id uuid,
  storage_bucket text,
  storage_path text,
  caption text,
  alt_text text,
  mime_type text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_superadmin() then
    raise exception 'Anda tidak memiliki hak untuk memilih media System Settings.' using errcode = '42501';
  end if;

  return query
  select media.id, media.storage_bucket, media.storage_path, media.caption, media.alt_text, media.mime_type
  from public.media media
  where media.deleted_at is null
    and media.is_public
    and media.storage_bucket = 'dconnect-system'
    and media.mime_type like 'image/%'
  order by media.uploaded_at desc;
end;
$$;

revoke all on function public.list_settings_media_choices() from public;
grant execute on function public.list_settings_media_choices() to authenticated;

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
  current_cash numeric;
  current_waste numeric;
  effective_period date := date_trunc('month', now() at time zone 'Asia/Jakarta')::date;
begin
  if not public.is_superadmin() then
    raise exception 'Anda tidak memiliki hak untuk mengelola System Settings.' using errcode = '42501';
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

  perform public.assert_system_settings_media_asset(p_logo_media_id, 'Logo');
  perform public.assert_system_settings_media_asset(p_default_qris_media_id, 'QRIS');

  select default_amount into current_cash
  from public.dues_categories
  where type = 'monthly_cash';

  select default_amount into current_waste
  from public.dues_categories
  where type = 'waste';

  insert into public.system_settings (
    singleton,
    system_name,
    tagline,
    logo_media_id,
    address,
    map_config,
    default_qris_media_id,
    default_dana,
    default_bank_va,
    default_monthly_cash,
    default_waste_fee,
    footer_text,
    social_links,
    maintenance_mode,
    updated_by
  ) values (
    true,
    btrim(p_system_name),
    btrim(p_tagline),
    p_logo_media_id,
    btrim(p_address),
    coalesce(p_map_config, '{}'::jsonb),
    p_default_qris_media_id,
    coalesce(p_default_dana, '{}'::jsonb),
    coalesce(p_default_bank_va, '{}'::jsonb),
    p_default_monthly_cash,
    p_default_waste_fee,
    btrim(coalesce(p_footer_text, '')),
    coalesce(p_social_links, '[]'::jsonb),
    coalesce(p_maintenance_mode, false),
    auth.uid()
  )
  on conflict (singleton) do update
    set system_name = excluded.system_name,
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
    ('monthly_cash', 'Kas Bulanan', p_default_monthly_cash, effective_period),
    ('waste', 'Iuran Sampah', p_default_waste_fee, effective_period)
  on conflict (type) do update
    set default_amount = excluded.default_amount;

  insert into public.dues_period_rates (category_id, period, amount, created_by)
  select category.id, effective_period, category.default_amount, auth.uid()
  from public.dues_categories category
  where category.type in ('monthly_cash', 'waste')
    and (
      (category.type = 'monthly_cash' and current_cash is distinct from p_default_monthly_cash)
      or (category.type = 'waste' and current_waste is distinct from p_default_waste_fee)
    )
  on conflict (category_id, period) where deleted_at is null do update
    set amount = excluded.amount,
        updated_at = now();

  return settings_row;
end;
$$;

revoke all on function public.save_system_settings(text, text, uuid, text, jsonb, uuid, jsonb, jsonb, numeric, numeric, text, jsonb, boolean) from public;
grant execute on function public.save_system_settings(text, text, uuid, text, jsonb, uuid, jsonb, jsonb, numeric, numeric, text, jsonb, boolean) to authenticated;

create or replace view public.public_system_settings
with (security_barrier = true)
as
select
  settings.system_name,
  settings.tagline,
  case
    when logo.storage_bucket = 'dconnect-system' and logo.is_public and logo.deleted_at is null and logo.mime_type like 'image/%'
      then settings.logo_media_id
    else null
  end as logo_media_id,
  settings.address,
  jsonb_strip_nulls(jsonb_build_object(
    'label', settings.map_config -> 'label',
    'embed_url', settings.map_config -> 'embed_url',
    'external_url', settings.map_config -> 'external_url',
    'latitude', settings.map_config -> 'latitude',
    'longitude', settings.map_config -> 'longitude'
  )) as map_config,
  case
    when qris.storage_bucket = 'dconnect-system' and qris.is_public and qris.deleted_at is null and qris.mime_type like 'image/%'
      then settings.default_qris_media_id
    else null
  end as default_qris_media_id,
  public.safe_public_dana(settings.default_dana) as default_dana,
  public.safe_public_bank(settings.default_bank_va) as default_bank_va,
  settings.footer_text,
  settings.social_links,
  settings.maintenance_mode,
  settings.updated_at,
  case
    when logo.storage_bucket = 'dconnect-system' and logo.is_public and logo.deleted_at is null and logo.mime_type like 'image/%'
      then logo.storage_bucket
    else null
  end as logo_storage_bucket,
  case
    when logo.storage_bucket = 'dconnect-system' and logo.is_public and logo.deleted_at is null and logo.mime_type like 'image/%'
      then logo.storage_path
    else null
  end as logo_storage_path,
  case
    when logo.storage_bucket = 'dconnect-system' and logo.is_public and logo.deleted_at is null and logo.mime_type like 'image/%'
      then logo.alt_text
    else null
  end as logo_alt_text,
  case
    when qris.storage_bucket = 'dconnect-system' and qris.is_public and qris.deleted_at is null and qris.mime_type like 'image/%'
      then qris.storage_bucket
    else null
  end as default_qris_storage_bucket,
  case
    when qris.storage_bucket = 'dconnect-system' and qris.is_public and qris.deleted_at is null and qris.mime_type like 'image/%'
      then qris.storage_path
    else null
  end as default_qris_storage_path
from public.system_settings settings
left join public.media logo on logo.id = settings.logo_media_id
left join public.media qris on qris.id = settings.default_qris_media_id
where settings.singleton;

revoke all on table public.public_system_settings from public;
grant select on table public.public_system_settings to anon, authenticated;

notify pgrst, 'reload schema';

commit;
