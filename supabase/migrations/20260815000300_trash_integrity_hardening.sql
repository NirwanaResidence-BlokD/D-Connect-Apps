begin;

-- Preserve anonymous anti-abuse history when an aspiration is permanently
-- removed. Votes remain true children and are intentionally cascaded.
alter table public.aspiration_submission_guards
  alter column aspiration_id drop not null,
  drop constraint if exists aspiration_submission_guards_aspiration_id_fkey;

alter table public.aspiration_submission_guards
  add constraint aspiration_submission_guards_aspiration_id_fkey
  foreign key (aspiration_id) references public.aspirations(id) on delete set null;

alter table public.aspiration_upload_guards
  drop constraint if exists aspiration_upload_guards_aspiration_id_fkey;

alter table public.aspiration_upload_guards
  add constraint aspiration_upload_guards_aspiration_id_fkey
  foreign key (aspiration_id) references public.aspirations(id) on delete set null;

-- Permanent agenda deletion must never silently detach generated occurrences
-- or gallery albums. The Trash RPC reports these dependencies before DELETE.
alter table public.agendas
  drop constraint if exists agendas_recurrence_parent_id_fkey;

alter table public.agendas
  add constraint agendas_recurrence_parent_id_fkey
  foreign key (recurrence_parent_id) references public.agendas(id) on delete restrict;

alter table public.gallery_albums
  drop constraint if exists gallery_albums_agenda_id_fkey;

alter table public.gallery_albums
  add constraint gallery_albums_agenda_id_fkey
  foreign key (agenda_id) references public.agendas(id) on delete restrict;

create or replace function public.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $$
begin
  return nullif(btrim(coalesce(p_value, '')), '')::uuid;
exception
  when invalid_text_representation then
    return null;
end;
$$;

revoke all on function public.try_uuid(text) from public, anon, authenticated;

-- Remove malformed or structurally invalid legacy QRIS references before the
-- trigger starts canonicalizing every accepted UUID string.
update public.fund_activities activity
set payment_config_override = activity.payment_config_override - 'qris_media_id'
where activity.payment_config_override ? 'qris_media_id'
  and (
    public.try_uuid(activity.payment_config_override ->> 'qris_media_id') is null
    or not exists (
      select 1
      from public.media media
      where media.id = public.try_uuid(activity.payment_config_override ->> 'qris_media_id')
        and media.storage_bucket = 'dconnect-public'
        and media.mime_type like 'image/%'
        and lower(media.source_module) in ('fund', 'funds')
        and (activity.deleted_at is not null or media.deleted_at is null)
    )
  );

create or replace function public.validate_fund_activity_qris()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  qris_text text;
  qris_id uuid;
  media_found boolean;
begin
  if tg_op = 'UPDATE'
     and new.deleted_at is not null
     and old.deleted_at is distinct from new.deleted_at
     and old.payment_config_override is not distinct from new.payment_config_override then
    return new;
  end if;

  qris_text := nullif(btrim(coalesce(new.payment_config_override ->> 'qris_media_id', '')), '');
  if qris_text is null then
    if new.payment_config_override ? 'qris_media_id' then
      new.payment_config_override := new.payment_config_override - 'qris_media_id';
    end if;
    return new;
  end if;

  qris_id := public.try_uuid(qris_text);
  if qris_id is null then
    raise exception 'QRIS kegiatan tidak valid.' using errcode = '22023';
  end if;

  select true
    into media_found
  from public.media media
  where media.id = qris_id
    and media.storage_bucket = 'dconnect-public'
    and media.mime_type like 'image/%'
    and lower(media.source_module) in ('fund', 'funds')
    and (new.deleted_at is not null or media.deleted_at is null)
  for share;

  if not coalesce(media_found, false) then
    raise exception 'QRIS kegiatan harus berasal dari Media Library Dana Kegiatan.' using errcode = '22023';
  end if;

  new.payment_config_override := jsonb_set(
    new.payment_config_override,
    '{qris_media_id}',
    to_jsonb(qris_id::text),
    true
  );
  return new;
end;
$$;

revoke all on function public.validate_fund_activity_qris() from public, anon, authenticated;

drop trigger if exists validate_fund_activity_qris_media on public.fund_activities;
create trigger validate_fund_activity_qris_media
  before insert or update of payment_config_override, deleted_at on public.fund_activities
  for each row execute function public.validate_fund_activity_qris();

update public.fund_activities activity
set payment_config_override = jsonb_set(
  activity.payment_config_override,
  '{qris_media_id}',
  to_jsonb(public.try_uuid(activity.payment_config_override ->> 'qris_media_id')::text),
  true
)
where public.try_uuid(activity.payment_config_override ->> 'qris_media_id') is not null
  and activity.payment_config_override ->> 'qris_media_id'
      is distinct from public.try_uuid(activity.payment_config_override ->> 'qris_media_id')::text;

