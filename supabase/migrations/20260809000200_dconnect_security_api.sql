begin;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles', 'roles', 'permissions', 'role_permissions', 'user_roles',
    'media', 'houses', 'resident_households', 'dues_categories',
    'dues_period_rates', 'dues_payments', 'fund_activities',
    'fund_transactions', 'agendas', 'agenda_minutes', 'attendance_records',
    'aspirations', 'aspiration_votes', 'aspiration_submission_guards',
    'announcements', 'gallery_albums', 'gallery_album_items',
    'history_timeline', 'community_profile', 'homepage_settings',
    'system_settings', 'system_information', 'legal_documents',
    'audit_logs', 'public_change_events'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('revoke all on table public.%I from anon, authenticated', table_name);
  end loop;
end;
$$;

revoke all on function public.set_updated_at() from public;
revoke all on function public.set_created_by() from public;
revoke all on function public.protect_created_by() from public;
revoke all on function public.set_uploaded_by() from public;
revoke all on function public.set_recorded_by() from public;
revoke all on function public.set_assigned_by() from public;
revoke all on function public.set_content_updated_by() from public;
revoke all on function public.set_aspiration_response_metadata() from public;
revoke all on function public.set_publish_metadata() from public;
revoke all on function public.set_gallery_publish_metadata() from public;
revoke all on function public.handle_new_auth_user() from public;
revoke all on function public.sync_auth_user_email() from public;
revoke all on function public.is_active_account() from public;
revoke all on function public.is_superadmin() from public;
revoke all on function public.has_permission(text) from public;
revoke all on function public.enforce_soft_delete_permissions() from public;
revoke all on function public.write_audit_log() from public;
revoke all on function public.emit_public_change() from public;

grant execute on function public.is_active_account() to authenticated;
grant execute on function public.is_superadmin() to authenticated;
grant execute on function public.has_permission(text) to authenticated;

drop policy if exists profiles_select_own_or_superadmin on public.profiles;
create policy profiles_select_own_or_superadmin
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_superadmin());

drop policy if exists profiles_insert_superadmin on public.profiles;
create policy profiles_insert_superadmin
  on public.profiles for insert to authenticated
  with check (public.is_superadmin());

drop policy if exists profiles_update_superadmin on public.profiles;
create policy profiles_update_superadmin
  on public.profiles for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

drop policy if exists roles_select_staff on public.roles;
create policy roles_select_staff
  on public.roles for select to authenticated
  using (
    public.is_superadmin()
    or exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid() and ur.role_id = roles.id
    )
  );

drop policy if exists roles_insert_superadmin on public.roles;
create policy roles_insert_superadmin
  on public.roles for insert to authenticated
  with check (public.is_superadmin());

drop policy if exists roles_update_superadmin on public.roles;
create policy roles_update_superadmin
  on public.roles for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

drop policy if exists roles_delete_superadmin on public.roles;
create policy roles_delete_superadmin
  on public.roles for delete to authenticated
  using (public.is_superadmin() and not is_system);

drop policy if exists permissions_select_staff on public.permissions;
create policy permissions_select_staff
  on public.permissions for select to authenticated
  using (
    public.is_superadmin()
    or exists (
      select 1
      from public.user_roles ur
      join public.role_permissions rp on rp.role_id = ur.role_id
      where ur.user_id = auth.uid()
        and rp.permission_id = permissions.id
    )
  );

drop policy if exists permissions_insert_superadmin on public.permissions;
create policy permissions_insert_superadmin
  on public.permissions for insert to authenticated
  with check (public.is_superadmin());

drop policy if exists permissions_update_superadmin on public.permissions;
create policy permissions_update_superadmin
  on public.permissions for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

drop policy if exists permissions_delete_superadmin on public.permissions;
create policy permissions_delete_superadmin
  on public.permissions for delete to authenticated
  using (public.is_superadmin());

drop policy if exists role_permissions_select_staff on public.role_permissions;
create policy role_permissions_select_staff
  on public.role_permissions for select to authenticated
  using (
    public.is_superadmin()
    or exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.role_id = role_permissions.role_id
    )
  );

drop policy if exists role_permissions_insert_superadmin on public.role_permissions;
create policy role_permissions_insert_superadmin
  on public.role_permissions for insert to authenticated
  with check (public.is_superadmin());

drop policy if exists role_permissions_delete_superadmin on public.role_permissions;
create policy role_permissions_delete_superadmin
  on public.role_permissions for delete to authenticated
  using (public.is_superadmin());

drop policy if exists user_roles_select_own_or_superadmin on public.user_roles;
create policy user_roles_select_own_or_superadmin
  on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_superadmin());

