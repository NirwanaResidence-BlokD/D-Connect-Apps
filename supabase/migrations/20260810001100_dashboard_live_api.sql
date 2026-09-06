begin;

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
        'occupied_houses', count(*) filter (where status = 'occupied')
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

create or replace function public.dashboard_global_search(
  p_query text,
  p_limit integer default 20
)
returns table (
  module text,
  entity_id uuid,
  title text,
  subtitle text,
  path text,
  occurred_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  normalized_query text := btrim(coalesce(p_query, ''));
  safe_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  if not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;
  if char_length(normalized_query) < 2 then
    return;
  end if;

  return query
  with results(module, entity_id, title, subtitle, path, occurred_at) as (
    select 'residents'::text, house.id, house.house_number,
      coalesce(household.head_name, 'Rumah tanpa penghuni aktif'), '/dashboard/warga'::text, house.updated_at
    from public.houses house
    left join lateral (
      select resident.head_name from public.resident_households resident
      where resident.house_id = house.id and resident.is_active and resident.deleted_at is null
      order by resident.active_from desc limit 1
    ) household on true
    where public.has_permission('residents.view') and house.deleted_at is null
      and (house.house_number ilike '%' || normalized_query || '%' or coalesce(household.head_name, '') ilike '%' || normalized_query || '%')
    union all
    select 'agenda', agenda.id, agenda.title, agenda.reference_code, '/dashboard/agenda', agenda.updated_at
    from public.agendas agenda
    where public.has_permission('agenda.view') and agenda.deleted_at is null
      and (agenda.title ilike '%' || normalized_query || '%' or agenda.reference_code ilike '%' || normalized_query || '%' or agenda.location ilike '%' || normalized_query || '%')
    union all
    select 'aspirations', aspiration.id, left(aspiration.content, 90), 'Status: ' || aspiration.status, '/dashboard/aspirasi', aspiration.updated_at
    from public.aspirations aspiration
    where public.has_permission('aspiration.view') and aspiration.deleted_at is null
      and aspiration.content ilike '%' || normalized_query || '%'
    union all
    select 'funds', transaction.id, transaction.description,
      activity.title || ' - Rp' || trim(to_char(transaction.amount, 'FM999G999G999G990')),
      '/dashboard/dana-kegiatan', transaction.updated_at
    from public.fund_transactions transaction
    join public.fund_activities activity on activity.id = transaction.fund_activity_id and activity.deleted_at is null
    where public.has_permission('funds.view') and transaction.deleted_at is null
      and (transaction.description ilike '%' || normalized_query || '%' or activity.title ilike '%' || normalized_query || '%')
    union all
    select 'announcements', announcement.id, announcement.title, left(announcement.content, 90), '/dashboard/pengumuman', announcement.updated_at
    from public.announcements announcement
    where public.has_permission('announcements.view') and announcement.deleted_at is null
      and (announcement.title ilike '%' || normalized_query || '%' or announcement.content ilike '%' || normalized_query || '%')
  )
  select results.* from results
  order by results.occurred_at desc
  limit safe_limit;
end;
$$;

create or replace function public.dashboard_notifications(p_limit integer default 20)
returns table (
  notification_id text,
  module text,
  title text,
  message text,
  path text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  safe_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  if not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;

  return query
  with notifications(notification_id, module, title, message, path, created_at) as (
    select 'aspiration:' || aspiration.id::text, 'aspirations'::text, 'Aspirasi baru'::text,
      left(aspiration.content, 120), '/dashboard/aspirasi'::text, aspiration.created_at
    from public.aspirations aspiration
    where public.has_permission('aspiration.view')
      and aspiration.status = 'new' and aspiration.deleted_at is null
      and aspiration.created_at >= now() - interval '7 days'
    union all
    select 'agenda:' || agenda.id::text, 'agenda', 'Agenda mendekat',
      agenda.title || ' dimulai ' || to_char(agenda.start_at at time zone 'Asia/Jakarta', 'DD Mon HH24:MI'),
      '/dashboard/agenda', agenda.start_at
    from public.agendas agenda
    where public.has_permission('agenda.view') and agenda.deleted_at is null
      and agenda.start_at between now() and now() + interval '72 hours'
    union all
    select 'announcement:' || announcement.id::text, 'announcements', 'Pengumuman aktif',
      announcement.title, '/dashboard/pengumuman', coalesce(announcement.published_at, announcement.created_at)
    from public.announcements announcement
    where public.has_permission('announcements.view') and announcement.is_published and announcement.deleted_at is null
      and coalesce(announcement.publish_from, announcement.published_at) <= now()
      and (announcement.publish_until is null or announcement.publish_until >= now())
      and coalesce(announcement.published_at, announcement.created_at) >= now() - interval '7 days'
  )
  select notifications.* from notifications
  order by notifications.created_at desc
  limit safe_limit;
end;
$$;

revoke all on function public.dashboard_overview() from public;
revoke all on function public.dashboard_global_search(text, integer) from public;
revoke all on function public.dashboard_notifications(integer) from public;
grant execute on function public.dashboard_overview() to authenticated;
grant execute on function public.dashboard_global_search(text, integer) to authenticated;
grant execute on function public.dashboard_notifications(integer) to authenticated;

commit;
