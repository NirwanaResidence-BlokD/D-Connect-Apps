begin;

-- Do not rely on provider defaults for schema creation privileges.
revoke create on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;

-- Enforce the PRD's absolute dashboard session age on every permission check.
-- Supabase refreshes keep the same auth.sessions row, so created_at remains the
-- original sign-in time rather than the latest token refresh time.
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

create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select public.is_active_account()
    and exists (
      select 1
      from public.user_roles user_roles
      join public.roles roles on roles.id = user_roles.role_id
      where user_roles.user_id = auth.uid()
        and roles.key = 'superadmin'
    );
$$;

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
      exists (
        select 1
        from public.user_roles user_roles
        join public.roles roles on roles.id = user_roles.role_id
        where user_roles.user_id = auth.uid()
          and roles.key = 'superadmin'
      )
      or exists (
        select 1
        from public.user_roles user_roles
        join public.role_permissions role_permissions
          on role_permissions.role_id = user_roles.role_id
        join public.permissions permissions
          on permissions.id = role_permissions.permission_id
        where user_roles.user_id = auth.uid()
          and permissions.key = permission_key
      )
    );
$$;

revoke all on function public.is_active_account() from public;
revoke all on function public.is_superadmin() from public;
revoke all on function public.has_permission(text) from public;
grant execute on function public.is_active_account() to authenticated;
grant execute on function public.is_superadmin() to authenticated;
grant execute on function public.has_permission(text) to authenticated;

create or replace function public.my_access_context()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  with actor as (
    select profiles.id, public.is_active_account() as is_active
    from public.profiles profiles
    where profiles.id = auth.uid()
  ),
  actor_roles as (
    select roles.id, roles.key, roles.name
    from public.user_roles user_roles
    join public.roles roles on roles.id = user_roles.role_id
    join actor on actor.id = user_roles.user_id and actor.is_active
  ),
  actor_permissions as (
    select distinct permissions.key
    from public.permissions permissions
    where public.is_superadmin()
       or exists (
         select 1
         from actor_roles
         join public.role_permissions role_permissions
           on role_permissions.role_id = actor_roles.id
         where role_permissions.permission_id = permissions.id
       )
  )
  select jsonb_build_object(
    'user_id', auth.uid(),
    'is_active', coalesce((select is_active from actor), false),
    'is_superadmin', public.is_superadmin(),
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object('key', key, 'name', name) order by name)
      from actor_roles
    ), '[]'::jsonb),
    'permissions', coalesce((
      select jsonb_agg(key order by key)
      from actor_permissions
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.my_access_context() from public;
grant execute on function public.my_access_context() to authenticated;

-- Serialize every action that could remove the last active Superadmin.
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

  update public.profiles
    set is_active = coalesce(p_is_active, false)
    where id = p_user_id
    returning * into profile_row;

  if profile_row.id is null then
    raise exception 'Akun pengurus tidak ditemukan.' using errcode = 'P0002';
  end if;

  return profile_row;
end;
$$;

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

revoke all on function public.set_staff_account_active(uuid, boolean) from public;
revoke all on function public.assign_staff_role(uuid, uuid) from public;
revoke all on function public.revoke_staff_role(uuid, uuid) from public;
grant execute on function public.set_staff_account_active(uuid, boolean) to authenticated;
grant execute on function public.assign_staff_role(uuid, uuid) to authenticated;
grant execute on function public.revoke_staff_role(uuid, uuid) to authenticated;

-- Account and vertical-slice mutations now go through audited security-definer RPCs.
revoke insert, update on public.profiles from authenticated;
revoke insert, delete on public.user_roles from authenticated;
revoke insert, update, delete on table
  public.houses,
  public.resident_households,
  public.dues_categories,
  public.dues_period_rates,
  public.dues_payments
from authenticated;

-- Media metadata visibility follows its source module. media.view/media.manage
-- remain global Media Library permissions; module permissions are scoped.
drop policy if exists media_select_authorized on public.media;
create policy media_select_authorized
  on public.media for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (
        public.has_permission('media.view')
        or public.has_permission('media.manage')
        or (lower(source_module) in ('fund', 'funds', 'fund_activity', 'fund_transaction') and public.has_permission('funds.view'))
        or (lower(source_module) in ('aspiration', 'aspirations') and public.has_permission('aspiration.view'))
        or (lower(source_module) in ('announcement', 'announcements') and public.has_permission('announcements.view'))
        or (lower(source_module) in ('gallery', 'gallery_album') and public.has_permission('gallery.view'))
        or (lower(source_module) in ('history', 'timeline') and public.has_permission('history.manage'))
        or (lower(source_module) in ('settings', 'system', 'system_assets', 'homepage') and public.has_permission('settings.manage'))
      )
    )
  );