drop policy if exists user_roles_insert_superadmin on public.user_roles;
create policy user_roles_insert_superadmin
  on public.user_roles for insert to authenticated
  with check (public.is_superadmin());

drop policy if exists user_roles_delete_superadmin on public.user_roles;
create policy user_roles_delete_superadmin
  on public.user_roles for delete to authenticated
  using (public.is_superadmin());

drop policy if exists media_select_authorized on public.media;
create policy media_select_authorized
  on public.media for select to authenticated
  using (
    public.has_permission('media.view')
    or public.has_permission('media.manage')
    or public.has_permission('funds.view')
    or public.has_permission('aspiration.view')
    or public.has_permission('announcements.view')
    or public.has_permission('gallery.view')
    or public.has_permission('history.manage')
    or public.has_permission('settings.manage')
  );

drop policy if exists media_insert_authorized on public.media;
create policy media_insert_authorized
  on public.media for insert to authenticated
  with check (public.has_permission('media.manage') or public.has_permission('settings.manage'));

drop policy if exists media_update_authorized on public.media;
create policy media_update_authorized
  on public.media for update to authenticated
  using (public.has_permission('media.manage') or public.has_permission('trash.manage'))
  with check (public.has_permission('media.manage') or public.has_permission('trash.manage'));

drop policy if exists houses_select_authorized on public.houses;
create policy houses_select_authorized
  on public.houses for select to authenticated
  using (public.has_permission('residents.view') or public.has_permission('attendance.manage'));

drop policy if exists houses_insert_authorized on public.houses;
create policy houses_insert_authorized
  on public.houses for insert to authenticated
  with check (public.has_permission('residents.create'));

drop policy if exists houses_update_authorized on public.houses;
create policy houses_update_authorized
  on public.houses for update to authenticated
  using (
    public.has_permission('residents.update')
    or public.has_permission('residents.delete')
    or public.has_permission('trash.manage')
  )
  with check (
    public.has_permission('residents.update')
    or public.has_permission('residents.delete')
    or public.has_permission('trash.manage')
  );

drop policy if exists resident_households_select_authorized on public.resident_households;
create policy resident_households_select_authorized
  on public.resident_households for select to authenticated
  using (public.has_permission('residents.view'));

drop policy if exists resident_households_insert_authorized on public.resident_households;
create policy resident_households_insert_authorized
  on public.resident_households for insert to authenticated
  with check (public.has_permission('residents.create'));

drop policy if exists resident_households_update_authorized on public.resident_households;
create policy resident_households_update_authorized
  on public.resident_households for update to authenticated
  using (
    public.has_permission('residents.update')
    or public.has_permission('residents.delete')
    or public.has_permission('trash.manage')
  )
  with check (
    public.has_permission('residents.update')
    or public.has_permission('residents.delete')
    or public.has_permission('trash.manage')
  );

drop policy if exists dues_categories_select_authorized on public.dues_categories;
create policy dues_categories_select_authorized
  on public.dues_categories for select to authenticated
  using (public.has_permission('dues.view'));

drop policy if exists dues_categories_insert_authorized on public.dues_categories;
create policy dues_categories_insert_authorized
  on public.dues_categories for insert to authenticated
  with check (public.has_permission('dues.manage'));

drop policy if exists dues_categories_update_authorized on public.dues_categories;
create policy dues_categories_update_authorized
  on public.dues_categories for update to authenticated
  using (public.has_permission('dues.manage') or public.has_permission('trash.manage'))
  with check (public.has_permission('dues.manage') or public.has_permission('trash.manage'));

drop policy if exists dues_period_rates_select_authorized on public.dues_period_rates;
create policy dues_period_rates_select_authorized
  on public.dues_period_rates for select to authenticated
  using (public.has_permission('dues.view'));

drop policy if exists dues_period_rates_insert_authorized on public.dues_period_rates;
create policy dues_period_rates_insert_authorized
  on public.dues_period_rates for insert to authenticated
  with check (public.has_permission('dues.manage'));

drop policy if exists dues_period_rates_update_authorized on public.dues_period_rates;
create policy dues_period_rates_update_authorized
  on public.dues_period_rates for update to authenticated
  using (public.has_permission('dues.manage') or public.has_permission('trash.manage'))
  with check (public.has_permission('dues.manage') or public.has_permission('trash.manage'));

drop policy if exists dues_payments_select_authorized on public.dues_payments;
create policy dues_payments_select_authorized
  on public.dues_payments for select to authenticated
  using (public.has_permission('dues.view'));

