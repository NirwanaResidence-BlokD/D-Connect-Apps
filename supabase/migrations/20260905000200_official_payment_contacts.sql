begin;

-- Contact numbers are private administration data. Only the sanitized active
-- list is exposed through public_system_settings for WhatsApp deep links.
create table if not exists public.official_contacts (
  role_key text primary key,
  label text not null,
  phone text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint official_contacts_role_key_valid check (role_key ~ '^[a-z][a-z0-9_]*$'),
  constraint official_contacts_label_valid check (char_length(btrim(label)) between 2 and 80),
  constraint official_contacts_phone_valid check (phone ~ '^\+?[0-9]{8,15}$'),
  constraint official_contacts_sort_order_valid check (sort_order >= 0)
);

revoke all on table public.official_contacts from public, anon, authenticated;

create or replace function public.list_official_contacts()
returns table (
  role_key text,
  label text,
  phone text,
  is_active boolean,
  sort_order integer
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_superadmin() then
    raise exception 'Hanya Superadmin yang dapat melihat nomor pengurus.' using errcode = '42501';
  end if;

  return query
  select contact.role_key, contact.label, contact.phone, contact.is_active, contact.sort_order
  from public.official_contacts contact
  order by contact.sort_order, contact.label;
end;
$$;

create or replace function public.save_official_contacts(p_contacts jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  item jsonb;
  normalized_role text;
  normalized_label text;
  normalized_phone text;
  normalized_active boolean;
  normalized_order integer;
begin
  if not public.is_superadmin() then
    raise exception 'Hanya Superadmin yang dapat mengubah nomor pengurus.' using errcode = '42501';
  end if;

  if jsonb_typeof(coalesce(p_contacts, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_contacts, '[]'::jsonb)) > 20 then
    raise exception 'Daftar nomor pengurus maksimal berisi 20 kontak.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_contacts, '[]'::jsonb)) entry
    group by lower(btrim(entry ->> 'role_key'))
    having count(*) > 1
  ) then
    raise exception 'Satu peran hanya boleh memiliki satu nomor pengurus.' using errcode = '23505';
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_contacts, '[]'::jsonb))
  loop
    if jsonb_typeof(item) <> 'object' then
      raise exception 'Format kontak pengurus tidak valid.' using errcode = '22023';
    end if;

    normalized_role := lower(btrim(coalesce(item ->> 'role_key', '')));
    normalized_label := btrim(coalesce(item ->> 'label', ''));
    normalized_phone := regexp_replace(btrim(coalesce(item ->> 'phone', '')), '[^0-9+]', '', 'g');
    normalized_active := coalesce((item ->> 'is_active')::boolean, true);
    normalized_order := coalesce((item ->> 'sort_order')::integer, 0);

    if normalized_role !~ '^[a-z][a-z0-9_]*$'
       or char_length(normalized_label) not between 2 and 80
       or normalized_phone !~ '^\+?[0-9]{8,15}$'
       or normalized_order < 0 then
      raise exception 'Peran, nama, nomor, atau urutan kontak pengurus tidak valid.' using errcode = '22023';
    end if;

    insert into public.official_contacts (role_key, label, phone, is_active, sort_order, updated_by, updated_at)
    values (normalized_role, normalized_label, normalized_phone, normalized_active, normalized_order, auth.uid(), now())
    on conflict (role_key) do update
      set label = excluded.label,
          phone = excluded.phone,
          is_active = excluded.is_active,
          sort_order = excluded.sort_order,
          updated_by = auth.uid(),
          updated_at = now();
  end loop;

  delete from public.official_contacts contact
  where not exists (
    select 1
    from jsonb_array_elements(coalesce(p_contacts, '[]'::jsonb)) entry
    where lower(btrim(entry ->> 'role_key')) = contact.role_key
  );

  return jsonb_build_object('saved', true, 'count', (select count(*) from public.official_contacts));
end;
$$;

revoke all on function public.list_official_contacts() from public;
revoke all on function public.save_official_contacts(jsonb) from public;
grant execute on function public.list_official_contacts() to authenticated;
grant execute on function public.save_official_contacts(jsonb) to authenticated;

drop trigger if exists write_official_contacts_audit on public.official_contacts;
create trigger write_official_contacts_audit
  after insert or update or delete on public.official_contacts
  for each row execute function public.write_audit_log('settings');

drop trigger if exists emit_public_official_contacts on public.official_contacts;
create trigger emit_public_official_contacts
  after insert or update or delete on public.official_contacts
  for each row execute function public.emit_public_change('settings', 'always');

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
  end as default_qris_storage_path,
  coalesce((
    select jsonb_agg(
      jsonb_build_object('role_key', contact.role_key, 'label', contact.label, 'phone', contact.phone)
      order by contact.sort_order, contact.label
    )
    from public.official_contacts contact
    where contact.is_active
  ), '[]'::jsonb) as official_contacts
from public.system_settings settings
left join public.media logo on logo.id = settings.logo_media_id
left join public.media qris on qris.id = settings.default_qris_media_id
where settings.singleton;

revoke all on table public.public_system_settings from public;
grant select on table public.public_system_settings to anon, authenticated;

notify pgrst, 'reload schema';

commit;
