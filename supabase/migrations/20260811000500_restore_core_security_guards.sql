begin;

-- Restore security guards from the hardening migration without replacing the
-- newer access-admin RPC contracts that were added afterwards.
create or replace function public.is_dashboard_session_current()
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  session_claim text := auth.jwt() ->> 'session_id';
  session_uuid uuid;
begin
  if auth.uid() is null or session_claim is null then
    return false;
  end if;

  begin
    session_uuid := session_claim::uuid;
  exception when invalid_text_representation then
    return false;
  end;

  return exists (
    select 1
    from auth.sessions sessions
    where sessions.id = session_uuid
      and sessions.user_id = auth.uid()
      and sessions.created_at > now() - interval '8 hours'
  );
end;
$$;

revoke all on function public.is_dashboard_session_current() from public;
grant execute on function public.is_dashboard_session_current() to authenticated;

create or replace function public.is_active_account()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select public.is_dashboard_session_current()
    and exists (
      select 1
      from public.profiles profiles
      where profiles.id = auth.uid()
        and profiles.is_active
    );
$$;

revoke all on function public.is_active_account() from public;
grant execute on function public.is_active_account() to authenticated;

create or replace function public.protect_last_active_superadmin()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  superadmin_role_id uuid;
  target_user_id uuid;
  removes_active_superadmin boolean := false;
  remaining_active_superadmins integer;
begin
  select roles.id
    into superadmin_role_id
  from public.roles roles
  where roles.key = 'superadmin'
  for update;

  if superadmin_role_id is null then
    raise exception 'Role Superadmin tidak ditemukan.' using errcode = 'P0002';
  end if;

  if tg_table_name = 'profiles' then
    target_user_id := old.id;
    if tg_op = 'DELETE' then
      removes_active_superadmin := old.is_active;
    else
      removes_active_superadmin := old.is_active and not new.is_active;
    end if;

    removes_active_superadmin := removes_active_superadmin
      and exists (
        select 1
        from public.user_roles user_roles
        where user_roles.user_id = old.id
          and user_roles.role_id = superadmin_role_id
      );
  elsif tg_table_name = 'user_roles' then
    target_user_id := old.user_id;
    removes_active_superadmin := old.role_id = superadmin_role_id
      and exists (
        select 1
        from public.profiles profiles
        where profiles.id = old.user_id
          and profiles.is_active
      );
  end if;

  if removes_active_superadmin then
    select count(distinct profiles.id)::integer
      into remaining_active_superadmins
    from public.profiles profiles
    join public.user_roles user_roles on user_roles.user_id = profiles.id
    where profiles.is_active
      and user_roles.role_id = superadmin_role_id
      and profiles.id <> target_user_id;

    if remaining_active_superadmins = 0 then
      raise exception 'Minimal satu Superadmin aktif harus tetap tersedia.'
        using errcode = '23514';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_last_active_superadmin() from public;

drop trigger if exists protect_last_superadmin_profile_update on public.profiles;
create trigger protect_last_superadmin_profile_update
  before update of is_active on public.profiles
  for each row execute function public.protect_last_active_superadmin();

drop trigger if exists protect_last_superadmin_profile_delete on public.profiles;
create trigger protect_last_superadmin_profile_delete
  before delete on public.profiles
  for each row execute function public.protect_last_active_superadmin();

drop trigger if exists protect_last_superadmin_role_delete on public.user_roles;
create trigger protect_last_superadmin_role_delete
  before delete on public.user_roles
  for each row execute function public.protect_last_active_superadmin();

create or replace function public.protect_system_role_identity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.is_system
     and (new.key is distinct from old.key or not new.is_system) then
    raise exception 'Key dan status role sistem tidak dapat diubah.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.protect_system_role_identity() from public;

drop trigger if exists protect_system_role_identity on public.roles;
create trigger protect_system_role_identity
  before update on public.roles
  for each row execute function public.protect_system_role_identity();

create or replace function public.assign_staff_role(
  p_user_id uuid,
  p_role_id uuid
)
returns public.user_roles
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  assignment public.user_roles%rowtype;
begin
  if not public.is_superadmin() then
    raise exception 'Hanya Superadmin yang dapat menetapkan role.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Akun pengurus tidak ditemukan.' using errcode = 'P0002';
  end if;

  if not exists (select 1 from public.roles where id = p_role_id) then
    raise exception 'Role tidak ditemukan.' using errcode = 'P0002';
  end if;

  insert into public.user_roles (user_id, role_id, assigned_by)
  values (p_user_id, p_role_id, auth.uid())
  on conflict (user_id, role_id) do nothing
  returning * into assignment;

  if assignment.user_id is null then
    select user_roles.*
      into assignment
    from public.user_roles user_roles
    where user_roles.user_id = p_user_id
      and user_roles.role_id = p_role_id;
  end if;

  return assignment;
end;
$$;

create or replace function public.revoke_staff_role(
  p_user_id uuid,
  p_role_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_superadmin() then
    raise exception 'Hanya Superadmin yang dapat mencabut role.' using errcode = '42501';
  end if;

  delete from public.user_roles
  where user_id = p_user_id
    and role_id = p_role_id;

  if not found then
    raise exception 'Assignment role tidak ditemukan.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.assign_staff_role(uuid, uuid) from public;
revoke all on function public.revoke_staff_role(uuid, uuid) from public;
grant execute on function public.assign_staff_role(uuid, uuid) to authenticated;
grant execute on function public.revoke_staff_role(uuid, uuid) to authenticated;

create or replace function public.cleanup_public_change_events(
  p_retain interval default interval '30 days',
  p_batch_limit integer default 10000
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  removed_count integer;
  safe_batch_limit integer := greatest(1, least(coalesce(p_batch_limit, 10000), 100000));
begin
  if p_retain is null or p_retain < interval '1 day' then
    raise exception 'Retensi realtime minimal satu hari.' using errcode = '22023';
  end if;

  if coalesce(auth.role(), '') <> 'service_role'
     and session_user not in ('postgres', 'supabase_admin')
     and not public.is_superadmin() then
    raise exception 'Hak akses maintenance realtime tidak tersedia.' using errcode = '42501';
  end if;

  delete from public.public_change_events events
  where events.id in (
    select candidates.id
    from public.public_change_events candidates
    where candidates.occurred_at < now() - p_retain
    order by candidates.occurred_at
    limit safe_batch_limit
  );

  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.cleanup_public_change_events(interval, integer) from public;
grant execute on function public.cleanup_public_change_events(interval, integer) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