drop policy if exists dues_payments_insert_authorized on public.dues_payments;
create policy dues_payments_insert_authorized
  on public.dues_payments for insert to authenticated
  with check (public.has_permission('dues.manage'));

drop policy if exists dues_payments_update_authorized on public.dues_payments;
create policy dues_payments_update_authorized
  on public.dues_payments for update to authenticated
  using (public.has_permission('dues.manage') or public.has_permission('trash.manage'))
  with check (public.has_permission('dues.manage') or public.has_permission('trash.manage'));

drop policy if exists fund_activities_select_authorized on public.fund_activities;
create policy fund_activities_select_authorized
  on public.fund_activities for select to authenticated
  using (public.has_permission('funds.view'));

drop policy if exists fund_activities_insert_authorized on public.fund_activities;
create policy fund_activities_insert_authorized
  on public.fund_activities for insert to authenticated
  with check (public.has_permission('funds.create'));

drop policy if exists fund_activities_update_authorized on public.fund_activities;
create policy fund_activities_update_authorized
  on public.fund_activities for update to authenticated
  using (
    public.has_permission('funds.update')
    or public.has_permission('funds.delete')
    or public.has_permission('trash.manage')
  )
  with check (
    public.has_permission('funds.update')
    or public.has_permission('funds.delete')
    or public.has_permission('trash.manage')
  );

drop policy if exists fund_transactions_select_authorized on public.fund_transactions;
create policy fund_transactions_select_authorized
  on public.fund_transactions for select to authenticated
  using (public.has_permission('funds.view'));

drop policy if exists fund_transactions_insert_authorized on public.fund_transactions;
create policy fund_transactions_insert_authorized
  on public.fund_transactions for insert to authenticated
  with check (public.has_permission('funds.update'));

drop policy if exists fund_transactions_update_authorized on public.fund_transactions;
create policy fund_transactions_update_authorized
  on public.fund_transactions for update to authenticated
  using (
    public.has_permission('funds.update')
    or public.has_permission('funds.delete')
    or public.has_permission('trash.manage')
  )
  with check (
    public.has_permission('funds.update')
    or public.has_permission('funds.delete')
    or public.has_permission('trash.manage')
  );

drop policy if exists agendas_select_authorized on public.agendas;
create policy agendas_select_authorized
  on public.agendas for select to authenticated
  using (
    public.has_permission('agenda.view')
    or public.has_permission('attendance.manage')
    or public.has_permission('minutes.view')
    or public.has_permission('minutes.manage')
  );

drop policy if exists agendas_insert_authorized on public.agendas;
create policy agendas_insert_authorized
  on public.agendas for insert to authenticated
  with check (public.has_permission('agenda.create'));

drop policy if exists agendas_update_authorized on public.agendas;
create policy agendas_update_authorized
  on public.agendas for update to authenticated
  using (
    public.has_permission('agenda.update')
    or public.has_permission('agenda.delete')
    or public.has_permission('trash.manage')
  )
  with check (
    public.has_permission('agenda.update')
    or public.has_permission('agenda.delete')
    or public.has_permission('trash.manage')
  );

drop policy if exists agenda_minutes_select_authorized on public.agenda_minutes;
create policy agenda_minutes_select_authorized
  on public.agenda_minutes for select to authenticated
  using (public.has_permission('minutes.view') or public.has_permission('minutes.manage'));

drop policy if exists agenda_minutes_insert_authorized on public.agenda_minutes;
create policy agenda_minutes_insert_authorized
  on public.agenda_minutes for insert to authenticated
  with check (public.has_permission('minutes.manage'));

drop policy if exists agenda_minutes_update_authorized on public.agenda_minutes;
create policy agenda_minutes_update_authorized
  on public.agenda_minutes for update to authenticated
  using (public.has_permission('minutes.manage') or public.has_permission('trash.manage'))
  with check (public.has_permission('minutes.manage') or public.has_permission('trash.manage'));

drop policy if exists attendance_records_select_authorized on public.attendance_records;
create policy attendance_records_select_authorized
  on public.attendance_records for select to authenticated
  using (public.has_permission('attendance.manage'));

drop policy if exists attendance_records_insert_authorized on public.attendance_records;
create policy attendance_records_insert_authorized
  on public.attendance_records for insert to authenticated
  with check (public.has_permission('attendance.manage'));

drop policy if exists attendance_records_update_authorized on public.attendance_records;
create policy attendance_records_update_authorized
  on public.attendance_records for update to authenticated
  using (public.has_permission('attendance.manage') or public.has_permission('trash.manage'))
  with check (public.has_permission('attendance.manage') or public.has_permission('trash.manage'));