create or replace function public.media_reference_count(p_media_id uuid)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select (
    (select count(*) from public.gallery_album_items item where item.media_id = p_media_id and item.deleted_at is null)
    + (select count(*) from public.gallery_albums album where album.cover_media_id = p_media_id and album.deleted_at is null)
    + (select count(*) from public.history_timeline history where history.media_id = p_media_id and history.deleted_at is null)
    + (select count(*) from public.announcements announcement where announcement.attachment_media_id = p_media_id and announcement.deleted_at is null)
    + (select count(*) from public.aspirations aspiration where aspiration.attachment_media_id = p_media_id and aspiration.deleted_at is null)
    + (select count(*) from public.fund_transactions tx where tx.receipt_media_id = p_media_id and tx.deleted_at is null)
    + (select count(*) from public.fund_activities activity
       where activity.deleted_at is null
         and public.try_uuid(activity.payment_config_override ->> 'qris_media_id') = p_media_id)
    + (select count(*) from public.system_settings settings where settings.logo_media_id = p_media_id or settings.default_qris_media_id = p_media_id)
  )::integer;
$$;

revoke all on function public.media_reference_count(uuid) from public, anon, authenticated;

create or replace function public.is_media_publicly_referenced(p_media_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (
    select 1
    from public.gallery_album_items item
    join public.gallery_albums album on album.id = item.album_id
    where item.media_id = p_media_id
      and item.deleted_at is null
      and album.deleted_at is null
      and album.visibility = 'public'
  ) or exists (
    select 1
    from public.gallery_albums album
    where album.cover_media_id = p_media_id
      and album.deleted_at is null
      and album.visibility = 'public'
  ) or exists (
    select 1
    from public.history_timeline history
    where history.media_id = p_media_id
      and history.deleted_at is null
      and history.is_public
  ) or exists (
    select 1
    from public.announcements announcement
    where announcement.attachment_media_id = p_media_id
      and announcement.deleted_at is null
      and announcement.is_published
      and coalesce(announcement.publish_from, announcement.published_at) <= now()
  ) or exists (
    select 1
    from public.fund_activities activity
    where activity.deleted_at is null
      and activity.is_public
      and public.try_uuid(activity.payment_config_override ->> 'qris_media_id') = p_media_id
  ) or exists (
    select 1
    from public.fund_transactions transaction
    join public.fund_activities activity on activity.id = transaction.fund_activity_id
    where transaction.receipt_media_id = p_media_id
      and transaction.deleted_at is null
      and transaction.is_receipt_public
      and activity.deleted_at is null
      and activity.is_public
  ) or exists (
    select 1
    from public.aspirations aspiration
    where aspiration.attachment_media_id = p_media_id
      and aspiration.deleted_at is null
      and aspiration.is_public
  );
$$;

revoke all on function public.is_media_publicly_referenced(uuid) from public, anon, authenticated;

alter table public.media
  add column if not exists permanent_delete_token_hash text,
  add column if not exists permanent_delete_prepared_at timestamptz,
  add column if not exists permanent_delete_prepared_by uuid;

alter table public.media
  drop constraint if exists media_permanent_delete_preparation_valid;

alter table public.media
  add constraint media_permanent_delete_preparation_valid check (
    (
      permanent_delete_token_hash is null
      and permanent_delete_prepared_at is null
      and permanent_delete_prepared_by is null
    ) or (
      permanent_delete_token_hash ~ '^[0-9a-f]{64}$'
      and permanent_delete_prepared_at is not null
      and permanent_delete_prepared_by is not null
      and deleted_at is not null
    )
  );

create unique index if not exists media_permanent_delete_token_unique_idx
  on public.media (permanent_delete_token_hash)
  where permanent_delete_token_hash is not null;

create or replace function public.media_object_paths(
  p_storage_path text,
  p_variant_paths jsonb
)
returns text[]
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(array_agg(distinct object_path order by object_path), array[]::text[])
  from (
    select nullif(btrim(p_storage_path), '') as object_path
    union all
    select nullif(btrim(variant.value), '')
    from jsonb_each_text(coalesce(p_variant_paths, '{}'::jsonb)) variant
  ) paths
  where object_path is not null;
$$;

revoke all on function public.media_object_paths(text, jsonb) from public, anon, authenticated;

create or replace function public.media_has_any_reference(p_media_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (select 1 from public.fund_transactions item where item.receipt_media_id = p_media_id)
    or exists (select 1 from public.aspirations item where item.attachment_media_id = p_media_id)
    or exists (select 1 from public.announcements item where item.attachment_media_id = p_media_id)
    or exists (select 1 from public.gallery_albums item where item.cover_media_id = p_media_id)
    or exists (select 1 from public.gallery_album_items item where item.media_id = p_media_id)
    or exists (select 1 from public.history_timeline item where item.media_id = p_media_id)
    or exists (
      select 1 from public.system_settings item
      where item.logo_media_id = p_media_id
         or item.default_qris_media_id = p_media_id
    )
    or exists (
      select 1 from public.fund_activities item
      where public.try_uuid(item.payment_config_override ->> 'qris_media_id') = p_media_id
    );
$$;

revoke all on function public.media_has_any_reference(uuid) from public, anon, authenticated;

create or replace function public.assert_permanent_delete_controls(p_confirmation text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  maintenance_enabled boolean;
begin
  if not public.is_superadmin() then
    raise exception 'Hapus permanen hanya tersedia untuk Superadmin aktif.' using errcode = '42501';
  end if;

  select true
    into maintenance_enabled
  from public.system_settings settings
  where settings.singleton
    and settings.maintenance_mode
  for share;

  if not coalesce(maintenance_enabled, false) then
    raise exception 'Aktifkan maintenance mode sebelum melakukan hapus permanen.' using errcode = '55000';
  end if;

  if p_confirmation is distinct from 'HAPUS PERMANEN' then
    raise exception 'Frasa konfirmasi hapus permanen tidak sesuai.' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.assert_permanent_delete_controls(text) from public, anon, authenticated;

create or replace function public.can_delete_prepared_media_object(
  p_bucket_id text,
  p_object_name text
)
returns boolean
language plpgsql
volatile
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  selected_media_id uuid;
  maintenance_enabled boolean;
begin
  if not public.is_superadmin() then
    return false;
  end if;

  select true
    into maintenance_enabled
  from public.system_settings settings
  where settings.singleton and settings.maintenance_mode
  for share;

  if not coalesce(maintenance_enabled, false) then
    return false;
  end if;

  select media.id
    into selected_media_id
  from public.media media
  where media.storage_bucket = p_bucket_id
    and media.deleted_at is not null
    and media.permanent_delete_prepared_by = auth.uid()
    and media.permanent_delete_prepared_at >= now() - interval '15 minutes'
    and p_object_name = any(public.media_object_paths(media.storage_path, media.variant_paths))
    and not public.media_has_any_reference(media.id)
  for update;

  return selected_media_id is not null;
end;
$$;

revoke all on function public.can_delete_prepared_media_object(text, text) from public, anon, authenticated;

create or replace function public.can_delete_media_storage_object(
  p_bucket_id text,
  p_object_name text,
  p_owner_id text,
  p_created_at timestamptz
)
returns boolean
language sql
volatile
security definer
set search_path = public, storage, pg_temp
set row_security = off
as $$
  select public.can_delete_prepared_media_object(p_bucket_id, p_object_name)
    or (
      not public.is_registered_media_object(p_bucket_id, p_object_name)
      and (
        public.is_superadmin()
        or (
          p_owner_id = auth.uid()::text
          and p_created_at >= now() - interval '2 hours'
          and public.media_source_permission((storage.foldername(p_object_name))[2], 'manage')
        )
      )
    );
$$;

revoke all on function public.can_delete_media_storage_object(text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.can_delete_media_storage_object(text, text, text, timestamptz) to authenticated;

drop policy if exists dconnect_media_delete on storage.objects;
create policy dconnect_media_delete
  on storage.objects for delete to authenticated
  using (
    public.can_delete_media_storage_object(bucket_id, name, owner_id, created_at)
  );

create or replace function public.prepare_permanent_delete_media(
  p_entity_id uuid,
  p_confirmation text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  selected_media public.media%rowtype;
  cleanup_token text;
  object_paths text[];
begin
  perform public.assert_permanent_delete_controls(p_confirmation);

  select *
    into selected_media
  from public.media media
  where media.id = p_entity_id
    and media.deleted_at is not null
  for update;

  if selected_media.id is null then
    raise exception 'Data Trash tidak ditemukan.' using errcode = 'P0002';
  end if;

  if public.media_has_any_reference(p_entity_id) then
    raise exception 'Media masih direferensikan data lain, termasuk data di Trash. Lepaskan seluruh referensi sebelum hapus permanen.' using errcode = '55000';
  end if;

  cleanup_token := encode(gen_random_bytes(32), 'hex');
  object_paths := public.media_object_paths(selected_media.storage_path, selected_media.variant_paths);

  if cardinality(object_paths) = 0 then
    raise exception 'Daftar object Storage media tidak valid.' using errcode = '22023';
  end if;

  update public.media
  set permanent_delete_token_hash = encode(digest(cleanup_token, 'sha256'), 'hex'),
      permanent_delete_prepared_at = now(),
      permanent_delete_prepared_by = auth.uid()
  where id = p_entity_id;

  return jsonb_build_object(
    'cleanup_token', cleanup_token,
    'storage_bucket', selected_media.storage_bucket,
    'storage_paths', to_jsonb(object_paths),
    'expires_at', now() + interval '15 minutes'
  );
end;
$$;

revoke all on function public.prepare_permanent_delete_media(uuid, text) from public, anon, authenticated;
grant execute on function public.prepare_permanent_delete_media(uuid, text) to authenticated;

create or replace function public.finalize_permanent_delete_media(
  p_entity_id uuid,
  p_cleanup_token text,
  p_confirmation text
)
returns jsonb
language plpgsql
security definer
set search_path = public, storage, extensions, pg_temp
set row_security = off
as $$
declare
  selected_media public.media%rowtype;
  deleted_row jsonb;
  object_paths text[];
begin
  perform public.assert_permanent_delete_controls(p_confirmation);

  select *
    into selected_media
  from public.media media
  where media.id = p_entity_id
    and media.deleted_at is not null
  for update;

  if selected_media.id is null then
    raise exception 'Data Trash tidak ditemukan.' using errcode = 'P0002';
  end if;

  if selected_media.permanent_delete_prepared_by is distinct from auth.uid()
     or selected_media.permanent_delete_prepared_at < now() - interval '15 minutes'
     or selected_media.permanent_delete_token_hash is distinct from
        encode(digest(coalesce(p_cleanup_token, ''), 'sha256'), 'hex') then
    raise exception 'Sesi pembersihan Storage tidak valid atau sudah kedaluwarsa.' using errcode = '42501';
  end if;

  if public.media_has_any_reference(p_entity_id) then
    raise exception 'Media kembali direferensikan data lain. Hapus referensi sebelum melanjutkan.' using errcode = '55000';
  end if;

  object_paths := public.media_object_paths(selected_media.storage_path, selected_media.variant_paths);
  if exists (
    select 1
    from storage.objects object
    where object.bucket_id = selected_media.storage_bucket
      and object.name = any(object_paths)
  ) then
    raise exception 'Pembersihan file Storage belum selesai. Row media tidak dihapus.' using errcode = '55000';
  end if;

  delete from public.media media
  where media.id = p_entity_id
    and media.deleted_at is not null
  returning to_jsonb(media) into deleted_row;

  if deleted_row is null then
    raise exception 'Data Trash tidak ditemukan.' using errcode = 'P0002';
  end if;

  return deleted_row;
end;
$$;

revoke all on function public.finalize_permanent_delete_media(uuid, text, text) from public, anon, authenticated;
grant execute on function public.finalize_permanent_delete_media(uuid, text, text) to authenticated;

create or replace function public.lock_active_trash_parent(
  p_table_name text,
  p_entity_id uuid,
  p_error_message text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  allowed_tables constant text[] := array[
    'media', 'houses', 'dues_categories', 'fund_activities',
    'agendas', 'gallery_albums'
  ];
  parent_found boolean;
begin
  if p_entity_id is null then
    return;
  end if;

  if p_table_name is null or not (p_table_name = any(allowed_tables)) then
    raise exception 'Jenis parent Trash tidak didukung.' using errcode = '22023';
  end if;

  execute format(
    'select true from public.%I parent where parent.id = $1 and parent.deleted_at is null for share',
    p_table_name
  ) into parent_found using p_entity_id;

  if not coalesce(parent_found, false) then
    raise exception '%', p_error_message using errcode = '23503';
  end if;
end;
$$;

revoke all on function public.lock_active_trash_parent(text, uuid, text) from public, anon, authenticated;

-- Every active media reference takes a row lock at the table boundary. This
-- closes the check/insert race with soft_delete_media_asset even when an older
-- save RPC performs its own validation without a locking clause.
create or replace function public.lock_active_media_reference_before_write()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  media_ids uuid[] := array[]::uuid[];
  media_id uuid;
  new_row jsonb;
begin
  new_row := to_jsonb(new);

  if tg_table_name = 'system_settings' then
    media_ids := array[
      public.try_uuid(new_row ->> 'logo_media_id'),
      public.try_uuid(new_row ->> 'default_qris_media_id')
    ];
  else
    if nullif(new_row ->> 'deleted_at', '') is not null then
      return new;
    end if;

    case tg_table_name
      when 'fund_transactions' then media_ids := array[public.try_uuid(new_row ->> 'receipt_media_id')];
      when 'aspirations' then media_ids := array[public.try_uuid(new_row ->> 'attachment_media_id')];
      when 'announcements' then media_ids := array[public.try_uuid(new_row ->> 'attachment_media_id')];
      when 'gallery_albums' then media_ids := array[public.try_uuid(new_row ->> 'cover_media_id')];
      when 'gallery_album_items' then media_ids := array[public.try_uuid(new_row ->> 'media_id')];
      when 'history_timeline' then media_ids := array[public.try_uuid(new_row ->> 'media_id')];
      else
        raise exception 'Tabel referensi media tidak didukung.' using errcode = '22023';
    end case;
  end if;

  foreach media_id in array media_ids loop
    if media_id is not null then
      perform public.lock_active_trash_parent(
        'media', media_id,
        'Media referensi tidak tersedia atau sedang berada di Trash.'
      );
    end if;
  end loop;

  return new;
end;
$$;

revoke all on function public.lock_active_media_reference_before_write() from public, anon, authenticated;

drop trigger if exists lock_active_media_reference_before_write on public.fund_transactions;
create trigger lock_active_media_reference_before_write
  before insert or update of receipt_media_id, deleted_at on public.fund_transactions
  for each row execute function public.lock_active_media_reference_before_write();

drop trigger if exists lock_active_media_reference_before_write on public.aspirations;
create trigger lock_active_media_reference_before_write
  before insert or update of attachment_media_id, deleted_at on public.aspirations
  for each row execute function public.lock_active_media_reference_before_write();

drop trigger if exists lock_active_media_reference_before_write on public.announcements;
create trigger lock_active_media_reference_before_write
  before insert or update of attachment_media_id, deleted_at on public.announcements
  for each row execute function public.lock_active_media_reference_before_write();

drop trigger if exists lock_active_media_reference_before_write on public.gallery_albums;
create trigger lock_active_media_reference_before_write
  before insert or update of cover_media_id, deleted_at on public.gallery_albums
  for each row execute function public.lock_active_media_reference_before_write();

drop trigger if exists lock_active_media_reference_before_write on public.gallery_album_items;
create trigger lock_active_media_reference_before_write
  before insert or update of media_id, deleted_at on public.gallery_album_items
  for each row execute function public.lock_active_media_reference_before_write();

drop trigger if exists lock_active_media_reference_before_write on public.history_timeline;
create trigger lock_active_media_reference_before_write
  before insert or update of media_id, deleted_at on public.history_timeline
  for each row execute function public.lock_active_media_reference_before_write();

drop trigger if exists lock_active_media_reference_before_write on public.system_settings;
create trigger lock_active_media_reference_before_write
  before insert or update of logo_media_id, default_qris_media_id on public.system_settings
  for each row execute function public.lock_active_media_reference_before_write();

-- Match the parent-before-child lock order used by save and restore paths.
-- The previous child-first implementation could race an item restore and
-- leave an active child underneath a soft-deleted album.
create or replace function public.soft_delete_gallery_album(p_album_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  deleted_timestamp timestamptz := now();
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('gallery.manage') then
    raise exception 'Hak akses menghapus album tidak tersedia.' using errcode = '42501';
  end if;

  perform 1
  from public.gallery_albums album
  where album.id = p_album_id
    and album.deleted_at is null
  for update;

  if not found then
    raise exception 'Album tidak ditemukan.' using errcode = 'P0002';
  end if;

  update public.gallery_album_items item
  set deleted_at = deleted_timestamp,
      deleted_by = auth.uid()
  where item.album_id = p_album_id
    and item.deleted_at is null;

  update public.gallery_albums album
  set deleted_at = deleted_timestamp,
      deleted_by = auth.uid()
  where album.id = p_album_id
    and album.deleted_at is null;
end;
$$;

revoke all on function public.soft_delete_gallery_album(uuid) from public, anon, authenticated;
grant execute on function public.soft_delete_gallery_album(uuid) to authenticated;

create or replace function public.restore_trash_item(
  p_table_name text,
  p_entity_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, storage, pg_temp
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
  target_row jsonb;
  restored_row jsonb;
  target_deleted_at timestamptz;
  target_deleted_by uuid;
  parent_id uuid;
  qris_id uuid;
  child_media_id uuid;
  object_paths text[];
  effective_active_households integer;
  effective_album_items integer;
  album_max_photos integer;
  active_album_items integer;
  hierarchy_parent_id uuid;
begin
  if not public.is_superadmin() then
    raise exception 'Hak akses restore Trash hanya tersedia untuk Superadmin.' using errcode = '42501';
  end if;

  if p_table_name is null or not (p_table_name = any(allowed_tables)) then
    raise exception 'Jenis data Trash tidak didukung.' using errcode = '22023';
  end if;

  -- Parent and child restore paths otherwise take row locks in opposite order.
  -- One hierarchy-scoped transaction lock keeps those cascades deadlock-free.
  if p_table_name = 'houses' then
    perform pg_advisory_xact_lock(hashtextextended('trash-house:' || p_entity_id::text, 0));
  elsif p_table_name = 'resident_households' then
    select child.house_id
      into hierarchy_parent_id
    from public.resident_households child
    where child.id = p_entity_id
      and child.deleted_at is not null;
    if hierarchy_parent_id is not null then
      perform pg_advisory_xact_lock(hashtextextended('trash-house:' || hierarchy_parent_id::text, 0));
    end if;
  elsif p_table_name = 'gallery_albums' then
    perform pg_advisory_xact_lock(hashtextextended('trash-album:' || p_entity_id::text, 0));
  elsif p_table_name = 'gallery_album_items' then
    select child.album_id
      into hierarchy_parent_id
    from public.gallery_album_items child
    where child.id = p_entity_id
      and child.deleted_at is not null;
    if hierarchy_parent_id is not null then
      perform pg_advisory_xact_lock(hashtextextended('trash-album:' || hierarchy_parent_id::text, 0));
    end if;
  end if;

  -- Cascading parent mutations lock parent then children. Child restore follows
  -- the same order so it cannot deadlock with save/soft-delete parent flows.
  if p_table_name = 'resident_households' and hierarchy_parent_id is not null then
    perform public.lock_active_trash_parent(
      'houses', hierarchy_parent_id,
      'Pulihkan rumah induk sebelum memulihkan data penghuni.'
    );
  elsif p_table_name = 'gallery_album_items' and hierarchy_parent_id is not null then
    select parent.max_photos
      into album_max_photos
    from public.gallery_albums parent
    where parent.id = hierarchy_parent_id
      and parent.deleted_at is null
    for update;

    if not found then
      raise exception 'Pulihkan album induk sebelum memulihkan item galeri.' using errcode = '23503';
    end if;
  end if;

  execute format(
    'select to_jsonb(target) from public.%I target where target.id = $1 and target.deleted_at is not null for update',
    p_table_name
  ) into target_row using p_entity_id;

  if target_row is null then
    raise exception 'Data Trash tidak ditemukan.' using errcode = 'P0002';
  end if;

  if p_table_name = 'resident_households'
     and hierarchy_parent_id is distinct from (target_row ->> 'house_id')::uuid then
    raise exception 'Parent data penghuni berubah selama proses restore. Coba ulangi.' using errcode = '40001';
  elsif p_table_name = 'gallery_album_items'
     and hierarchy_parent_id is distinct from (target_row ->> 'album_id')::uuid then
    raise exception 'Parent item galeri berubah selama proses restore. Coba ulangi.' using errcode = '40001';
  end if;

  target_deleted_at := (target_row ->> 'deleted_at')::timestamptz;
  target_deleted_by := nullif(target_row ->> 'deleted_by', '')::uuid;

  if p_table_name = 'media' then
    if nullif(target_row ->> 'permanent_delete_prepared_at', '') is not null
       and (target_row ->> 'permanent_delete_prepared_at')::timestamptz >= now() - interval '15 minutes' then
      raise exception 'Media sedang dalam proses pembersihan Storage dan belum dapat dipulihkan.' using errcode = '55000';
    end if;

    object_paths := public.media_object_paths(
      target_row ->> 'storage_path',
      target_row -> 'variant_paths'
    );
    if cardinality(object_paths) = 0 or exists (
      select 1
      from unnest(object_paths) path
      where not exists (
        select 1 from storage.objects object
        where object.bucket_id = target_row ->> 'storage_bucket'
          and object.name = path
      )
    ) then
      raise exception 'Media tidak dapat dipulihkan karena file Storage tidak lengkap.' using errcode = '55000';
    end if;
  elsif p_table_name = 'resident_households' then
    if coalesce((target_row ->> 'is_active')::boolean, false) and not exists (
      select 1
      from public.houses parent
      where parent.id = (target_row ->> 'house_id')::uuid
        and parent.deleted_at is null
        and parent.status in ('occupied', 'rented')
    ) then
      raise exception 'Household aktif hanya dapat dipulihkan ke rumah dihuni atau disewakan.' using errcode = '23514';
    end if;
  elsif p_table_name = 'dues_period_rates' then
    perform public.lock_active_trash_parent(
      'dues_categories', (target_row ->> 'category_id')::uuid,
      'Pulihkan kategori iuran sebelum memulihkan tarif periode.'
    );
  elsif p_table_name = 'dues_payments' then
    perform public.lock_active_trash_parent(
      'houses', (target_row ->> 'house_id')::uuid,
      'Pulihkan rumah induk sebelum memulihkan pembayaran iuran.'
    );
    perform public.lock_active_trash_parent(
      'dues_categories', (target_row ->> 'category_id')::uuid,
      'Pulihkan kategori iuran sebelum memulihkan pembayaran.'
    );
  elsif p_table_name = 'fund_activities' then
    if nullif(btrim(coalesce(target_row -> 'payment_config_override' ->> 'qris_media_id', '')), '') is not null then
      qris_id := public.try_uuid(target_row -> 'payment_config_override' ->> 'qris_media_id');
      if qris_id is null then
        raise exception 'Referensi QRIS kegiatan di Trash tidak valid.' using errcode = '22023';
      end if;
      perform public.lock_active_trash_parent(
        'media', qris_id,
        'Pulihkan media QRIS sebelum memulihkan dana kegiatan.'
      );
    end if;
  elsif p_table_name = 'fund_transactions' then
    perform public.lock_active_trash_parent(
      'fund_activities', (target_row ->> 'fund_activity_id')::uuid,
      'Pulihkan dana kegiatan induk sebelum memulihkan transaksi.'
    );
    if nullif(target_row ->> 'receipt_media_id', '') is not null then
      perform public.lock_active_trash_parent(
        'media', (target_row ->> 'receipt_media_id')::uuid,
        'Pulihkan media bukti sebelum memulihkan transaksi.'
      );
    end if;
  elsif p_table_name = 'agendas' then
    parent_id := nullif(target_row ->> 'recurrence_parent_id', '')::uuid;
    if parent_id is not null then
      perform public.lock_active_trash_parent(
        'agendas', parent_id,
        'Pulihkan agenda seri induk sebelum memulihkan agenda ini.'
      );
    end if;
  elsif p_table_name = 'agenda_minutes' then
    perform public.lock_active_trash_parent(
      'agendas', (target_row ->> 'agenda_id')::uuid,
      'Pulihkan agenda induk sebelum memulihkan notulen.'
    );
  elsif p_table_name = 'attendance_records' then
    perform public.lock_active_trash_parent(
      'agendas', (target_row ->> 'agenda_id')::uuid,
      'Pulihkan agenda induk sebelum memulihkan absensi.'
    );
    perform public.lock_active_trash_parent(
      'houses', (target_row ->> 'house_id')::uuid,
      'Pulihkan rumah induk sebelum memulihkan absensi.'
    );
  elsif p_table_name in ('aspirations', 'announcements') then
    if nullif(target_row ->> 'attachment_media_id', '') is not null then
      perform public.lock_active_trash_parent(
        'media', (target_row ->> 'attachment_media_id')::uuid,
        'Pulihkan media lampiran sebelum memulihkan data ini.'
      );
    end if;
  elsif p_table_name = 'gallery_albums' then
    if nullif(target_row ->> 'agenda_id', '') is not null then
      perform public.lock_active_trash_parent(
        'agendas', (target_row ->> 'agenda_id')::uuid,
        'Pulihkan agenda induk sebelum memulihkan album.'
      );
    end if;
    perform 1
    from public.gallery_album_items child
    where child.album_id = p_entity_id
    for update;

    for child_media_id in
      select media_reference.media_id
      from (
        select nullif(target_row ->> 'cover_media_id', '')::uuid as media_id
        union
        select child.media_id
        from public.gallery_album_items child
        where child.album_id = p_entity_id
          and (
            child.deleted_at is null
            or (
              child.deleted_at = target_deleted_at
              and child.deleted_by is not distinct from target_deleted_by
            )
          )
      ) media_reference
      where media_reference.media_id is not null
      order by media_reference.media_id
    loop
      perform public.lock_active_trash_parent(
        'media', child_media_id,
        'Pulihkan seluruh media album sebelum memulihkan album dan itemnya.'
      );
    end loop;

    select count(*)::integer
      into effective_album_items
    from public.gallery_album_items child
    where child.album_id = p_entity_id
      and (
        child.deleted_at is null
        or (
          child.deleted_at = target_deleted_at
          and child.deleted_by is not distinct from target_deleted_by
        )
      );

    if target_row ->> 'visibility' = 'public' and effective_album_items = 0 then
      raise exception 'Album publik harus memiliki minimal satu foto aktif saat dipulihkan.' using errcode = '23514';
    end if;

    if nullif(target_row ->> 'max_photos', '') is not null
       and effective_album_items > (target_row ->> 'max_photos')::integer then
      raise exception 'Jumlah foto aktif melebihi batas album yang dipulihkan.' using errcode = '23514';
    end if;

    if nullif(target_row ->> 'cover_media_id', '') is not null and not exists (
      select 1
      from public.gallery_album_items child
      where child.album_id = p_entity_id
        and child.media_id = (target_row ->> 'cover_media_id')::uuid
        and (
          child.deleted_at is null
          or (
            child.deleted_at = target_deleted_at
            and child.deleted_by is not distinct from target_deleted_by
          )
        )
    ) then
      raise exception 'Cover album harus menjadi bagian dari foto aktif yang dipulihkan.' using errcode = '23514';
    end if;

    if target_row ->> 'visibility' = 'public'
       and nullif(target_row ->> 'cover_media_id', '') is null then
      raise exception 'Album publik harus memiliki cover aktif saat dipulihkan.' using errcode = '23514';
    end if;
  elsif p_table_name = 'gallery_album_items' then
    select count(*)::integer
      into active_album_items
    from public.gallery_album_items sibling
    where sibling.album_id = (target_row ->> 'album_id')::uuid
      and sibling.deleted_at is null;

    if album_max_photos is not null and active_album_items + 1 > album_max_photos then
      raise exception 'Item galeri tidak dapat dipulihkan karena melebihi batas foto album.' using errcode = '23514';
    end if;

    perform public.lock_active_trash_parent(
      'media', (target_row ->> 'media_id')::uuid,
      'Pulihkan media sebelum memulihkan item galeri.'
    );
  elsif p_table_name = 'history_timeline' and nullif(target_row ->> 'media_id', '') is not null then
    perform public.lock_active_trash_parent(
      'media', (target_row ->> 'media_id')::uuid,
      'Pulihkan media sebelum memulihkan sejarah.'
    );
  end if;

  if p_table_name = 'houses' then
    perform 1
    from public.resident_households child
    where child.house_id = p_entity_id
    for update;

    select count(*)::integer
      into effective_active_households
    from public.resident_households child
    where child.house_id = p_entity_id
      and child.is_active
      and (
        child.deleted_at is null
        or (
          child.deleted_at = target_deleted_at
          and child.deleted_by is not distinct from target_deleted_by
        )
      );

    if (target_row ->> 'status') in ('occupied', 'rented')
       and effective_active_households <> 1 then
      raise exception 'Rumah dihuni atau disewakan harus memiliki tepat satu household aktif saat dipulihkan.' using errcode = '23514';
    elsif (target_row ->> 'status') in ('vacant', 'inactive')
       and effective_active_households <> 0 then
      raise exception 'Rumah kosong atau nonaktif tidak boleh memiliki household aktif saat dipulihkan.' using errcode = '23514';
    end if;
  end if;

  if p_table_name = 'media' then
    update public.media target
    set deleted_at = null,
        permanent_delete_token_hash = null,
        permanent_delete_prepared_at = null,
        permanent_delete_prepared_by = null
    where target.id = p_entity_id
      and target.deleted_at is not null
    returning to_jsonb(target) into restored_row;
  else
    execute format(
      'update public.%I as target set deleted_at = null where target.id = $1 and target.deleted_at is not null returning to_jsonb(target)',
      p_table_name
    ) into restored_row using p_entity_id;
  end if;

  if p_table_name = 'houses' then
    update public.resident_households child
    set deleted_at = null
    where child.house_id = p_entity_id
      and child.deleted_at = target_deleted_at
      and child.deleted_by is not distinct from target_deleted_by;
  elsif p_table_name = 'gallery_albums' then
    update public.gallery_album_items child
    set deleted_at = null
    where child.album_id = p_entity_id
      and child.deleted_at = target_deleted_at
      and child.deleted_by is not distinct from target_deleted_by;
  end if;

  return restored_row;
end;
$$;

revoke all on function public.restore_trash_item(text, uuid) from public, anon, authenticated;
grant execute on function public.restore_trash_item(text, uuid) to authenticated;

create or replace function public.permanently_delete_trash_item(
  p_table_name text,
  p_entity_id uuid,
  p_confirmation text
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
  target_row jsonb;
  deleted_row jsonb;
begin
  perform public.assert_permanent_delete_controls(p_confirmation);

  if p_table_name is null or not (p_table_name = any(allowed_tables)) then
    raise exception 'Jenis data Trash tidak didukung.' using errcode = '22023';
  end if;

  execute format(
    'select to_jsonb(target) from public.%I target where target.id = $1 and target.deleted_at is not null for update',
    p_table_name
  ) into target_row using p_entity_id;

  if target_row is null then
    raise exception 'Data Trash tidak ditemukan.' using errcode = 'P0002';
  end if;

  if p_table_name = 'media' then
    raise exception 'Hapus permanen media wajib melalui prepare, pembersihan Storage, lalu finalize.' using errcode = '55000';
  end if;

  if p_table_name = 'agendas' and (
    exists (select 1 from public.agendas child where child.recurrence_parent_id = p_entity_id)
    or exists (select 1 from public.gallery_albums album where album.agenda_id = p_entity_id)
  ) then
    raise exception 'Agenda masih direferensikan agenda berulang atau album galeri, termasuk data di Trash.' using errcode = '23503';
  end if;

  execute format(
    'delete from public.%I as target where target.id = $1 and target.deleted_at is not null returning to_jsonb(target)',
    p_table_name
  ) into deleted_row using p_entity_id;

  if deleted_row is null then
    raise exception 'Data Trash tidak ditemukan.' using errcode = 'P0002';
  end if;

  return deleted_row;
exception
  when foreign_key_violation then
    raise exception 'Data masih memiliki dependensi. Hapus atau pindahkan data terkait lebih dahulu.' using errcode = '23503';
end;
$$;

revoke all on function public.permanently_delete_trash_item(text, uuid, text) from public, anon, authenticated;
grant execute on function public.permanently_delete_trash_item(text, uuid, text) to authenticated;

notify pgrst, 'reload schema';

commit;
