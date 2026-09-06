begin;

alter table public.community_profile
  add column if not exists draft_vision text,
  add column if not exists draft_missions jsonb,
  add column if not exists published_by uuid references auth.users(id) on delete set null,
  add column if not exists published_at timestamptz not null default now();

alter table public.community_profile
  drop constraint if exists community_profile_draft_missions_array;
alter table public.community_profile
  add constraint community_profile_draft_missions_array check (
    draft_missions is null or jsonb_typeof(draft_missions) = 'array'
  );

update public.homepage_settings
set hero_content = hero_content || jsonb_build_object(
      'cta_text', coalesce(nullif(hero_content ->> 'cta_text', ''), 'Sampaikan Aspirasi'),
      'cta_link', coalesce(nullif(hero_content ->> 'cta_link', ''), '/aspirasi')
    ),
    draft_hero_content = case
      when draft_hero_content is null then null
      else draft_hero_content || jsonb_build_object(
        'cta_text', coalesce(nullif(draft_hero_content ->> 'cta_text', ''), 'Sampaikan Aspirasi'),
        'cta_link', coalesce(nullif(draft_hero_content ->> 'cta_link', ''), '/aspirasi')
      )
    end
where singleton;

alter table public.homepage_settings
  drop constraint if exists homepage_settings_hero_object,
  drop constraint if exists homepage_settings_draft_hero_object;

alter table public.homepage_settings
  add constraint homepage_settings_hero_object check (
    jsonb_typeof(hero_content) = 'object'
    and hero_content ?& array[
      'heading', 'tagline', 'description', 'platform_description', 'cta_text', 'cta_link'
    ]
  ),
  add constraint homepage_settings_draft_hero_object check (
    draft_hero_content is null
    or (
      jsonb_typeof(draft_hero_content) = 'object'
      and draft_hero_content ?& array[
        'heading', 'tagline', 'description', 'platform_description', 'cta_text', 'cta_link'
      ]
    )
  );

create or replace function public.assert_valid_homepage_payload(
  p_hero_content jsonb,
  p_section_order text[],
  p_section_visibility jsonb,
  p_vision text,
  p_missions jsonb
)
returns void
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  allowed_sections constant text[] := array[
    'funds', 'agenda', 'aspirations', 'announcements', 'statistics',
    'vision_mission', 'history', 'gallery', 'maps'
  ];
  hero_keys constant text[] := array[
    'heading', 'tagline', 'description', 'platform_description', 'cta_text', 'cta_link'
  ];
