begin;

-- These modules are capabilities of the Superadmin role, not permissions that
-- can be delegated to another role.
create or replace function public.has_permission(permission_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  -- Keep session revocation and forced-password-change checks in the common
  -- account guard; checking profiles.is_active alone would bypass them.
  select public.is_active_account()
    and (
      public.is_superadmin()
      or (
        permission_key not in (
          'users.manage', 'roles.manage', 'audit.view', 'trash.manage',
          'homepage.manage', 'settings.manage', 'system_info.manage'
        )
        and exists (
          select 1
          from public.profiles p
          join public.user_roles ur on ur.user_id = p.id
          join public.role_permissions rp on rp.role_id = ur.role_id
          join public.permissions perm on perm.id = rp.permission_id
          where p.id = auth.uid()
            and p.is_active
            and perm.key = permission_key
        )
      )
    );
$$;

delete from public.role_permissions role_permission
using public.permissions permission
where permission.id = role_permission.permission_id
  and permission.key in (
    'users.manage', 'roles.manage', 'audit.view', 'trash.manage',
    'homepage.manage', 'settings.manage', 'system_info.manage'
  );

create or replace function public.enforce_superadmin_only_role_permission()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  permission_key text;
  role_key text;
begin
  select permission.key into permission_key
  from public.permissions permission
  where permission.id = new.permission_id;

  if permission_key in (
    'users.manage', 'roles.manage', 'audit.view', 'trash.manage',
    'homepage.manage', 'settings.manage', 'system_info.manage'
  ) then
    select role.key into role_key
    from public.roles role
    where role.id = new.role_id;

    if role_key is distinct from 'superadmin' then
      raise exception 'Permission administrasi inti hanya tersedia untuk Superadmin.' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_superadmin_only_role_permission on public.role_permissions;
create trigger enforce_superadmin_only_role_permission
  before insert or update on public.role_permissions
  for each row execute function public.enforce_superadmin_only_role_permission();

revoke all on function public.enforce_superadmin_only_role_permission() from public;

create or replace function public.list_trash_items(
  p_module text default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns table (
  table_name text,
  module text,
  entity_id uuid,
  label text,
  deleted_at timestamptz,
  deleted_by uuid
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  safe_limit integer := greatest(1, least(coalesce(p_limit, 100), 500));
  safe_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if not public.is_superadmin() then
    raise exception 'Hak akses Trash hanya tersedia untuk Superadmin.' using errcode = '42501';
  end if;

  return query
  with items as (
    select 'media'::text as table_name, 'media'::text as module, id as entity_id,
      coalesce(caption, storage_path) as label, media.deleted_at, media.deleted_by
    from public.media where media.deleted_at is not null
    union all select 'houses', 'residents', id, house_number, houses.deleted_at, houses.deleted_by from public.houses where houses.deleted_at is not null
    union all select 'resident_households', 'residents', id, head_name, resident_households.deleted_at, resident_households.deleted_by from public.resident_households where resident_households.deleted_at is not null
    union all select 'dues_categories', 'dues', id, name, dues_categories.deleted_at, dues_categories.deleted_by from public.dues_categories where dues_categories.deleted_at is not null
    union all select 'dues_period_rates', 'dues', id, period::text, dues_period_rates.deleted_at, dues_period_rates.deleted_by from public.dues_period_rates where dues_period_rates.deleted_at is not null
    union all select 'dues_payments', 'dues', id, period::text, dues_payments.deleted_at, dues_payments.deleted_by from public.dues_payments where dues_payments.deleted_at is not null
    union all select 'fund_activities', 'funds', id, title, fund_activities.deleted_at, fund_activities.deleted_by from public.fund_activities where fund_activities.deleted_at is not null
    union all select 'fund_transactions', 'funds', id, description, fund_transactions.deleted_at, fund_transactions.deleted_by from public.fund_transactions where fund_transactions.deleted_at is not null
    union all select 'agendas', 'agenda', id, title, agendas.deleted_at, agendas.deleted_by from public.agendas where agendas.deleted_at is not null
    union all select 'agenda_minutes', 'minutes', id, agenda_id::text, agenda_minutes.deleted_at, agenda_minutes.deleted_by from public.agenda_minutes where agenda_minutes.deleted_at is not null
    union all select 'attendance_records', 'attendance', id, house_id::text, attendance_records.deleted_at, attendance_records.deleted_by from public.attendance_records where attendance_records.deleted_at is not null
    union all select 'aspirations', 'aspirations', id, left(content, 100), aspirations.deleted_at, aspirations.deleted_by from public.aspirations where aspirations.deleted_at is not null
    union all select 'announcements', 'announcements', id, title, announcements.deleted_at, announcements.deleted_by from public.announcements where announcements.deleted_at is not null
    union all select 'gallery_albums', 'gallery', id, title, gallery_albums.deleted_at, gallery_albums.deleted_by from public.gallery_albums where gallery_albums.deleted_at is not null
    union all select 'gallery_album_items', 'gallery', id, coalesce(caption, media_id::text), gallery_album_items.deleted_at, gallery_album_items.deleted_by from public.gallery_album_items where gallery_album_items.deleted_at is not null
    union all select 'history_timeline', 'history', id, title, history_timeline.deleted_at, history_timeline.deleted_by from public.history_timeline where history_timeline.deleted_at is not null
  )
  select items.table_name, items.module, items.entity_id, items.label, items.deleted_at, items.deleted_by
  from items
  where p_module is null or items.module = p_module
  order by items.deleted_at desc, items.table_name, items.entity_id
  limit safe_limit
  offset safe_offset;
end;
$$;

create or replace function public.restore_trash_item(
  p_table_name text,
  p_entity_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  allowed_tables constant text[] := array[
    'media', 'houses', 'resident_households', 'dues_categories',
    'dues_period_rates', 'dues_payments', 'fund_activities',
    'fund_transactions', 'agendas', 'agenda_minutes', 'attendance_records',
    'aspirations', 'announcements', 'gallery_albums',
    'gallery_album_items', 'history_timeline'
  ];
  restored_row jsonb;
begin
  if not public.is_superadmin() then
    raise exception 'Hak akses restore Trash hanya tersedia untuk Superadmin.' using errcode = '42501';
  end if;

  if p_table_name is null or not (p_table_name = any(allowed_tables)) then
    raise exception 'Jenis data Trash tidak didukung.' using errcode = '22023';
  end if;

  if p_table_name = 'houses' then
    update public.houses as target
      set deleted_at = null
      where target.id = p_entity_id
        and target.deleted_at is not null
      returning to_jsonb(target) into restored_row;

    if restored_row is null then
      raise exception 'Data Trash tidak ditemukan.' using errcode = 'P0002';
    end if;

    update public.resident_households
      set deleted_at = null
      where house_id = p_entity_id
        and deleted_at is not null;
  else
    execute format(
      'update public.%I as target set deleted_at = null where target.id = $1 and target.deleted_at is not null returning to_jsonb(target)',
      p_table_name
    ) into restored_row using p_entity_id;

    if restored_row is null then
      raise exception 'Data Trash tidak ditemukan.' using errcode = 'P0002';
    end if;
  end if;

  return restored_row;
end;
$$;

revoke all on function public.list_trash_items(text, integer, integer) from public;
revoke all on function public.restore_trash_item(text, uuid) from public;
grant execute on function public.list_trash_items(text, integer, integer) to authenticated;
grant execute on function public.restore_trash_item(text, uuid) to authenticated;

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
  where (p_module is null or p_module = '' or log.module = p_module)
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

create or replace function public.list_trash_items_admin(
  p_module text default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns table (
  table_name text,
  module text,
  entity_id uuid,
  label text,
  deleted_at timestamptz,
  deleted_by uuid,
  deleted_by_name text,
  deleted_by_email text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_superadmin() then
    raise exception 'Hak akses Trash hanya tersedia untuk Superadmin.' using errcode = '42501';
  end if;

  return query
  select
    item.table_name,
    item.module,
    item.entity_id,
    item.label,
    item.deleted_at,
    item.deleted_by,
    profile.display_name,
    profile.email
  from public.list_trash_items(p_module, p_limit, p_offset) item
  left join public.profiles profile on profile.id = item.deleted_by
  order by item.deleted_at desc, item.table_name, item.entity_id;
end;
$$;

revoke all on function public.list_audit_logs_admin(text, text, text, integer, integer) from public;
revoke all on function public.list_trash_items_admin(text, integer, integer) from public;
grant execute on function public.list_audit_logs_admin(text, text, text, integer, integer) to authenticated;
grant execute on function public.list_trash_items_admin(text, integer, integer) to authenticated;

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

  -- Updating only the category default leaves the effective period on an old
  -- rate. Upsert this month while preserving every historical period.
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
      where payment.deleted_at is null
        and payment.period = date_trunc('month', now() at time zone 'Asia/Jakarta')::date
    ));
  end if;

  if public.has_permission('funds.view') then
    result := result || jsonb_build_object('funds', (
      select jsonb_build_object(
        'active_activities', count(*),
        'balance', coalesce(sum(activity_balance.balance), 0)
      )
      from (
        select activity.id,
          coalesce(sum(case when transaction.direction = 'income' then transaction.amount else -transaction.amount end), 0) as balance
        from public.fund_activities activity
        left join public.fund_transactions transaction
          on transaction.fund_activity_id = activity.id and transaction.deleted_at is null
        where activity.deleted_at is null
        group by activity.id
      ) activity_balance
    ));
  end if;

  if public.has_permission('agenda.view') then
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
      when 'attendance' then public.has_permission('attendance.manage')
      when 'minutes' then public.has_permission('minutes.view') or public.has_permission('minutes.manage')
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

create or replace function public.public_homepage_statistics()
returns table (
  total_houses bigint,
  occupied_houses bigint,
  agendas_this_year bigint,
  completed_activities bigint,
  completed_aspirations bigint
)
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select
    (
      select count(*)
      from public.houses house
      where house.deleted_at is null
        and house.status <> 'inactive'
    ) as total_houses,
    (
      select count(*)
      from public.houses house
      where house.deleted_at is null
        and house.status in ('occupied', 'rented')
    ) as occupied_houses,
    (
      select count(*)
      from public.agendas agenda
      where agenda.deleted_at is null
        and agenda.is_public
        and extract(year from agenda.start_at at time zone 'Asia/Jakarta')
          = extract(year from now() at time zone 'Asia/Jakarta')
    ) as agendas_this_year,
    (
      select count(*)
      from public.agendas agenda
      where agenda.deleted_at is null
        and agenda.is_public
        and agenda.end_at < now()
        and extract(year from agenda.end_at at time zone 'Asia/Jakarta')
          = extract(year from now() at time zone 'Asia/Jakarta')
    ) as completed_activities,
    (
      select count(*)
      from public.aspirations aspiration
      where aspiration.deleted_at is null
        and aspiration.is_public
        and aspiration.status = 'completed'
    ) as completed_aspirations;
$$;

revoke all on function public.dashboard_overview() from public;
grant execute on function public.dashboard_overview() to authenticated;
revoke all on function public.public_homepage_statistics() from public;
grant execute on function public.public_homepage_statistics() to anon, authenticated;

commit;