drop policy if exists media_update_authorized on public.media;
create policy media_update_authorized
  on public.media for update to authenticated
  using (
    (deleted_at is null and public.has_permission('media.manage'))
    or public.has_permission('trash.manage')
  )
  with check (
    public.has_permission('media.manage')
    or public.has_permission('trash.manage')
  );

-- Live module data is visible to module viewers. Deleted rows are visible and
-- restorable only through trash.manage.
drop policy if exists houses_select_authorized on public.houses;
create policy houses_select_authorized
  on public.houses for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (
        public.has_permission('residents.view')
        or public.has_permission('attendance.manage')
        or public.has_permission('dues.view')
      )
    )
  );

drop policy if exists resident_households_select_authorized on public.resident_households;
create policy resident_households_select_authorized
  on public.resident_households for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('residents.view'))
  );

drop policy if exists dues_categories_select_authorized on public.dues_categories;
create policy dues_categories_select_authorized
  on public.dues_categories for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('dues.view'))
  );

drop policy if exists dues_period_rates_select_authorized on public.dues_period_rates;
create policy dues_period_rates_select_authorized
  on public.dues_period_rates for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('dues.view'))
  );

drop policy if exists dues_payments_select_authorized on public.dues_payments;
create policy dues_payments_select_authorized
  on public.dues_payments for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('dues.view'))
  );

drop policy if exists fund_activities_select_authorized on public.fund_activities;
create policy fund_activities_select_authorized
  on public.fund_activities for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('funds.view'))
  );

drop policy if exists fund_activities_update_authorized on public.fund_activities;
create policy fund_activities_update_authorized
  on public.fund_activities for update to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (public.has_permission('funds.update') or public.has_permission('funds.delete'))
    )
  )
  with check (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('funds.update'))
    or (deleted_at is not null and public.has_permission('funds.delete'))
  );

drop policy if exists fund_transactions_select_authorized on public.fund_transactions;
create policy fund_transactions_select_authorized
  on public.fund_transactions for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('funds.view'))
  );

drop policy if exists fund_transactions_update_authorized on public.fund_transactions;
create policy fund_transactions_update_authorized
  on public.fund_transactions for update to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (public.has_permission('funds.update') or public.has_permission('funds.delete'))
    )
  )
  with check (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('funds.update'))
    or (deleted_at is not null and public.has_permission('funds.delete'))
  );

drop policy if exists agendas_select_authorized on public.agendas;
create policy agendas_select_authorized
  on public.agendas for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (
        public.has_permission('agenda.view')
        or public.has_permission('attendance.manage')
        or public.has_permission('minutes.view')
        or public.has_permission('minutes.manage')
      )
    )
  );

drop policy if exists agendas_update_authorized on public.agendas;
create policy agendas_update_authorized
  on public.agendas for update to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (public.has_permission('agenda.update') or public.has_permission('agenda.delete'))
    )
  )
  with check (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('agenda.update'))
    or (deleted_at is not null and public.has_permission('agenda.delete'))
  );

drop policy if exists agenda_minutes_select_authorized on public.agenda_minutes;
create policy agenda_minutes_select_authorized
  on public.agenda_minutes for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (public.has_permission('minutes.view') or public.has_permission('minutes.manage'))
    )
  );

drop policy if exists agenda_minutes_update_authorized on public.agenda_minutes;
create policy agenda_minutes_update_authorized
  on public.agenda_minutes for update to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('minutes.manage'))
  )
  with check (
    public.has_permission('minutes.manage')
    or public.has_permission('trash.manage')
  );

drop policy if exists attendance_records_select_authorized on public.attendance_records;
create policy attendance_records_select_authorized
  on public.attendance_records for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('attendance.manage'))
  );