begin
  if jsonb_typeof(p_hero_content) <> 'object'
     or not (p_hero_content ?& hero_keys)
     or (p_hero_content - hero_keys) <> '{}'::jsonb then
    raise exception 'Konten hero tidak lengkap atau memiliki field yang tidak didukung.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(hero_keys) as key_name
    where jsonb_typeof(p_hero_content -> key_name) <> 'string'
  ) then
    raise exception 'Seluruh field hero harus berupa teks.' using errcode = '22023';
  end if;

  if btrim(p_hero_content ->> 'heading') = ''
     or char_length(btrim(p_hero_content ->> 'heading')) > 120
     or btrim(p_hero_content ->> 'tagline') = ''
     or char_length(btrim(p_hero_content ->> 'tagline')) > 180
     or btrim(p_hero_content ->> 'description') = ''
     or char_length(btrim(p_hero_content ->> 'description')) > 700
     or btrim(p_hero_content ->> 'platform_description') = ''
     or char_length(btrim(p_hero_content ->> 'platform_description')) > 1200
     or btrim(p_hero_content ->> 'cta_text') = ''
     or char_length(btrim(p_hero_content ->> 'cta_text')) > 80 then
    raise exception 'Panjang atau isi konten hero tidak valid.' using errcode = '22023';
  end if;

  if btrim(p_hero_content ->> 'cta_link') !~ '^(\/|#|https:\/\/)' 
     or char_length(btrim(p_hero_content ->> 'cta_link')) > 500 then
    raise exception 'Link tombol hero harus berupa path internal, anchor, atau URL HTTPS.' using errcode = '22023';
  end if;

  if cardinality(p_section_order) <> cardinality(allowed_sections)
     or not (p_section_order <@ allowed_sections)
     or not (allowed_sections <@ p_section_order) then
    raise exception 'Urutan homepage harus memuat tepat sembilan section yang didukung.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_section_visibility) <> 'object'
     or not (p_section_visibility ?& allowed_sections)
     or (p_section_visibility - allowed_sections) <> '{}'::jsonb
     or exists (
       select 1
       from unnest(allowed_sections) as section_key
       where jsonb_typeof(p_section_visibility -> section_key) <> 'boolean'
     ) then
    raise exception 'Konfigurasi visibility homepage tidak valid.' using errcode = '22023';
  end if;

  if btrim(coalesce(p_vision, '')) = '' or char_length(btrim(p_vision)) > 1200 then
    raise exception 'Visi wajib diisi dan maksimal 1.200 karakter.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_missions) <> 'array'
     or jsonb_array_length(p_missions) < 1
     or jsonb_array_length(p_missions) > 12
     or exists (
       select 1
       from jsonb_array_elements(p_missions) as mission(value)
       where jsonb_typeof(mission.value) <> 'string'
          or btrim(mission.value #>> '{}') = ''
          or char_length(btrim(mission.value #>> '{}')) > 300
     ) then
    raise exception 'Daftar misi harus berisi 1 sampai 12 teks yang valid.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.save_homepage_draft(
  p_hero_content jsonb,
  p_section_order text[],
  p_section_visibility jsonb,
  p_vision text,
  p_missions jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  saved_at timestamptz := now();
begin
  if not public.is_active_account() or not public.has_permission('homepage.manage') then
    raise exception 'Anda tidak memiliki hak untuk mengelola homepage.' using errcode = '42501';
  end if;

  perform public.assert_valid_homepage_payload(
    p_hero_content, p_section_order, p_section_visibility, p_vision, p_missions
  );

  update public.homepage_settings
  set draft_hero_content = jsonb_build_object(
        'heading', btrim(p_hero_content ->> 'heading'),
        'tagline', btrim(p_hero_content ->> 'tagline'),
        'description', btrim(p_hero_content ->> 'description'),
        'platform_description', btrim(p_hero_content ->> 'platform_description'),
        'cta_text', btrim(p_hero_content ->> 'cta_text'),
        'cta_link', btrim(p_hero_content ->> 'cta_link')
      ),
      draft_section_order = p_section_order,
      draft_section_visibility = p_section_visibility,
      updated_by = auth.uid(),
      updated_at = saved_at
  where singleton;

  if not found then
    raise exception 'Homepage Settings belum tersedia.' using errcode = 'P0002';
  end if;

  update public.community_profile
  set draft_vision = btrim(p_vision),
      draft_missions = p_missions,
      updated_by = auth.uid(),
      updated_at = saved_at
  where singleton;

  if not found then
    raise exception 'Profil komunitas belum tersedia.' using errcode = 'P0002';
  end if;

  return jsonb_build_object('saved_at', saved_at, 'has_draft', true);
end;
$$;

create or replace function public.discard_homepage_draft()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_active_account() or not public.has_permission('homepage.manage') then
    raise exception 'Anda tidak memiliki hak untuk mengelola homepage.' using errcode = '42501';
  end if;

  update public.homepage_settings
  set draft_hero_content = null,
      draft_section_order = null,
      draft_section_visibility = null,
      updated_by = auth.uid()
  where singleton;

  update public.community_profile
  set draft_vision = null,
      draft_missions = null,
      updated_by = auth.uid()
  where singleton;
end;
$$;

create or replace function public.publish_homepage_draft()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  homepage_row public.homepage_settings%rowtype;
  profile_row public.community_profile%rowtype;
  publish_time timestamptz := now();
begin
  if not public.is_active_account() or not public.has_permission('homepage.manage') then
    raise exception 'Anda tidak memiliki hak untuk menerapkan homepage.' using errcode = '42501';
  end if;

  select * into homepage_row
  from public.homepage_settings
  where singleton
  for update;

  select * into profile_row
  from public.community_profile
  where singleton
  for update;

  if homepage_row.singleton is null or profile_row.singleton is null then
    raise exception 'Konfigurasi homepage belum lengkap.' using errcode = 'P0002';
  end if;

  if homepage_row.draft_hero_content is null
     or homepage_row.draft_section_order is null
     or homepage_row.draft_section_visibility is null
     or profile_row.draft_vision is null
     or profile_row.draft_missions is null then
    raise exception 'Simpan draft lengkap sebelum menerapkannya.' using errcode = '22023';
  end if;

  perform public.assert_valid_homepage_payload(
    homepage_row.draft_hero_content,
    homepage_row.draft_section_order,
    homepage_row.draft_section_visibility,
    profile_row.draft_vision,
    profile_row.draft_missions
  );

  update public.homepage_settings
  set hero_content = homepage_row.draft_hero_content,
      section_order = homepage_row.draft_section_order,
      section_visibility = homepage_row.draft_section_visibility,
      draft_hero_content = null,
      draft_section_order = null,
      draft_section_visibility = null,
      updated_by = auth.uid(),
      published_by = auth.uid(),
      published_at = publish_time
  where singleton;

  update public.community_profile
  set vision = profile_row.draft_vision,
      missions = profile_row.draft_missions,
      draft_vision = null,
      draft_missions = null,
      updated_by = auth.uid(),
      published_by = auth.uid(),
      published_at = publish_time
  where singleton;

  return jsonb_build_object('published_at', publish_time, 'has_draft', false);
end;
$$;

create or replace function public.assert_valid_system_settings_payload(
  p_system_name text,
  p_tagline text,
  p_address text,
  p_map_config jsonb,
  p_default_dana jsonb,
  p_default_bank_va jsonb,
  p_default_monthly_cash numeric,
  p_default_waste_fee numeric,
  p_footer_text text,
  p_social_links jsonb
)
returns void
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  map_keys constant text[] := array['label', 'embed_url', 'external_url', 'latitude', 'longitude'];
  dana_keys constant text[] := array['number', 'account_name', 'label'];
  bank_keys constant text[] := array['bank_name', 'account_number', 'virtual_account', 'account_name', 'label'];
begin
  if btrim(coalesce(p_system_name, '')) = '' or char_length(btrim(p_system_name)) > 100 then
    raise exception 'Nama sistem wajib diisi dan maksimal 100 karakter.' using errcode = '22023';
  end if;
  if btrim(coalesce(p_tagline, '')) = '' or char_length(btrim(p_tagline)) > 180 then
    raise exception 'Tagline wajib diisi dan maksimal 180 karakter.' using errcode = '22023';
  end if;
  if btrim(coalesce(p_address, '')) = '' or char_length(btrim(p_address)) > 500 then
    raise exception 'Alamat wajib diisi dan maksimal 500 karakter.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_footer_text, ''))) > 500 then
    raise exception 'Footer text maksimal 500 karakter.' using errcode = '22023';
  end if;
  if coalesce(p_default_monthly_cash, -1) < 0 or coalesce(p_default_waste_fee, -1) < 0 then
    raise exception 'Nominal default iuran tidak boleh negatif.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_map_config) <> 'object'
     or (p_map_config - map_keys) <> '{}'::jsonb
     or (p_map_config ? 'embed_url' and (
       jsonb_typeof(p_map_config -> 'embed_url') <> 'string'
       or p_map_config ->> 'embed_url' !~ '^https://'
     ))
     or (p_map_config ? 'external_url' and (
       jsonb_typeof(p_map_config -> 'external_url') <> 'string'
       or p_map_config ->> 'external_url' !~ '^https://'
     ))
     or (p_map_config ? 'latitude' and jsonb_typeof(p_map_config -> 'latitude') <> 'number')
     or (p_map_config ? 'longitude' and jsonb_typeof(p_map_config -> 'longitude') <> 'number')
     or (p_map_config ? 'label' and jsonb_typeof(p_map_config -> 'label') <> 'string') then
    raise exception 'Konfigurasi maps tidak valid.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_default_dana) <> 'object'
     or (p_default_dana - dana_keys) <> '{}'::jsonb
     or (p_default_dana <> '{}'::jsonb and (
       btrim(coalesce(p_default_dana ->> 'number', '')) = ''
       or btrim(coalesce(p_default_dana ->> 'account_name', '')) = ''
     )) then
    raise exception 'Konfigurasi DANA default tidak valid.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_default_bank_va) <> 'object'
     or (p_default_bank_va - bank_keys) <> '{}'::jsonb
     or (p_default_bank_va <> '{}'::jsonb and (
       btrim(coalesce(p_default_bank_va ->> 'bank_name', '')) = ''
       or btrim(coalesce(p_default_bank_va ->> 'account_name', '')) = ''
       or (
         btrim(coalesce(p_default_bank_va ->> 'account_number', '')) = ''
         and btrim(coalesce(p_default_bank_va ->> 'virtual_account', '')) = ''
       )
     )) then
    raise exception 'Konfigurasi Bank/VA default tidak valid.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_social_links) <> 'array'
     or jsonb_array_length(p_social_links) > 8
     or exists (
       select 1
       from jsonb_array_elements(p_social_links) as social(value)
       where jsonb_typeof(social.value) <> 'object'
          or not (social.value ?& array['label', 'url'])
          or (social.value - array['label', 'url']::text[]) <> '{}'::jsonb
          or jsonb_typeof(social.value -> 'label') <> 'string'
          or jsonb_typeof(social.value -> 'url') <> 'string'
          or btrim(social.value ->> 'label') = ''
          or char_length(btrim(social.value ->> 'label')) > 60
          or social.value ->> 'url' !~ '^https://'
     ) then
    raise exception 'Daftar social links tidak valid.' using errcode = '22023';
  end if;
end;
$$;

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

  if p_logo_media_id is not null and not exists (
    select 1 from public.media
    where id = p_logo_media_id
      and deleted_at is null
      and is_public
      and mime_type like 'image/%'
  ) then
    raise exception 'Logo harus menggunakan gambar publik yang aktif di Media Library.' using errcode = '22023';
  end if;

  if p_default_qris_media_id is not null and not exists (
    select 1 from public.media
    where id = p_default_qris_media_id
      and deleted_at is null
      and is_public
      and mime_type like 'image/%'
  ) then
    raise exception 'QRIS harus menggunakan gambar publik yang aktif di Media Library.' using errcode = '22023';
  end if;

  select * into current_row
  from public.system_settings
  where singleton
  for update;

  -- Payment destinations are sensitive; only Superadmin may change them.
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
    raise exception 'Maintenance mode hanya dapat diubah Superadmin.' using errcode = '42501';
  end if;

  select default_amount into current_cash
  from public.dues_categories
  where type = 'monthly_cash';

  select default_amount into current_waste
  from public.dues_categories
  where type = 'waste';

  if (current_cash is distinct from p_default_monthly_cash
      or current_waste is distinct from p_default_waste_fee)
     and not public.has_permission('dues.manage') then
    raise exception 'Mengubah nominal default iuran juga memerlukan permission dues.manage.' using errcode = '42501';
  end if;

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
    ('monthly_cash', 'Kas Bulanan', p_default_monthly_cash, date_trunc('month', current_date)::date),
    ('waste', 'Iuran Sampah', p_default_waste_fee, date_trunc('month', current_date)::date)
  on conflict (type) do update
    set default_amount = excluded.default_amount;

  return settings_row;
end;
$$;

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
  if not public.is_active_account() or not public.has_permission('settings.manage') then
    raise exception 'Anda tidak memiliki hak untuk memilih media System Settings.' using errcode = '42501';
  end if;

  return query
  select media.id, media.storage_bucket, media.storage_path, media.caption, media.alt_text, media.mime_type
  from public.media media
  where media.deleted_at is null
    and media.is_public
    and media.mime_type like 'image/%'
  order by media.uploaded_at desc;
end;
$$;

create or replace function public.save_system_information(
  p_system_name text,
  p_version text,
  p_last_update date,
  p_note text
)
returns public.system_information
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  information_row public.system_information%rowtype;
begin
  if not public.is_active_account() or not public.has_permission('system_info.manage') then
    raise exception 'Anda tidak memiliki hak untuk mengelola System Information.' using errcode = '42501';
  end if;

  if btrim(coalesce(p_system_name, '')) = '' or char_length(btrim(p_system_name)) > 100 then
    raise exception 'Nama sistem wajib diisi dan maksimal 100 karakter.' using errcode = '22023';
  end if;
  if btrim(coalesce(p_version, '')) !~ '^v[0-9]+\.[0-9]+\.[0-9]+$' then
    raise exception 'Version harus menggunakan format v1.0.0.' using errcode = '22023';
  end if;
  if p_last_update is null or p_last_update > current_date then
    raise exception 'Last update wajib diisi dan tidak boleh berada di masa depan.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) > 5000 then
    raise exception 'Catatan System Information maksimal 5.000 karakter.' using errcode = '22023';
  end if;

  insert into public.system_information (
    singleton, system_name, version, last_update, note, updated_by
  ) values (
    true, btrim(p_system_name), btrim(p_version), p_last_update, btrim(coalesce(p_note, '')), auth.uid()
  )
  on conflict (singleton) do update
    set system_name = excluded.system_name,
        version = excluded.version,
        last_update = excluded.last_update,
        note = excluded.note,
        updated_by = auth.uid()
  returning * into information_row;

  return information_row;
end;
$$;

create or replace function public.delete_system_information()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_active_account() or not public.has_permission('system_info.manage') then
    raise exception 'Anda tidak memiliki hak untuk menghapus System Information.' using errcode = '42501';
  end if;

  delete from public.system_information where singleton;
  if not found then
    raise exception 'System Information belum tersedia.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.emit_homepage_published_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if tg_table_name = 'homepage_settings' then
    if old.hero_content is distinct from new.hero_content
       or old.section_order is distinct from new.section_order
       or old.section_visibility is distinct from new.section_visibility then
      insert into public.public_change_events (module, action)
      values ('homepage', 'publish');
    end if;
  elsif tg_table_name = 'community_profile' then
    if old.vision is distinct from new.vision
       or old.missions is distinct from new.missions then
      insert into public.public_change_events (module, action)
      values ('community_profile', 'publish');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists emit_public_homepage_settings on public.homepage_settings;
create trigger emit_public_homepage_settings
  after update on public.homepage_settings
  for each row execute function public.emit_homepage_published_change();

drop trigger if exists emit_public_community_profile on public.community_profile;
create trigger emit_public_community_profile
  after update on public.community_profile
  for each row execute function public.emit_homepage_published_change();

drop trigger if exists emit_public_system_information on public.system_information;
create trigger emit_public_system_information
  after insert or update or delete on public.system_information
  for each row execute function public.emit_public_change('system_info', 'always');

-- Keep this migration deployable when an older remote missed the public projection helpers.
create or replace function public.safe_public_media_id(
  p_candidate text,
  p_fallback uuid
)
returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  candidate_uuid uuid;
begin
  begin
    candidate_uuid := nullif(btrim(coalesce(p_candidate, '')), '')::uuid;
  exception when invalid_text_representation then
    candidate_uuid := null;
  end;

  if candidate_uuid is not null and exists (
    select 1 from public.media
    where id = candidate_uuid and is_public and deleted_at is null
  ) then
    return candidate_uuid;
  end if;

  if p_fallback is not null and exists (
    select 1 from public.media
    where id = p_fallback and is_public and deleted_at is null
  ) then
    return p_fallback;
  end if;

  return null;
end;
$$;

create or replace function public.safe_public_dana(p_config jsonb)
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'number', p_config -> 'number',
    'phone', p_config -> 'phone',
    'account_name', p_config -> 'account_name',
    'name', p_config -> 'name',
    'label', p_config -> 'label'
  ));
$$;

create or replace function public.safe_public_bank(p_config jsonb)
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'bank_name', p_config -> 'bank_name',
    'bank_code', p_config -> 'bank_code',
    'account_number', p_config -> 'account_number',
    'virtual_account', p_config -> 'virtual_account',
    'account_name', p_config -> 'account_name',
    'label', p_config -> 'label'
  ));