drop policy if exists aspirations_select_authorized on public.aspirations;
create policy aspirations_select_authorized
  on public.aspirations for select to authenticated
  using (
    public.has_permission('aspiration.view')
    or public.has_permission('aspiration.manage')
    or public.has_permission('aspiration.hide')
    or public.has_permission('aspiration.delete')
  );

drop policy if exists aspirations_update_authorized on public.aspirations;
create policy aspirations_update_authorized
  on public.aspirations for update to authenticated
  using (
    public.has_permission('aspiration.manage')
    or public.has_permission('aspiration.hide')
    or public.has_permission('aspiration.delete')
    or public.has_permission('trash.manage')
  )
  with check (
    public.has_permission('aspiration.manage')
    or public.has_permission('aspiration.hide')
    or public.has_permission('aspiration.delete')
    or public.has_permission('trash.manage')
  );

drop policy if exists announcements_select_authorized on public.announcements;
create policy announcements_select_authorized
  on public.announcements for select to authenticated
  using (public.has_permission('announcements.view') or public.has_permission('announcements.manage'));

drop policy if exists announcements_insert_authorized on public.announcements;
create policy announcements_insert_authorized
  on public.announcements for insert to authenticated
  with check (public.has_permission('announcements.manage'));

drop policy if exists announcements_update_authorized on public.announcements;
create policy announcements_update_authorized
  on public.announcements for update to authenticated
  using (public.has_permission('announcements.manage') or public.has_permission('trash.manage'))
  with check (public.has_permission('announcements.manage') or public.has_permission('trash.manage'));

drop policy if exists gallery_albums_select_authorized on public.gallery_albums;
create policy gallery_albums_select_authorized
  on public.gallery_albums for select to authenticated
  using (public.has_permission('gallery.view') or public.has_permission('gallery.manage'));

drop policy if exists gallery_albums_insert_authorized on public.gallery_albums;
create policy gallery_albums_insert_authorized
  on public.gallery_albums for insert to authenticated
  with check (public.has_permission('gallery.manage'));

drop policy if exists gallery_albums_update_authorized on public.gallery_albums;
create policy gallery_albums_update_authorized
  on public.gallery_albums for update to authenticated
  using (public.has_permission('gallery.manage') or public.has_permission('trash.manage'))
  with check (public.has_permission('gallery.manage') or public.has_permission('trash.manage'));

drop policy if exists gallery_album_items_select_authorized on public.gallery_album_items;
create policy gallery_album_items_select_authorized
  on public.gallery_album_items for select to authenticated
  using (public.has_permission('gallery.view') or public.has_permission('gallery.manage'));

drop policy if exists gallery_album_items_insert_authorized on public.gallery_album_items;
create policy gallery_album_items_insert_authorized
  on public.gallery_album_items for insert to authenticated
  with check (public.has_permission('gallery.manage'));

drop policy if exists gallery_album_items_update_authorized on public.gallery_album_items;
create policy gallery_album_items_update_authorized
  on public.gallery_album_items for update to authenticated
  using (public.has_permission('gallery.manage') or public.has_permission('trash.manage'))
  with check (public.has_permission('gallery.manage') or public.has_permission('trash.manage'));

drop policy if exists history_timeline_select_authorized on public.history_timeline;
create policy history_timeline_select_authorized
  on public.history_timeline for select to authenticated
  using (public.has_permission('history.manage'));

drop policy if exists history_timeline_insert_authorized on public.history_timeline;
create policy history_timeline_insert_authorized
  on public.history_timeline for insert to authenticated
  with check (public.has_permission('history.manage'));

drop policy if exists history_timeline_update_authorized on public.history_timeline;
create policy history_timeline_update_authorized
  on public.history_timeline for update to authenticated
  using (public.has_permission('history.manage') or public.has_permission('trash.manage'))
  with check (public.has_permission('history.manage') or public.has_permission('trash.manage'));

drop policy if exists community_profile_select_manager on public.community_profile;
create policy community_profile_select_manager
  on public.community_profile for select to authenticated
  using (public.has_permission('homepage.manage'));

drop policy if exists community_profile_update_manager on public.community_profile;
create policy community_profile_update_manager
  on public.community_profile for update to authenticated
  using (public.has_permission('homepage.manage'))
  with check (public.has_permission('homepage.manage'));

drop policy if exists homepage_settings_select_manager on public.homepage_settings;
create policy homepage_settings_select_manager
  on public.homepage_settings for select to authenticated
  using (public.has_permission('homepage.manage'));

drop policy if exists homepage_settings_update_manager on public.homepage_settings;
create policy homepage_settings_update_manager
  on public.homepage_settings for update to authenticated
  using (public.has_permission('homepage.manage'))
  with check (public.has_permission('homepage.manage'));