drop policy if exists attendance_records_update_authorized on public.attendance_records;
create policy attendance_records_update_authorized
  on public.attendance_records for update to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('attendance.manage'))
  )
  with check (
    public.has_permission('attendance.manage')
    or public.has_permission('trash.manage')
  );

drop policy if exists aspirations_select_authorized on public.aspirations;
create policy aspirations_select_authorized
  on public.aspirations for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (
        public.has_permission('aspiration.view')
        or public.has_permission('aspiration.manage')
        or public.has_permission('aspiration.hide')
        or public.has_permission('aspiration.delete')
      )
    )
  );

drop policy if exists aspirations_update_authorized on public.aspirations;
create policy aspirations_update_authorized
  on public.aspirations for update to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (
        public.has_permission('aspiration.manage')
        or public.has_permission('aspiration.hide')
        or public.has_permission('aspiration.delete')
      )
    )
  )
  with check (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (public.has_permission('aspiration.manage') or public.has_permission('aspiration.hide'))
    )
    or (deleted_at is not null and public.has_permission('aspiration.delete'))
  );

drop policy if exists announcements_select_authorized on public.announcements;
create policy announcements_select_authorized
  on public.announcements for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (public.has_permission('announcements.view') or public.has_permission('announcements.manage'))
    )
  );

drop policy if exists announcements_update_authorized on public.announcements;
create policy announcements_update_authorized
  on public.announcements for update to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('announcements.manage'))
  )
  with check (
    public.has_permission('announcements.manage')
    or public.has_permission('trash.manage')
  );

drop policy if exists gallery_albums_select_authorized on public.gallery_albums;
create policy gallery_albums_select_authorized
  on public.gallery_albums for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (public.has_permission('gallery.view') or public.has_permission('gallery.manage'))
    )
  );

drop policy if exists gallery_albums_update_authorized on public.gallery_albums;
create policy gallery_albums_update_authorized
  on public.gallery_albums for update to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('gallery.manage'))
  )
  with check (
    public.has_permission('gallery.manage')
    or public.has_permission('trash.manage')
  );

drop policy if exists gallery_album_items_select_authorized on public.gallery_album_items;
create policy gallery_album_items_select_authorized
  on public.gallery_album_items for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (
      deleted_at is null
      and (public.has_permission('gallery.view') or public.has_permission('gallery.manage'))
    )
  );

drop policy if exists gallery_album_items_update_authorized on public.gallery_album_items;
create policy gallery_album_items_update_authorized
  on public.gallery_album_items for update to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('gallery.manage'))
  )
  with check (
    public.has_permission('gallery.manage')
    or public.has_permission('trash.manage')
  );

drop policy if exists history_timeline_select_authorized on public.history_timeline;
create policy history_timeline_select_authorized
  on public.history_timeline for select to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('history.manage'))
  );

drop policy if exists history_timeline_update_authorized on public.history_timeline;
create policy history_timeline_update_authorized
  on public.history_timeline for update to authenticated
  using (
    public.has_permission('trash.manage')
    or (deleted_at is null and public.has_permission('history.manage'))
  )
  with check (
    public.has_permission('history.manage')
    or public.has_permission('trash.manage')
  );