$$;

revoke all on function public.safe_public_media_id(text, uuid) from public;
revoke all on function public.safe_public_dana(jsonb) from public;
revoke all on function public.safe_public_bank(jsonb) from public;

create or replace view public.public_homepage_settings
with (security_barrier = true)
as
select
  hero_content,
  section_order,
  section_visibility,
  published_at
from public.homepage_settings
where singleton;

create or replace view public.public_community_profile
with (security_barrier = true)
as
select vision, missions, published_at as updated_at
from public.community_profile
where singleton;

create or replace view public.public_system_settings
with (security_barrier = true)
as
select
  settings.system_name,
  settings.tagline,
  case when logo.is_public and logo.deleted_at is null then settings.logo_media_id else null end as logo_media_id,
  settings.address,
  jsonb_strip_nulls(jsonb_build_object(
    'label', settings.map_config -> 'label',
    'embed_url', settings.map_config -> 'embed_url',
    'external_url', settings.map_config -> 'external_url',
    'latitude', settings.map_config -> 'latitude',
    'longitude', settings.map_config -> 'longitude'
  )) as map_config,
  public.safe_public_media_id(null, settings.default_qris_media_id) as default_qris_media_id,
  public.safe_public_dana(settings.default_dana) as default_dana,
  public.safe_public_bank(settings.default_bank_va) as default_bank_va,
  settings.footer_text,
  settings.social_links,
  settings.maintenance_mode,
  settings.updated_at,
  case when logo.is_public and logo.deleted_at is null then logo.storage_bucket else null end as logo_storage_bucket,
  case when logo.is_public and logo.deleted_at is null then logo.storage_path else null end as logo_storage_path,
  case when logo.is_public and logo.deleted_at is null then logo.alt_text else null end as logo_alt_text,
  case when qris.is_public and qris.deleted_at is null then qris.storage_bucket else null end as default_qris_storage_bucket,
  case when qris.is_public and qris.deleted_at is null then qris.storage_path else null end as default_qris_storage_path
