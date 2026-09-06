begin;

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
  if not public.is_active_account() or not public.has_permission('audit.view') then
    raise exception 'Hak akses Audit Log tidak tersedia.' using errcode = '42501';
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
  if not public.is_active_account() or not public.has_permission('trash.manage') then
    raise exception 'Hak akses Trash tidak tersedia.' using errcode = '42501';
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

commit;