create or replace function public.can_read_media_object(
  p_bucket_id text,
  p_object_name text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (
    select 1
    from public.media media
    where media.storage_bucket = p_bucket_id
      and media.storage_path = p_object_name
      and media.deleted_at is null
      and (
        media.is_public
        or (
          public.is_active_account()
          and (
            public.has_permission('media.view')
            or public.has_permission('media.manage')
            or (lower(media.source_module) in ('fund', 'funds', 'fund_activity', 'fund_transaction') and public.has_permission('funds.view'))
            or (lower(media.source_module) in ('aspiration', 'aspirations') and public.has_permission('aspiration.view'))
            or (lower(media.source_module) in ('announcement', 'announcements') and public.has_permission('announcements.view'))
            or (lower(media.source_module) in ('gallery', 'gallery_album') and public.has_permission('gallery.view'))
            or (lower(media.source_module) in ('history', 'timeline') and public.has_permission('history.manage'))
            or (lower(media.source_module) in ('settings', 'system', 'system_assets', 'homepage') and public.has_permission('settings.manage'))
          )
        )
      )
  );
$$;

revoke all on function public.can_read_media_object(text, text) from public;
grant execute on function public.can_read_media_object(text, text) to anon, authenticated;

drop policy if exists dconnect_media_insert on storage.objects;
create policy dconnect_media_insert
  on storage.objects for insert to authenticated
  with check (
    (
      bucket_id in ('dconnect-public', 'dconnect-private')
      and public.has_permission('media.manage')
    )
    or (
      bucket_id = 'dconnect-system'
      and public.has_permission('settings.manage')
    )
  );

drop policy if exists dconnect_media_update on storage.objects;
create policy dconnect_media_update
  on storage.objects for update to authenticated
  using (
    (
      bucket_id in ('dconnect-public', 'dconnect-private')
      and public.has_permission('media.manage')
    )
    or (
      bucket_id = 'dconnect-system'
      and public.has_permission('settings.manage')
    )
  )
  with check (
    (
      bucket_id in ('dconnect-public', 'dconnect-private')
      and public.has_permission('media.manage')
    )
    or (
      bucket_id = 'dconnect-system'
      and public.has_permission('settings.manage')
    )
  );

-- Whitelist the payment fields projected through public views.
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

create or replace view public.public_fund_activities
with (security_barrier = true)
as
select
  activities.id,
  activities.title,
  activities.slug,
  activities.description,
  activities.target_amount,
  activities.deadline,
  coalesce(sum(transactions.amount) filter (where transactions.direction = 'income'), 0)::numeric(14,2) as total_income,
  coalesce(sum(transactions.amount) filter (where transactions.direction = 'expense'), 0)::numeric(14,2) as total_expense,
  (
    coalesce(sum(transactions.amount) filter (where transactions.direction = 'income'), 0)
    - coalesce(sum(transactions.amount) filter (where transactions.direction = 'expense'), 0)
  )::numeric(14,2) as balance,
  jsonb_strip_nulls(jsonb_build_object(
    'qris_media_id', public.safe_public_media_id(
      activities.payment_config_override ->> 'qris_media_id',
      settings.default_qris_media_id
    ),
    'dana', public.safe_public_dana(
      case
        when jsonb_typeof(activities.payment_config_override -> 'dana') = 'object'
          then activities.payment_config_override -> 'dana'
        else settings.default_dana
      end
    ),
    'bank_va', public.safe_public_bank(
      case
        when jsonb_typeof(activities.payment_config_override -> 'bank_va') = 'object'
          then activities.payment_config_override -> 'bank_va'
        else settings.default_bank_va
      end
    )
  )) as payment_config,
  activities.created_at,
  activities.updated_at
from public.fund_activities activities
left join public.fund_transactions transactions
  on transactions.fund_activity_id = activities.id
 and transactions.deleted_at is null
left join public.system_settings settings on settings.singleton
where activities.is_public
  and activities.deleted_at is null
group by activities.id, settings.default_qris_media_id, settings.default_dana, settings.default_bank_va;

create or replace view public.public_system_settings
with (security_barrier = true)
as
select
  settings.system_name,
  settings.tagline,
  case
    when logo.is_public and logo.deleted_at is null then settings.logo_media_id
    else null
  end as logo_media_id,
  settings.address,
  settings.map_config,
  public.safe_public_media_id(null, settings.default_qris_media_id) as default_qris_media_id,
  public.safe_public_dana(settings.default_dana) as default_dana,
  public.safe_public_bank(settings.default_bank_va) as default_bank_va,
  settings.footer_text,
  settings.social_links,
  settings.maintenance_mode,
  settings.updated_at
from public.system_settings settings
left join public.media logo on logo.id = settings.logo_media_id
where settings.singleton;

revoke all on table public.public_fund_activities from public;
revoke all on table public.public_system_settings from public;
grant select on table public.public_fund_activities to anon, authenticated;
grant select on table public.public_system_settings to anon, authenticated;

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
  if not public.has_permission('trash.manage') then
    raise exception 'Hak akses Trash tidak tersedia.' using errcode = '42501';
  end if;

  return query
  with items as (
    select
      'media'::text as table_name,
      'media'::text as module,
      id as entity_id,
      coalesce(caption, storage_path) as label,
      media.deleted_at,
      media.deleted_by
    from public.media
    where media.deleted_at is not null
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
  if not public.has_permission('trash.manage') then
    raise exception 'Hak akses restore Trash tidak tersedia.' using errcode = '42501';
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

commit;
