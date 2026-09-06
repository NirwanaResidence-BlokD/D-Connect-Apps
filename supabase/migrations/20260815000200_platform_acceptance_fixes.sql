begin;

-- Each optimized object is capped at 10 MiB by Storage. The persisted metric
-- represents thumbnail + medium + large, so its aggregate bound is 30 MiB.
alter table public.media
  drop constraint if exists media_file_size_valid;
alter table public.media
  add constraint media_file_size_valid
  check (file_size > 0 and file_size <= 31457280);

-- Older clients stored only the large variant size. Recalculate the metric
-- from all three optimized Storage objects when their metadata is complete.
with optimized_variant_sizes as (
  select
    media.id,
    count(distinct variant.key) as resolved_variant_count,
    count(distinct variant.value) as resolved_object_count,
    sum(object_size.file_size) as total_file_size
  from public.media media
  cross join lateral jsonb_each_text(media.variant_paths) variant
  join storage.objects object
    on object.bucket_id = media.storage_bucket
   and object.name = variant.value
  cross join lateral (
    select case
      when object.metadata ->> 'size' ~ '^[0-9]{1,8}$'
        then (object.metadata ->> 'size')::bigint
      else null
    end as file_size
  ) object_size
  where variant.key in ('thumbnail', 'medium', 'large')
    and object_size.file_size between 1 and 10485760
  group by media.id
), complete_variant_sizes as (
  select id, total_file_size
  from optimized_variant_sizes
  where resolved_variant_count = 3
    and resolved_object_count = 3
    and total_file_size between 1 and 31457280
)
update public.media media
set file_size = measured.total_file_size
from complete_variant_sizes measured
where media.id = measured.id
  and media.file_size is distinct from measured.total_file_size;

create or replace function public.register_media_asset(
  p_storage_bucket text,
  p_variant_paths jsonb,
  p_width integer,
  p_height integer,
  p_file_size bigint,
  p_source_file_size bigint,
  p_original_filename text,
  p_caption text,
  p_alt_text text,
  p_source_module text,
  p_is_public boolean default false
)
returns public.media
language plpgsql
security definer
set search_path = public, storage, pg_temp
set row_security = off
as $$
declare
  normalized_module text := lower(btrim(coalesce(p_source_module, '')));
  expected_prefix text;
  variant record;
  saved_media public.media%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;
  if not public.media_source_permission(normalized_module, 'manage') then
    raise exception 'Hak akses unggah media untuk modul ini tidak tersedia.' using errcode = '42501';
  end if;
  if p_storage_bucket not in ('dconnect-public', 'dconnect-private', 'dconnect-system') then
    raise exception 'Bucket media tidak didukung.' using errcode = '22023';
  end if;
  if p_storage_bucket = 'dconnect-system'
     and normalized_module not in ('settings', 'system', 'system_assets', 'homepage') then
    raise exception 'Bucket system hanya untuk aset sistem.' using errcode = '22023';
  end if;
  if p_storage_bucket <> 'dconnect-system'
     and normalized_module in ('settings', 'system', 'system_assets') then
    raise exception 'Aset sistem wajib disimpan pada bucket system.' using errcode = '22023';
  end if;
  if p_is_public and p_storage_bucket = 'dconnect-private' then
    raise exception 'Media private tidak dapat ditandai publik.' using errcode = '22023';
  end if;
  if p_is_public and not public.has_permission('media.manage') then
    raise exception 'Publikasi langsung media memerlukan permission Media Library.' using errcode = '42501';
  end if;
  if p_source_file_size is null or p_source_file_size <= 0 or p_source_file_size > 10485760 then
    raise exception 'File sumber maksimal 10 MB.' using errcode = '22023';
  end if;
  if p_file_size is null or p_file_size <= 0 or p_file_size > 31457280 then
    raise exception 'Total ukuran tiga variant optimized tidak valid.' using errcode = '22023';
  end if;
  if p_width is null or p_height is null or p_width <= 0 or p_height <= 0
     or greatest(p_width, p_height) > 1920 then
    raise exception 'Dimensi full optimized maksimal 1920px pada sisi terpanjang.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_variant_paths) <> 'object'
     or not (p_variant_paths ?& array['thumbnail', 'medium', 'large'])
     or (select count(*) from jsonb_object_keys(p_variant_paths)) <> 3 then
    raise exception 'Variant thumbnail, medium, dan large wajib lengkap.' using errcode = '22023';
  end if;

  expected_prefix := auth.uid()::text || '/' || normalized_module || '/';
  for variant in select key, value from jsonb_each_text(p_variant_paths)
  loop
    if variant.value !~ (
      '^' || replace(expected_prefix, '-', '\-')
      || '[0-9a-f-]{36}/' || variant.key || '\.webp$'
    ) then
      raise exception 'Path variant media tidak valid.' using errcode = '22023';
    end if;
    if not exists (
      select 1
      from storage.objects object
      where object.bucket_id = p_storage_bucket
        and object.name = variant.value
        and object.owner_id = auth.uid()::text
    ) then
      raise exception 'Object variant % belum selesai diunggah.', variant.key using errcode = 'P0002';
    end if;
  end loop;
  if split_part(p_variant_paths ->> 'thumbnail', '/', 3) <> split_part(p_variant_paths ->> 'medium', '/', 3)
     or split_part(p_variant_paths ->> 'medium', '/', 3) <> split_part(p_variant_paths ->> 'large', '/', 3) then
    raise exception 'Seluruh variant harus berasal dari satu aset.' using errcode = '22023';
  end if;

  insert into public.media (
    storage_bucket,
    storage_path,
    variant_paths,
    mime_type,
    width,
    height,
    file_size,
    source_file_size,
    original_filename,
    caption,
    alt_text,
    source_module,
    is_public
  ) values (
    p_storage_bucket,
    p_variant_paths ->> 'large',
    p_variant_paths,
    'image/webp',
    p_width,
    p_height,
    p_file_size,
    p_source_file_size,
    left(btrim(p_original_filename), 255),
    nullif(btrim(coalesce(p_caption, '')), ''),
    nullif(btrim(coalesce(p_alt_text, '')), ''),
    normalized_module,
    coalesce(p_is_public, false)
  ) returning * into saved_media;

  return saved_media;