drop policy if exists system_settings_select_manager on public.system_settings;
create policy system_settings_select_manager
  on public.system_settings for select to authenticated
  using (public.has_permission('settings.manage'));

drop policy if exists system_settings_update_manager on public.system_settings;
create policy system_settings_update_manager
  on public.system_settings for update to authenticated
  using (public.has_permission('settings.manage'))
  with check (public.has_permission('settings.manage'));

drop policy if exists system_information_select_manager on public.system_information;
create policy system_information_select_manager
  on public.system_information for select to authenticated
  using (public.has_permission('system_info.manage'));

drop policy if exists system_information_update_manager on public.system_information;
create policy system_information_update_manager
  on public.system_information for update to authenticated
  using (public.has_permission('system_info.manage'))
  with check (public.has_permission('system_info.manage'));

drop policy if exists legal_documents_select_manager on public.legal_documents;
create policy legal_documents_select_manager
  on public.legal_documents for select to authenticated
  using (public.has_permission('settings.manage'));

drop policy if exists legal_documents_insert_manager on public.legal_documents;
create policy legal_documents_insert_manager
  on public.legal_documents for insert to authenticated
  with check (public.has_permission('settings.manage'));

drop policy if exists legal_documents_update_manager on public.legal_documents;
create policy legal_documents_update_manager
  on public.legal_documents for update to authenticated
  using (public.has_permission('settings.manage'))
  with check (public.has_permission('settings.manage'));

drop policy if exists audit_logs_select_authorized on public.audit_logs;
create policy audit_logs_select_authorized
  on public.audit_logs for select to authenticated
  using (public.has_permission('audit.view'));

drop policy if exists public_change_events_read on public.public_change_events;
create policy public_change_events_read
  on public.public_change_events for select to anon, authenticated
  using (true);

grant select on public.profiles to authenticated;
grant update (display_name, is_active) on public.profiles to authenticated;
grant select, insert, update, delete on public.roles to authenticated;
grant select, insert, update, delete on public.permissions to authenticated;
grant select, insert, delete on public.role_permissions to authenticated;
grant select, insert, delete on public.user_roles to authenticated;

grant select, insert, update on table
  public.media,
  public.houses,
  public.resident_households,
  public.dues_categories,
  public.dues_period_rates,
  public.dues_payments,
  public.fund_activities,
  public.fund_transactions,
  public.agendas,
  public.agenda_minutes,
  public.attendance_records,
  public.announcements,
  public.gallery_albums,
  public.gallery_album_items,
  public.history_timeline,
  public.legal_documents
to authenticated;

grant select, update on table
  public.aspirations,
  public.community_profile,
  public.homepage_settings,
  public.system_settings,
  public.system_information
to authenticated;

grant select on public.audit_logs to authenticated;
grant select on public.public_change_events to anon, authenticated;

