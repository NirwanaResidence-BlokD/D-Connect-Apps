begin;

-- Action permissions are only meaningful when the role can also read the
-- module. Explicit dependencies cover actions that need an additional base
-- capability beyond the module's view permission.
create or replace function public.required_role_permission_keys(p_permission_key text)
returns table (required_key text)
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  with candidates(required_key) as (
    select split_part(p_permission_key, '.', 1) || '.view'
    where split_part(p_permission_key, '.', 2) <> 'view'
    union all
    select 'residents.create'
    where p_permission_key = 'residents.import'
  )
  select distinct candidate.required_key
  from candidates candidate
  join public.permissions permission on permission.key = candidate.required_key
  order by candidate.required_key;
$$;

create or replace function public.assert_role_permission_selection(p_permission_ids uuid[])
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  normalized_permissions uuid[] := coalesce(p_permission_ids, array[]::uuid[]);
  action_key text;
  missing_required_key text;
begin
  select action_permission.key, dependency.required_key
    into action_key, missing_required_key
  from public.permissions action_permission
  cross join lateral public.required_role_permission_keys(action_permission.key) dependency
  where action_permission.id = any(normalized_permissions)
    and not exists (
      select 1
      from public.permissions required_permission
      where required_permission.key = dependency.required_key
        and required_permission.id = any(normalized_permissions)
    )
  order by action_permission.key, dependency.required_key
  limit 1;

  if missing_required_key is not null then
    raise exception 'Permission % memerlukan permission %.', action_key, missing_required_key
      using errcode = '23514';
  end if;
end;
$$;

create or replace function public.assert_role_permission_dependencies(p_role_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  assigned_permissions uuid[];
begin
  if not exists (
    select 1
    from public.roles role
    where role.id = p_role_id
      and role.key <> 'superadmin'
  ) then
    return;
  end if;

  select coalesce(array_agg(role_permission.permission_id), array[]::uuid[])
    into assigned_permissions
  from public.role_permissions role_permission
  where role_permission.role_id = p_role_id;

  perform public.assert_role_permission_selection(assigned_permissions);
end;
$$;

-- Repair any custom/system template role created before this invariant.
insert into public.role_permissions (role_id, permission_id)
select distinct role_permission.role_id, required_permission.id
from public.role_permissions role_permission
join public.roles role
  on role.id = role_permission.role_id
 and role.key <> 'superadmin'
join public.permissions action_permission
  on action_permission.id = role_permission.permission_id
cross join lateral public.required_role_permission_keys(action_permission.key) dependency
join public.permissions required_permission
  on required_permission.key = dependency.required_key
on conflict (role_id, permission_id) do nothing;

create or replace function public.enforce_role_permission_dependencies()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if tg_op = 'DELETE' then
    perform public.assert_role_permission_dependencies(old.role_id);
    return old;
  elsif tg_op = 'INSERT' then
    perform public.assert_role_permission_dependencies(new.role_id);
    return new;
  end if;

  perform public.assert_role_permission_dependencies(old.role_id);
  if new.role_id is distinct from old.role_id then
    perform public.assert_role_permission_dependencies(new.role_id);
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_role_permission_dependencies on public.role_permissions;
create constraint trigger enforce_role_permission_dependencies
  after insert or update or delete on public.role_permissions
  deferrable initially deferred
  for each row execute function public.enforce_role_permission_dependencies();

create or replace function public.save_access_role(
  p_role_id uuid,
  p_key text,
  p_name text,
  p_description text,
  p_permission_ids uuid[] default array[]::uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  target_role public.roles%rowtype;
  normalized_key text := lower(btrim(coalesce(p_key, '')));
  normalized_name text := btrim(coalesce(p_name, ''));
  normalized_description text := btrim(coalesce(p_description, ''));
  normalized_permissions uuid[];
begin
  if not public.is_superadmin() then
    raise exception 'Hanya Superadmin yang dapat mengubah role dan permission.' using errcode = '42501';
  end if;

  if normalized_key !~ '^[a-z][a-z0-9_]*$' then
    raise exception 'Key role hanya boleh berisi huruf kecil, angka, dan underscore.' using errcode = '22023';
  end if;

  if char_length(normalized_name) < 2 or char_length(normalized_name) > 80 then
    raise exception 'Nama role harus terdiri dari 2 sampai 80 karakter.' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct permission_id order by permission_id), array[]::uuid[])
    into normalized_permissions
  from unnest(coalesce(p_permission_ids, array[]::uuid[])) as requested(permission_id);

  if exists (
    select 1
    from unnest(normalized_permissions) as requested(permission_id)
    left join public.permissions permissions on permissions.id = permission_id
    where permissions.id is null
  ) then
    raise exception 'Satu atau beberapa permission tidak ditemukan.' using errcode = 'P0002';
  end if;

  if p_role_id is null then
    insert into public.roles (key, name, description, is_system)
    values (normalized_key, normalized_name, normalized_description, false)
    returning * into target_role;
  else
    update public.roles
      set key = normalized_key,
          name = normalized_name,
          description = normalized_description
      where id = p_role_id
      returning * into target_role;

    if target_role.id is null then
      raise exception 'Role tidak ditemukan.' using errcode = 'P0002';
    end if;
  end if;

  if target_role.key <> 'superadmin' then
    perform public.assert_role_permission_selection(normalized_permissions);
  end if;

  delete from public.role_permissions
  where role_id = target_role.id
    and not (permission_id = any(normalized_permissions));

  insert into public.role_permissions (role_id, permission_id)
  select target_role.id, permission_id
  from unnest(normalized_permissions) as requested(permission_id)
  on conflict (role_id, permission_id) do nothing;

  return jsonb_build_object(
    'id', target_role.id,
    'key', target_role.key,
    'name', target_role.name,
    'description', target_role.description,
    'is_system', target_role.is_system,
    'permission_ids', to_jsonb(normalized_permissions)
  );
end;
$$;

revoke all on function public.required_role_permission_keys(text) from public;
revoke all on function public.assert_role_permission_selection(uuid[]) from public;
revoke all on function public.assert_role_permission_dependencies(uuid) from public;
revoke all on function public.enforce_role_permission_dependencies() from public;
revoke all on function public.save_access_role(uuid, text, text, text, uuid[]) from public;
grant execute on function public.save_access_role(uuid, text, text, text, uuid[]) to authenticated;

commit;
