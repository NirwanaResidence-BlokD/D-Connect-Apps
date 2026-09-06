begin;

-- Homepage and system assets shape the public identity of the application and
-- therefore remain exclusively controlled by Superadmin.
create or replace function public.media_source_permission(
  p_source_module text,
  p_operation text default 'manage'
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select case lower(btrim(coalesce(p_source_module, '')))
    when 'gallery' then public.has_permission('gallery.manage') or public.has_permission('media.manage')
    when 'gallery_album' then public.has_permission('gallery.manage') or public.has_permission('media.manage')
    when 'history' then public.has_permission('history.manage') or public.has_permission('media.manage')
    when 'timeline' then public.has_permission('history.manage') or public.has_permission('media.manage')
    when 'announcement' then public.has_permission('announcements.manage') or public.has_permission('media.manage')
    when 'announcements' then public.has_permission('announcements.manage') or public.has_permission('media.manage')
    when 'fund' then public.has_permission('funds.create') or public.has_permission('funds.update') or public.has_permission('media.manage')
    when 'funds' then public.has_permission('funds.create') or public.has_permission('funds.update') or public.has_permission('media.manage')
    when 'aspiration' then public.has_permission('aspiration.manage') or public.has_permission('media.manage')
    when 'aspirations' then public.has_permission('aspiration.manage') or public.has_permission('media.manage')
    when 'homepage' then public.is_superadmin()
    when 'settings' then public.is_superadmin()
    when 'system' then public.is_superadmin()
    when 'system_assets' then public.is_superadmin()
    when 'media' then public.has_permission('media.manage')
    else false
  end;
$$;

revoke all on function public.media_source_permission(text, text) from public;
grant execute on function public.media_source_permission(text, text) to authenticated;

-- Permission administration itself must never be delegated to a custom role.
create or replace function public.has_permission(permission_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select public.is_active_account()
    and (
      public.is_superadmin()
      or (
        permission_key not in (
          'users.manage', 'roles.manage', 'permissions.manage',
          'audit.view', 'trash.manage', 'homepage.manage',
          'settings.manage', 'system_info.manage'
        )
        and exists (
          select 1
          from public.profiles profile
          join public.user_roles user_role on user_role.user_id = profile.id
          join public.role_permissions role_permission on role_permission.role_id = user_role.role_id
          join public.permissions permission on permission.id = role_permission.permission_id
          where profile.id = auth.uid()
            and profile.is_active
            and permission.key = permission_key
        )
      )
    );
$$;

revoke all on function public.has_permission(text) from public;
grant execute on function public.has_permission(text) to authenticated;

delete from public.role_permissions role_permission
using public.permissions permission
where permission.id = role_permission.permission_id
  and permission.key = 'permissions.manage';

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
    'users.manage', 'roles.manage', 'permissions.manage',
    'audit.view', 'trash.manage', 'homepage.manage',
    'settings.manage', 'system_info.manage'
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

revoke all on function public.enforce_superadmin_only_role_permission() from public;

drop trigger if exists enforce_superadmin_only_role_permission on public.role_permissions;
create trigger enforce_superadmin_only_role_permission
  before insert or update on public.role_permissions
  for each row execute function public.enforce_superadmin_only_role_permission();

-- Lock all assignments for the target account so concurrent revocations cannot
-- race each other into leaving the account without a role.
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
declare
  role_count integer;
begin
  if not public.is_superadmin() then
    raise exception 'Hanya Superadmin yang dapat mencabut role.' using errcode = '42501';
  end if;

  perform 1
  from public.user_roles user_role
  where user_role.user_id = p_user_id
  for update;

  if not exists (
    select 1
    from public.user_roles user_role
    where user_role.user_id = p_user_id
      and user_role.role_id = p_role_id
  ) then
    raise exception 'Assignment role tidak ditemukan.' using errcode = 'P0002';
  end if;

  select count(*)::integer
    into role_count
  from public.user_roles user_role
  where user_role.user_id = p_user_id;

  if role_count <= 1 then
    raise exception 'Akun pengurus harus memiliki minimal satu role.' using errcode = '23514';
  end if;

  delete from public.user_roles
  where user_id = p_user_id
    and role_id = p_role_id;
end;
$$;

revoke all on function public.revoke_staff_role(uuid, uuid) from public;
grant execute on function public.revoke_staff_role(uuid, uuid) to authenticated;

-- Inactive or expired accounts may call my_access_context to learn that access
-- was revoked, but cannot keep reading access metadata directly through RLS.
drop policy if exists profiles_select_own_or_superadmin on public.profiles;
create policy profiles_select_own_or_superadmin
  on public.profiles for select to authenticated
  using (public.is_active_account() and (id = auth.uid() or public.is_superadmin()));

drop policy if exists roles_select_staff on public.roles;
create policy roles_select_staff
  on public.roles for select to authenticated
  using (
    public.is_active_account()
    and (
      public.is_superadmin()
      or exists (
        select 1 from public.user_roles user_role
        where user_role.user_id = auth.uid() and user_role.role_id = roles.id
      )
    )
  );

drop policy if exists permissions_select_staff on public.permissions;
create policy permissions_select_staff
  on public.permissions for select to authenticated
  using (
    public.is_active_account()
    and (
      public.is_superadmin()
      or exists (
        select 1
        from public.user_roles user_role
        join public.role_permissions role_permission on role_permission.role_id = user_role.role_id
        where user_role.user_id = auth.uid()
          and role_permission.permission_id = permissions.id
      )
    )
  );

drop policy if exists role_permissions_select_staff on public.role_permissions;
create policy role_permissions_select_staff
  on public.role_permissions for select to authenticated
  using (
    public.is_active_account()
    and (
      public.is_superadmin()
      or exists (
        select 1 from public.user_roles user_role
        where user_role.user_id = auth.uid()
          and user_role.role_id = role_permissions.role_id
      )
    )
  );

drop policy if exists user_roles_select_own_or_superadmin on public.user_roles;
create policy user_roles_select_own_or_superadmin
  on public.user_roles for select to authenticated
  using (public.is_active_account() and (user_id = auth.uid() or public.is_superadmin()));

commit;