create or replace function public.my_access_context()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  with actor as (
    select p.id, p.is_active
    from public.profiles p
    where p.id = auth.uid()
  ),
  actor_roles as (
    select r.id, r.key, r.name
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    join actor a on a.id = ur.user_id and a.is_active
  ),
  actor_permissions as (
    select distinct p.key
    from public.permissions p
    where public.is_superadmin()
       or exists (
         select 1
         from actor_roles ar
         join public.role_permissions rp on rp.role_id = ar.id
         where rp.permission_id = p.id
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

create or replace function public.submit_aspiration(
  p_content text,
  p_anonymous_token text,
  p_attachment_media_id uuid default null,
  p_honeypot text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  token_hash text;
  aspiration_id uuid;
  jakarta_day date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if nullif(btrim(coalesce(p_honeypot, '')), '') is not null then
    raise exception 'Permintaan tidak dapat diproses.' using errcode = '22023';
  end if;

  if char_length(btrim(coalesce(p_content, ''))) not between 10 and 5000 then
    raise exception 'Aspirasi harus berisi 10 sampai 5000 karakter.' using errcode = '22023';
  end if;

  if char_length(coalesce(p_anonymous_token, '')) not between 16 and 256 then
    raise exception 'Token perangkat tidak valid.' using errcode = '22023';
  end if;

  if p_attachment_media_id is not null and not exists (
    select 1
    from public.media m
    where m.id = p_attachment_media_id
      and m.source_module = 'aspiration'
      and m.is_public
      and m.deleted_at is null
  ) then
    raise exception 'Lampiran aspirasi tidak valid.' using errcode = '22023';
  end if;

  token_hash := encode(digest(p_anonymous_token, 'sha256'), 'hex');

  if exists (
    select 1
    from public.aspiration_submission_guards g
    where g.anonymous_token_hash = token_hash
      and g.submitted_on = jakarta_day
  ) then
    raise exception 'Aspirasi dari perangkat ini sudah dikirim hari ini.' using errcode = '23505';
  end if;

  insert into public.aspirations (content, attachment_media_id)
  values (btrim(p_content), p_attachment_media_id)
  returning id into aspiration_id;

  insert into public.aspiration_submission_guards (
    anonymous_token_hash,
    submitted_on,
    aspiration_id
  ) values (token_hash, jakarta_day, aspiration_id);

  return aspiration_id;
end;
$$;

revoke all on function public.submit_aspiration(text, text, uuid, text) from public;
grant execute on function public.submit_aspiration(text, text, uuid, text) to anon, authenticated;

create or replace function public.cast_aspiration_vote(
  p_aspiration_id uuid,
  p_anonymous_token text,
  p_vote smallint
)
returns integer
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  token_hash text;
  current_score integer;
begin
  if p_vote not in (-1, 1) then
    raise exception 'Nilai vote harus -1 atau 1.' using errcode = '22023';
  end if;

  if char_length(coalesce(p_anonymous_token, '')) not between 16 and 256 then
    raise exception 'Token perangkat tidak valid.' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.aspirations a
    where a.id = p_aspiration_id
      and a.is_public
      and a.deleted_at is null
  ) then
    raise exception 'Aspirasi tidak ditemukan.' using errcode = 'P0002';
  end if;

  token_hash := encode(digest(p_anonymous_token, 'sha256'), 'hex');

  insert into public.aspiration_votes (aspiration_id, anonymous_token_hash, vote)
  values (p_aspiration_id, token_hash, p_vote)
  on conflict (aspiration_id, anonymous_token_hash)
  do update set vote = excluded.vote, updated_at = now();

  select coalesce(sum(v.vote), 0)::integer
  into current_score
  from public.aspiration_votes v
  where v.aspiration_id = p_aspiration_id;

  return current_score;
end;
$$;

revoke all on function public.cast_aspiration_vote(uuid, text, smallint) from public;
grant execute on function public.cast_aspiration_vote(uuid, text, smallint) to anon, authenticated;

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
    from public.media m
    where m.storage_bucket = p_bucket_id
      and m.storage_path = p_object_name
      and m.deleted_at is null
      and (
        m.is_public
        or (
          public.is_active_account()
          and (
            public.has_permission('media.view')
            or public.has_permission('media.manage')
            or public.has_permission('funds.view')
            or public.has_permission('aspiration.view')
            or public.has_permission('announcements.view')
            or public.has_permission('gallery.view')
            or public.has_permission('history.manage')
            or public.has_permission('settings.manage')
          )
        )
      )
  );
$$;

revoke all on function public.can_read_media_object(text, text) from public;
grant execute on function public.can_read_media_object(text, text) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'dconnect-public',
    'dconnect-public',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp']::text[]
  ),
  (
    'dconnect-private',
    'dconnect-private',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']::text[]
  ),
  (
    'dconnect-system',
    'dconnect-system',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']::text[]
  )
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists dconnect_media_read on storage.objects;
create policy dconnect_media_read
  on storage.objects for select to anon, authenticated
  using (public.can_read_media_object(bucket_id, name));

drop policy if exists dconnect_media_insert on storage.objects;
create policy dconnect_media_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('dconnect-public', 'dconnect-private', 'dconnect-system')
    and (public.has_permission('media.manage') or public.has_permission('settings.manage'))
  );

drop policy if exists dconnect_media_update on storage.objects;
create policy dconnect_media_update
  on storage.objects for update to authenticated
  using (
    bucket_id in ('dconnect-public', 'dconnect-private', 'dconnect-system')
    and (public.has_permission('media.manage') or public.has_permission('settings.manage'))
  )
  with check (
    bucket_id in ('dconnect-public', 'dconnect-private', 'dconnect-system')
    and (public.has_permission('media.manage') or public.has_permission('settings.manage'))
  );

drop policy if exists dconnect_media_delete on storage.objects;
create policy dconnect_media_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('dconnect-public', 'dconnect-private', 'dconnect-system')
    and public.is_superadmin()
  );

create or replace view public.public_media
with (security_barrier = true)
as
select
  m.id,
  m.storage_bucket,
  m.storage_path,
  m.variant_paths,
  m.mime_type,
  m.width,
  m.height,
  m.file_size,
  m.caption,
  m.alt_text,
  m.source_module,
  m.uploaded_at
