begin;

-- A single read contract keeps the access editor consistent while role and
-- permission tables remain protected by RLS.
create or replace function public.access_admin_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  result jsonb;
begin
  if not public.is_superadmin() then
    raise exception 'Hanya Superadmin yang dapat mengelola akun dan hak akses.' using errcode = '42501';
  end if;

  with profile_rows as (
    select
      profiles.id,
      profiles.email,
      profiles.display_name,
      profiles.is_active,
      profiles.created_at,
      profiles.updated_at,
      coalesce((
        select jsonb_agg(user_roles.role_id order by roles.name)
        from public.user_roles user_roles
        join public.roles roles on roles.id = user_roles.role_id
        where user_roles.user_id = profiles.id
      ), '[]'::jsonb) as role_ids
    from public.profiles profiles
  ),
  role_rows as (
    select
      roles.id,
      roles.key,
      roles.name,
      roles.description,
      roles.is_system,
      roles.created_at,
      roles.updated_at,
      coalesce((
        select jsonb_agg(role_permissions.permission_id order by permissions.key)
        from public.role_permissions role_permissions
        join public.permissions permissions on permissions.id = role_permissions.permission_id
        where role_permissions.role_id = roles.id
      ), '[]'::jsonb) as permission_ids,
      (
        select count(*)::integer
        from public.user_roles user_roles
        where user_roles.role_id = roles.id
      ) as member_count
    from public.roles roles
  )
  select jsonb_build_object(
    'profiles', coalesce((
      select jsonb_agg(to_jsonb(profile_rows) order by profile_rows.display_name, profile_rows.email)
      from profile_rows
    ), '[]'::jsonb),
    'roles', coalesce((
      select jsonb_agg(to_jsonb(role_rows) order by role_rows.is_system desc, role_rows.name)
      from role_rows
    ), '[]'::jsonb),
    'permissions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', permissions.id,
          'key', permissions.key,
          'description', permissions.description
        ) order by permissions.key
      )
      from public.permissions permissions
    ), '[]'::jsonb),
    'active_superadmin_count', (
      select count(distinct profiles.id)::integer
      from public.profiles profiles
      join public.user_roles user_roles on user_roles.user_id = profiles.id
      join public.roles roles on roles.id = user_roles.role_id
      where profiles.is_active and roles.key = 'superadmin'
    )
  ) into result;

  return result;
end;
$$;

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

create or replace function public.delete_access_role(p_role_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  target_role public.roles%rowtype;
begin
  if not public.is_superadmin() then
    raise exception 'Hanya Superadmin yang dapat menghapus role.' using errcode = '42501';
  end if;

  select * into target_role
  from public.roles
  where id = p_role_id
  for update;

  if target_role.id is null then
    raise exception 'Role tidak ditemukan.' using errcode = 'P0002';
  end if;

  if target_role.is_system then
    raise exception 'Role sistem tidak dapat dihapus.' using errcode = '23514';
  end if;

  if exists (select 1 from public.user_roles where role_id = p_role_id) then
    raise exception 'Role masih digunakan oleh akun pengurus.' using errcode = '23514';
  end if;

  delete from public.roles where id = p_role_id;
end;
$$;

create or replace function public.set_staff_roles(
  p_user_id uuid,
  p_role_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  normalized_roles uuid[];
begin
  if not public.is_superadmin() then
    raise exception 'Hanya Superadmin yang dapat menetapkan role akun.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Akun pengurus tidak ditemukan.' using errcode = 'P0002';
  end if;

  select coalesce(array_agg(distinct role_id order by role_id), array[]::uuid[])
    into normalized_roles
  from unnest(coalesce(p_role_ids, array[]::uuid[])) as requested(role_id);

  if cardinality(normalized_roles) = 0 then
    raise exception 'Akun pengurus harus memiliki minimal satu role.' using errcode = '23514';
  end if;

  if exists (
    select 1
    from unnest(normalized_roles) as requested(role_id)
    left join public.roles roles on roles.id = role_id
    where roles.id is null
  ) then
    raise exception 'Satu atau beberapa role tidak ditemukan.' using errcode = 'P0002';
  end if;

  -- The trigger from security_hardening serializes and blocks removal of the
  -- final active Superadmin assignment.
  delete from public.user_roles
  where user_id = p_user_id
    and not (role_id = any(normalized_roles));

  insert into public.user_roles (user_id, role_id, assigned_by)
  select p_user_id, role_id, auth.uid()
  from unnest(normalized_roles) as requested(role_id)
  on conflict (user_id, role_id) do nothing;

  return jsonb_build_object(
    'user_id', p_user_id,
    'role_ids', to_jsonb(normalized_roles)
  );
end;
$$;

create or replace function public.set_staff_account_active(
  p_user_id uuid,
  p_is_active boolean
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  profile_row public.profiles%rowtype;
begin
  if not public.is_superadmin() then
    raise exception 'Hanya Superadmin yang dapat mengubah status akun.' using errcode = '42501';
  end if;

  if p_is_active is null then
    raise exception 'Status akun wajib dipilih.' using errcode = '22023';
  end if;

  update public.profiles
    set is_active = p_is_active
    where id = p_user_id
    returning * into profile_row;

  if profile_row.id is null then
    raise exception 'Akun pengurus tidak ditemukan.' using errcode = 'P0002';
  end if;

  return profile_row;
end;
$$;

revoke all on function public.access_admin_snapshot() from public;
revoke all on function public.save_access_role(uuid, text, text, text, uuid[]) from public;
revoke all on function public.delete_access_role(uuid) from public;
revoke all on function public.set_staff_roles(uuid, uuid[]) from public;
revoke all on function public.set_staff_account_active(uuid, boolean) from public;

grant execute on function public.access_admin_snapshot() to authenticated;
grant execute on function public.save_access_role(uuid, text, text, text, uuid[]) to authenticated;
grant execute on function public.delete_access_role(uuid) to authenticated;
grant execute on function public.set_staff_roles(uuid, uuid[]) to authenticated;
grant execute on function public.set_staff_account_active(uuid, boolean) to authenticated;

-- All access mutations must pass through the transactional contracts above.
revoke insert, update, delete on public.roles from authenticated;
revoke insert, update, delete on public.permissions from authenticated;
revoke insert, delete on public.role_permissions from authenticated;
revoke insert, delete on public.user_roles from authenticated;
revoke insert, update, delete on public.profiles from authenticated;

commit;