from public.system_settings settings
left join public.media logo on logo.id = settings.logo_media_id
left join public.media qris on qris.id = settings.default_qris_media_id
where settings.singleton;

revoke all on function public.assert_valid_homepage_payload(jsonb, text[], jsonb, text, jsonb) from public;
revoke all on function public.save_homepage_draft(jsonb, text[], jsonb, text, jsonb) from public;
revoke all on function public.discard_homepage_draft() from public;
revoke all on function public.publish_homepage_draft() from public;
revoke all on function public.assert_valid_system_settings_payload(text, text, text, jsonb, jsonb, jsonb, numeric, numeric, text, jsonb) from public;
revoke all on function public.save_system_settings(text, text, uuid, text, jsonb, uuid, jsonb, jsonb, numeric, numeric, text, jsonb, boolean) from public;
revoke all on function public.list_settings_media_choices() from public;
revoke all on function public.save_system_information(text, text, date, text) from public;
revoke all on function public.delete_system_information() from public;
revoke all on function public.emit_homepage_published_change() from public;

grant execute on function public.save_homepage_draft(jsonb, text[], jsonb, text, jsonb) to authenticated;
grant execute on function public.discard_homepage_draft() to authenticated;
grant execute on function public.publish_homepage_draft() to authenticated;
grant execute on function public.save_system_settings(text, text, uuid, text, jsonb, uuid, jsonb, jsonb, numeric, numeric, text, jsonb, boolean) to authenticated;
grant execute on function public.list_settings_media_choices() to authenticated;
grant execute on function public.save_system_information(text, text, date, text) to authenticated;
grant execute on function public.delete_system_information() to authenticated;

revoke insert, update, delete on public.community_profile from authenticated;
revoke insert, update, delete on public.homepage_settings from authenticated;
revoke insert, update, delete on public.system_settings from authenticated;
revoke insert, update, delete on public.system_information from authenticated;

revoke all on table public.public_homepage_settings from public;
revoke all on table public.public_community_profile from public;
revoke all on table public.public_system_settings from public;
grant select on table public.public_homepage_settings to anon, authenticated;
grant select on table public.public_community_profile to anon, authenticated;
grant select on table public.public_system_settings to anon, authenticated;

commit;