from public.media m
where m.is_public
  and m.deleted_at is null;

create or replace view public.public_fund_activities
with (security_barrier = true)
as
select
  f.id,
  f.title,
  f.slug,
  f.description,
  f.target_amount,
  f.deadline,
  coalesce(sum(t.amount) filter (where t.direction = 'income'), 0)::numeric(14,2) as total_income,
  coalesce(sum(t.amount) filter (where t.direction = 'expense'), 0)::numeric(14,2) as total_expense,
  (
    coalesce(sum(t.amount) filter (where t.direction = 'income'), 0)
    - coalesce(sum(t.amount) filter (where t.direction = 'expense'), 0)
  )::numeric(14,2) as balance,
  coalesce(
    f.payment_config_override,
    jsonb_strip_nulls(jsonb_build_object(
      'qris_media_id', ss.default_qris_media_id,
      'dana', ss.default_dana,
      'bank_va', ss.default_bank_va
    ))
  ) as payment_config,
  f.created_at,
  f.updated_at
from public.fund_activities f
left join public.fund_transactions t
  on t.fund_activity_id = f.id
 and t.deleted_at is null
left join public.system_settings ss on ss.singleton
where f.is_public
  and f.deleted_at is null
group by f.id, ss.default_qris_media_id, ss.default_dana, ss.default_bank_va;

create or replace view public.public_fund_transactions
with (security_barrier = true)
as
select
  t.id,
  t.fund_activity_id,
  t.direction,
  t.amount,
  t.description,
  t.public_source_category,
  case
    when t.is_receipt_public and m.is_public and m.deleted_at is null then t.receipt_media_id
    else null
  end as receipt_media_id,
  t.transaction_at,
  t.created_at,
  t.updated_at
from public.fund_transactions t
join public.fund_activities f
  on f.id = t.fund_activity_id
 and f.is_public
 and f.deleted_at is null
left join public.media m on m.id = t.receipt_media_id
where t.deleted_at is null;

create or replace view public.public_agendas
with (security_barrier = true)
as
select
  a.id,
  a.reference_code,
  a.title,
  a.slug,
  a.description,
  a.location,
  a.person_in_charge,
  a.start_at,
  a.end_at,
  a.recurrence_config,
  case
    when now() < a.start_at then 'upcoming'
    when now() <= a.end_at then 'ongoing'
    else 'completed'
  end as status,
  a.created_at,
  a.updated_at
from public.agendas a
where a.is_public
  and a.deleted_at is null;

create or replace view public.public_attendance_summary
with (security_barrier = true)
as
select
  ar.agenda_id,
  count(*)::integer as tracked_houses,
  count(*) filter (where ar.status = 'present')::integer as present_houses,
  count(*) filter (where ar.status = 'excused')::integer as excused_houses,
  count(*) filter (where ar.status = 'absent')::integer as absent_houses,
  case
    when count(*) = 0 then 0
    else round(100.0 * count(*) filter (where ar.status = 'present') / count(*), 2)
  end as attendance_percentage
from public.attendance_records ar
join public.agendas a on a.id = ar.agenda_id
where ar.deleted_at is null
  and a.is_public
  and a.deleted_at is null
group by ar.agenda_id;

create or replace view public.public_agenda_minutes
with (security_barrier = true)
as
select
  am.id,
  am.agenda_id,
  am.content,
  am.updated_at
from public.agenda_minutes am
join public.agendas a on a.id = am.agenda_id
where am.is_public
  and am.deleted_at is null
  and a.is_public
  and a.deleted_at is null;

create or replace view public.public_aspirations
with (security_barrier = true)
as
select
  a.id,
  a.content,
  case
    when m.is_public and m.deleted_at is null then a.attachment_media_id
    else null
  end as attachment_media_id,
  a.status,
  a.official_response,
  a.responded_at,
  coalesce(sum(v.vote), 0)::integer as vote_score,
  count(v.id) filter (where v.vote = 1)::integer as upvotes,
  count(v.id) filter (where v.vote = -1)::integer as downvotes,
  a.created_at,
  a.updated_at
from public.aspirations a
left join public.aspiration_votes v on v.aspiration_id = a.id
left join public.media m on m.id = a.attachment_media_id
where a.is_public
  and a.deleted_at is null
group by a.id, m.is_public, m.deleted_at;

create or replace view public.public_announcements
with (security_barrier = true)
as
select
  a.id,
  a.title,
  a.slug,
  a.content,
  case
    when m.is_public and m.deleted_at is null then a.attachment_media_id
    else null
  end as attachment_media_id,
  a.is_pinned,
  a.publish_from,
  a.publish_until,
  a.published_at,
  (a.publish_until is not null and a.publish_until < now()) as is_archived,
  (a.publish_until is null or a.publish_until >= now()) as is_active,
  a.created_at,
  a.updated_at