end;
$$;

revoke all on function public.register_media_asset(text, jsonb, integer, integer, bigint, bigint, text, text, text, text, boolean) from public, anon;
grant execute on function public.register_media_asset(text, jsonb, integer, integer, bigint, bigint, text, text, text, text, boolean) to authenticated;

-- Module managers may discard only their own recent, unreferenced session
-- uploads. General Media Library deletion still requires media.manage.
create or replace function public.soft_delete_media_asset(p_media_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  selected_media public.media%rowtype;
  reference_count integer;
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;

  select * into selected_media
  from public.media
  where id = p_media_id and deleted_at is null
  for update;
  if not found then
    raise exception 'Media tidak ditemukan.' using errcode = 'P0002';
  end if;
  if not public.media_source_permission(selected_media.source_module, 'manage') then
    raise exception 'Hak akses menghapus media tidak tersedia.' using errcode = '42501';
  end if;

  reference_count := public.media_reference_count(p_media_id);
  if not public.has_permission('media.manage')
     and (
       selected_media.uploaded_by is distinct from auth.uid()
       or selected_media.uploaded_at < now() - interval '24 hours'
     ) then
    raise exception 'Upload sesi hanya dapat dibersihkan oleh pengunggah dalam 24 jam.' using errcode = '42501';
  end if;
  if reference_count > 0 then
    raise exception 'Media masih digunakan oleh % konten aktif. Lepaskan referensi terlebih dahulu.', reference_count using errcode = '23503';
  end if;

  update public.media
  set deleted_at = now(), deleted_by = auth.uid()
  where id = p_media_id;
end;
$$;

revoke all on function public.soft_delete_media_asset(uuid) from public, anon;
grant execute on function public.soft_delete_media_asset(uuid) to authenticated;

-- Keep the stored payload validator aligned with the browser URL boundary.
-- Protocol-relative URLs and backslash-normalized paths must never reach the
-- public hero link, even when the RPC is called outside the dashboard UI.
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
  cta_link text;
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

  cta_link := btrim(p_hero_content ->> 'cta_link');
  if char_length(cta_link) > 500
     or not (
       (
         left(cta_link, 1) = '/'
         and left(cta_link, 2) <> '//'
         and cta_link !~ E'[\\\\[:space:][:cntrl:]]'
       )
       or (
         left(cta_link, 1) = '#'
         and char_length(cta_link) > 1
         and strpos(substr(cta_link, 2), '#') = 0
         and cta_link !~ E'[\\\\[:space:][:cntrl:]]'
       )
       or (
         cta_link ~ E'^https://[A-Za-z0-9][^\\\\[:space:][:cntrl:]]*$'
         and cta_link !~ E'^https://[^/?#]*@'
       )
     ) then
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

-- The UI groups access administration under one filter while audit triggers
-- intentionally keep the concrete table/module names for forensic detail.
create or replace function public.list_audit_logs_admin(
  p_module text default null,
  p_action text default null,
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id bigint,
  actor_user_id uuid,
  actor_display_name text,
  actor_email text,
  action text,
  module text,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  safe_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  safe_offset integer := greatest(0, coalesce(p_offset, 0));
  normalized_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not public.is_superadmin() then
    raise exception 'Hak akses Audit Log hanya tersedia untuk Superadmin.' using errcode = '42501';
  end if;

  return query
  select
    log.id,
    log.actor_user_id,
    profile.display_name,
    profile.email,
    log.action,
    log.module,
    log.entity_id,
    log.before_data,
    log.after_data,
    log.created_at
  from public.audit_logs log
  left join public.profiles profile on profile.id = log.actor_user_id
  where (
      p_module is null
      or p_module = ''
      or log.module = p_module
      or (
        p_module = 'access'
        and log.module = any(array[
          'access', 'users', 'roles', 'permissions',
          'role_permissions', 'user_roles'
        ]::text[])
      )
      or (
        p_module = any(array['aspiration', 'aspirations']::text[])
        and log.module = any(array['aspiration', 'aspirations']::text[])
      )
    )
    and (p_action is null or p_action = '' or log.action = p_action)
    and (
      normalized_search is null
      or log.module ilike '%' || normalized_search || '%'
      or log.action ilike '%' || normalized_search || '%'
      or coalesce(profile.display_name, '') ilike '%' || normalized_search || '%'
      or coalesce(profile.email, '') ilike '%' || normalized_search || '%'
      or coalesce(log.entity_id::text, '') ilike '%' || normalized_search || '%'
    )
  order by log.created_at desc, log.id desc
  limit safe_limit
  offset safe_offset;
end;
$$;

revoke all on function public.list_audit_logs_admin(text, text, text, integer, integer) from public;
grant execute on function public.list_audit_logs_admin(text, text, text, integer, integer) to authenticated;

-- Keep the dashboard implementation self-contained so no obsolete helper RPC
-- remains exposed in the PostgREST schema.
create or replace function public.dashboard_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  result jsonb := '{}'::jsonb;
  recent_activity jsonb := '[]'::jsonb;
begin
  if not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;

  if public.has_permission('residents.view') then
    result := result || jsonb_build_object('residents', (
      select jsonb_build_object(
        'total_houses', count(*),
        'occupied_houses', count(*) filter (where status in ('occupied', 'rented'))
      )
      from public.houses
      where deleted_at is null and status <> 'inactive'
    ));
  end if;

  if public.has_permission('dues.view') then
    result := result || jsonb_build_object('dues', (
      select jsonb_build_object(
        'paid_houses', count(distinct payment.house_id),
        'total_amount', coalesce(sum(payment.amount), 0),
        'period', date_trunc('month', now() at time zone 'Asia/Jakarta')::date
      )
      from public.dues_payments payment
      join public.dues_categories category
        on category.id = payment.category_id
       and category.type = 'monthly_cash'
       and category.deleted_at is null
      where payment.deleted_at is null
        and payment.period = date_trunc('month', now() at time zone 'Asia/Jakarta')::date
    ));
  end if;

  if public.has_permission('funds.view') then
    result := result || jsonb_build_object('funds', (
      select jsonb_build_object(
        'active_activities', count(*) filter (where activity_balance.fund_kind = 'activity'),
        'balance', coalesce(sum(activity_balance.balance), 0)
      )
      from (
        select
          activity.id,
          activity.fund_kind,
          coalesce(sum(case when transaction.direction = 'income' then transaction.amount else -transaction.amount end), 0) as balance
        from public.fund_activities activity
        left join public.fund_transactions transaction
          on transaction.fund_activity_id = activity.id and transaction.deleted_at is null
        where activity.deleted_at is null
        group by activity.id
      ) activity_balance
    ));
  end if;

  if public.has_permission('agenda.view')
     or public.has_permission('minutes.view')
     or public.has_permission('minutes.manage') then
    result := result || jsonb_build_object('next_agenda', (
      select to_jsonb(next_agenda)
      from (
        select id, reference_code, title, slug, location, start_at, end_at
        from public.agendas
        where deleted_at is null and end_at >= now()
        order by start_at
        limit 1
      ) next_agenda
    ));
  end if;

  if public.has_permission('aspiration.view') then
    result := result || jsonb_build_object('new_aspirations', (
      select count(*) from public.aspirations
      where status = 'new' and deleted_at is null
    ));
  end if;

  if public.has_permission('announcements.view') then
    result := result || jsonb_build_object('active_announcements', (
      select count(*) from public.announcements
      where is_published and deleted_at is null
        and coalesce(publish_from, published_at) <= now()
        and (publish_until is null or publish_until >= now())
    ));
  end if;

  select coalesce(jsonb_agg(to_jsonb(activity_row) order by activity_row.created_at desc), '[]'::jsonb)
  into recent_activity
  from (
    select
      audit.id,
      audit.action,
      audit.module,
      audit.entity_id,
      audit.created_at,
      profile.display_name as actor_display_name,
      profile.email as actor_email
    from public.audit_logs audit
    left join public.profiles profile on profile.id = audit.actor_user_id
    where case audit.module
      when 'residents' then public.has_permission('residents.view')
      when 'dues' then public.has_permission('dues.view')
      when 'funds' then public.has_permission('funds.view')
      when 'agenda' then public.has_permission('agenda.view')
        or public.has_permission('minutes.view')
        or public.has_permission('minutes.manage')
      when 'attendance' then public.has_permission('attendance.manage')
      when 'minutes' then public.has_permission('minutes.view') or public.has_permission('minutes.manage')
      when 'aspiration' then public.has_permission('aspiration.view')
      when 'aspirations' then public.has_permission('aspiration.view')
      when 'announcements' then public.has_permission('announcements.view')
      when 'gallery' then public.has_permission('gallery.view')
      when 'media' then public.has_permission('media.view')
      when 'history' then public.has_permission('history.manage')
      when 'access' then public.has_permission('users.manage') or public.has_permission('roles.manage')
      else public.has_permission('audit.view')
    end
    order by audit.created_at desc
    limit 8
  ) activity_row;

  return result || jsonb_build_object('recent_activity', recent_activity);
end;
$$;

revoke all on function public.dashboard_overview() from public;
grant execute on function public.dashboard_overview() to authenticated;

-- Keep the public PostgREST names stable while moving the intentional definer
-- boundary into a non-exposed schema. Anonymous users can only resolve the
-- invoker wrappers, not address the internal projections directly.
create schema if not exists dconnect_public_projection;
comment on schema dconnect_public_projection is
  'Internal definer projections used by security-invoker public API views.';
revoke all on schema dconnect_public_projection from public, anon, authenticated;

-- PostgreSQL checks EXECUTE on functions referenced by a view against the
-- caller. Keep those calls behind non-exposed definer wrappers so the public
-- views remain readable without publishing helper RPCs from schema public.
create or replace function dconnect_public_projection.is_media_publicly_referenced(
  p_media_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select public.is_media_publicly_referenced(p_media_id);
$$;

create or replace function dconnect_public_projection.safe_public_media_id(
  p_candidate text,
  p_fallback uuid
)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select public.safe_public_media_id(p_candidate, p_fallback);
$$;

create or replace function dconnect_public_projection.safe_public_dana(
  p_config jsonb
)
returns jsonb
language sql
immutable
security definer
set search_path = public, pg_temp
as $$
  select public.safe_public_dana(p_config);
$$;

create or replace function dconnect_public_projection.safe_public_bank(
  p_config jsonb
)
returns jsonb
language sql
immutable
security definer
set search_path = public, pg_temp
as $$
  select public.safe_public_bank(p_config);
$$;

revoke all on function dconnect_public_projection.is_media_publicly_referenced(uuid) from public;
revoke all on function dconnect_public_projection.safe_public_media_id(text, uuid) from public;
revoke all on function dconnect_public_projection.safe_public_dana(jsonb) from public;
revoke all on function dconnect_public_projection.safe_public_bank(jsonb) from public;
grant execute on function dconnect_public_projection.is_media_publicly_referenced(uuid) to anon, authenticated, service_role;
grant execute on function dconnect_public_projection.safe_public_media_id(text, uuid) to anon, authenticated, service_role;
grant execute on function dconnect_public_projection.safe_public_dana(jsonb) to anon, authenticated, service_role;
grant execute on function dconnect_public_projection.safe_public_bank(jsonb) to anon, authenticated, service_role;

do $view_hardening$
declare
  view_names constant text[] := array[
    'public_agenda_minutes', 'public_agendas', 'public_announcements',
    'public_aspirations', 'public_attendance_summary',
    'public_community_profile', 'public_fund_activities',
    'public_fund_transactions', 'public_gallery_album_items',
    'public_gallery_albums', 'public_history_timeline',
    'public_homepage_settings', 'public_legal_documents', 'public_media',
    'public_statistics', 'public_system_information', 'public_system_settings'
  ];
  view_name text;
  public_view_oid regclass;
  internal_view_oid regclass;
  view_definition text;
  public_signature jsonb;
  internal_signature jsonb;
  public_is_invoker boolean;
  public_wraps_internal boolean;
begin
  foreach view_name in array view_names loop
    public_view_oid := to_regclass(format('%I.%I', 'public', view_name));
    if public_view_oid is null then
      raise exception 'View publik % tidak ditemukan.', view_name using errcode = 'P0002';
    end if;

    select coalesce((
      select option_value::boolean
      from pg_options_to_table(view_class.reloptions)
      where option_name = 'security_invoker'
    ), false)
      into public_is_invoker
    from pg_class view_class
    where view_class.oid = public_view_oid;

    internal_view_oid := to_regclass(format('%I.%I', 'dconnect_public_projection', view_name));
    public_wraps_internal := false;
    if internal_view_oid is not null then
      select exists (
        select 1
        from pg_rewrite rewrite_rule
        join pg_depend dependency
          on dependency.classid = 'pg_rewrite'::regclass
         and dependency.objid = rewrite_rule.oid
         and dependency.refclassid = 'pg_class'::regclass
         and dependency.deptype = 'n'
        where rewrite_rule.ev_class = public_view_oid
          and dependency.refobjid = internal_view_oid
      ) into public_wraps_internal;
    end if;

    if public_wraps_internal then
      null;
    elsif public_is_invoker then
      if internal_view_oid is null then
        raise exception 'Projection internal untuk view % tidak ditemukan.', view_name using errcode = 'P0002';
      end if;
      raise exception 'View publik % tidak lagi membungkus projection internal.', view_name using errcode = '55000';
    else
      select pg_get_viewdef(public_view_oid, true) into view_definition;
      view_definition := regexp_replace(
        view_definition,
        '(^|[^[:alnum:]_.])((public|"public")\.)?is_media_publicly_referenced[[:space:]]*\(',
        '\1dconnect_public_projection.is_media_publicly_referenced(',
        'g'
      );
      view_definition := regexp_replace(
        view_definition,
        '(^|[^[:alnum:]_.])((public|"public")\.)?safe_public_media_id[[:space:]]*\(',
        '\1dconnect_public_projection.safe_public_media_id(',
        'g'
      );
      view_definition := regexp_replace(
        view_definition,
        '(^|[^[:alnum:]_.])((public|"public")\.)?safe_public_dana[[:space:]]*\(',
        '\1dconnect_public_projection.safe_public_dana(',
        'g'
      );
      view_definition := regexp_replace(
        view_definition,
        '(^|[^[:alnum:]_.])((public|"public")\.)?safe_public_bank[[:space:]]*\(',
        '\1dconnect_public_projection.safe_public_bank(',
        'g'
      );
      execute format(
        'create or replace view dconnect_public_projection.%I with (security_barrier = true) as %s',
        view_name,
        view_definition
      );
      internal_view_oid := to_regclass(format('%I.%I', 'dconnect_public_projection', view_name));
    end if;

    if exists (
      select 1
      from pg_rewrite rewrite_rule
      join pg_depend dependency
        on dependency.classid = 'pg_rewrite'::regclass
       and dependency.objid = rewrite_rule.oid
       and dependency.refclassid = 'pg_class'::regclass
       and dependency.deptype = 'n'
      where rewrite_rule.ev_class = internal_view_oid
        and dependency.refobjid = internal_view_oid
    ) then
      raise exception 'Projection internal % mereferensikan dirinya sendiri.', view_name using errcode = '42P17';
    end if;

    execute format(
      'alter view dconnect_public_projection.%I reset (security_invoker)',
      view_name
    );
    execute format(
      'alter view dconnect_public_projection.%I set (security_barrier = true)',
      view_name
    );
    execute format(
      'revoke all on table dconnect_public_projection.%I from public, anon, authenticated',
      view_name
    );
    execute format(
      'grant select on table dconnect_public_projection.%I to anon, authenticated, service_role',
      view_name
    );

    select coalesce(jsonb_agg(
      jsonb_build_array(attribute.attname, attribute.atttypid::text, attribute.atttypmod)
      order by attribute.attnum
    ), '[]'::jsonb)
      into public_signature
    from pg_attribute attribute
    where attribute.attrelid = public_view_oid
      and attribute.attnum > 0
      and not attribute.attisdropped;

    select coalesce(jsonb_agg(
      jsonb_build_array(attribute.attname, attribute.atttypid::text, attribute.atttypmod)
      order by attribute.attnum
    ), '[]'::jsonb)
      into internal_signature
    from pg_attribute attribute
    where attribute.attrelid = internal_view_oid
      and attribute.attnum > 0
      and not attribute.attisdropped;

    if public_signature is distinct from internal_signature then
      raise exception 'Signature projection % tidak cocok dengan view publik.', view_name using errcode = '42804';
    end if;

    execute format(
      'create or replace view public.%I with (security_barrier = true, security_invoker = true) as select projection.* from dconnect_public_projection.%I projection',
      view_name,
      view_name
    );
    execute format('grant select on table public.%I to anon, authenticated, service_role', view_name);
  end loop;
end;
$view_hardening$;

-- PostgreSQL otherwise grants EXECUTE on every new function. Existing
-- authenticated grants are retained, while anonymous RPC access is reduced to
-- the four public operations used by the application.
revoke execute on all functions in schema public from public, anon;
alter default privileges for role postgres
  revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

grant execute on function public.can_read_media_object(text, text) to anon, authenticated;
grant execute on function public.cast_aspiration_vote(uuid, text, smallint) to anon, authenticated;
grant execute on function public.public_homepage_statistics() to anon, authenticated;
grant execute on function public.submit_agenda_checkin_request(text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

commit;