from public.announcements a
left join public.media m on m.id = a.attachment_media_id
where a.is_published
  and a.deleted_at is null
  and coalesce(a.publish_from, a.published_at) <= now();

create or replace view public.public_gallery_albums
with (security_barrier = true)
as
select
  ga.id,
  ga.agenda_id,
  ga.title,
  ga.slug,
  ga.description,
  case
    when m.is_public and m.deleted_at is null then ga.cover_media_id
    else null
  end as cover_media_id,
  ga.max_photos,
  ga.published_at,
  ga.created_at,
  ga.updated_at,
  count(gai.id) filter (where gai.deleted_at is null)::integer as photo_count
from public.gallery_albums ga
left join public.media m on m.id = ga.cover_media_id
left join public.gallery_album_items gai on gai.album_id = ga.id
where ga.visibility = 'public'
  and ga.deleted_at is null
group by ga.id, m.is_public, m.deleted_at;

create or replace view public.public_gallery_album_items
with (security_barrier = true)
as
select
  gai.id,
  gai.album_id,
  gai.media_id,
  coalesce(gai.caption, m.caption) as caption,
  gai.sort_order,
  gai.created_at
from public.gallery_album_items gai
join public.gallery_albums ga
  on ga.id = gai.album_id
 and ga.visibility = 'public'
 and ga.deleted_at is null
join public.media m
  on m.id = gai.media_id
 and m.is_public
 and m.deleted_at is null
where gai.deleted_at is null;

create or replace view public.public_history_timeline
with (security_barrier = true)
as
select
  h.id,
  h.month,
  h.year,
  h.title,
  h.description,
  case
    when m.is_public and m.deleted_at is null then h.media_id
    else null
  end as media_id,
  h.sort_order,
  h.created_at,
  h.updated_at
from public.history_timeline h
left join public.media m on m.id = h.media_id
where h.is_public
  and h.deleted_at is null;

create or replace view public.public_community_profile
with (security_barrier = true)
as
select vision, missions, updated_at
from public.community_profile
where singleton;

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

create or replace view public.public_system_settings
with (security_barrier = true)
as
select
  system_name,
  tagline,
  logo_media_id,
  address,
  map_config,
  default_qris_media_id,
  default_dana,
  default_bank_va,
  footer_text,
  social_links,
  maintenance_mode,
  updated_at
from public.system_settings
where singleton;

create or replace view public.public_system_information
with (security_barrier = true)
as
select system_name, version, last_update, note, updated_at
from public.system_information
where singleton;

create or replace view public.public_legal_documents
with (security_barrier = true)
as
select document_type, title, content, updated_at
from public.legal_documents
where is_published;

create or replace view public.public_statistics
with (security_barrier = true)
as
select
  (
    select count(*)::integer
    from public.houses h
    where h.deleted_at is null and h.status <> 'inactive'
  ) as total_houses,
  (
    select count(*)::integer
    from public.houses h
    where h.deleted_at is null and h.status = 'occupied'
  ) as occupied_houses,
  (
    select count(*)::integer
    from public.agendas a
    where a.deleted_at is null
      and a.is_public
      and extract(year from a.start_at at time zone 'Asia/Jakarta') = extract(year from now() at time zone 'Asia/Jakarta')
  ) as agendas_current_year,
  (
    select count(*)::integer
    from public.agendas a
    where a.deleted_at is null
      and a.is_public
      and a.end_at < now()
  ) as completed_activities,
  (
    select count(*)::integer
    from public.aspirations a
    where a.deleted_at is null
      and a.is_public
      and a.status = 'completed'
  ) as completed_aspirations;

do $$
declare
  view_name text;
begin
  foreach view_name in array array[
    'public_media',
    'public_fund_activities',
    'public_fund_transactions',
    'public_agendas',
    'public_attendance_summary',
    'public_agenda_minutes',
    'public_aspirations',
    'public_announcements',
    'public_gallery_albums',
    'public_gallery_album_items',
    'public_history_timeline',
    'public_community_profile',
    'public_homepage_settings',
    'public_system_settings',
    'public_system_information',
    'public_legal_documents',
    'public_statistics'
  ] loop
    execute format('revoke all on table public.%I from public', view_name);
    execute format('grant select on table public.%I to anon, authenticated', view_name);
  end loop;
end;
$$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'public_change_events'
     ) then
    alter publication supabase_realtime add table public.public_change_events;
  end if;
end;
$$;

commit;
