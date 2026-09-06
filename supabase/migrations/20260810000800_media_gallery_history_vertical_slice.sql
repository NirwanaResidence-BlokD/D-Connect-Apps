begin;

-- Preserve the original upload facts while keeping only optimized WebP objects.
alter table public.media
  add column if not exists original_filename text,
  add column if not exists source_file_size bigint;

alter table public.media
  drop constraint if exists media_source_file_size_valid;
alter table public.media
  add constraint media_source_file_size_valid
  check (source_file_size is null or (source_file_size > 0 and source_file_size <= 10485760));

alter table public.media
  drop constraint if exists media_original_filename_valid;
alter table public.media
  add constraint media_original_filename_valid
  check (original_filename is null or char_length(btrim(original_filename)) between 1 and 255);

create index if not exists media_uploaded_at_live_idx
  on public.media (uploaded_at desc)
  where deleted_at is null;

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
    when 'homepage' then public.has_permission('homepage.manage') or public.has_permission('media.manage')
    when 'settings' then public.has_permission('settings.manage') or public.has_permission('media.manage')
    when 'system' then public.has_permission('settings.manage') or public.has_permission('media.manage')
    when 'system_assets' then public.has_permission('settings.manage') or public.has_permission('media.manage')
    when 'media' then public.has_permission('media.manage')
    else false
  end;
$$;

revoke all on function public.media_source_permission(text, text) from public;
grant execute on function public.media_source_permission(text, text) to authenticated;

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
      and (announcement.publish_until is null or announcement.publish_until >= now())
  ) or exists (
    select 1
    from public.fund_transactions tx
    join public.fund_activities activity on activity.id = tx.fund_activity_id
    where tx.receipt_media_id = p_media_id
      and tx.deleted_at is null
      and tx.is_receipt_public
      and activity.deleted_at is null
      and activity.is_public
  );
$$;

revoke all on function public.is_media_publicly_referenced(uuid) from public;
grant execute on function public.is_media_publicly_referenced(uuid) to anon, authenticated;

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
    + (select count(*) from public.system_settings settings where settings.logo_media_id = p_media_id or settings.default_qris_media_id = p_media_id)
  )::integer;
$$;

revoke all on function public.media_reference_count(uuid) from public;

create or replace function public.is_registered_media_object(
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
      and (
        media.storage_path = p_object_name
        or exists (
          select 1
          from jsonb_each_text(media.variant_paths) variant
          where variant.value = p_object_name
        )
      )
  );
$$;

revoke all on function public.is_registered_media_object(text, text) from public;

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
      and media.deleted_at is null
      and (
        media.storage_path = p_object_name
        or exists (
          select 1
          from jsonb_each_text(media.variant_paths) variant
          where variant.value = p_object_name
        )
      )
      and (
        media.is_public
        or public.is_media_publicly_referenced(media.id)
        or (
          public.is_active_account()
          and (
            public.has_permission('media.view')
            or public.has_permission('media.manage')
            or (lower(media.source_module) in ('fund', 'funds', 'fund_activity', 'fund_transaction') and public.has_permission('funds.view'))
            or (lower(media.source_module) in ('aspiration', 'aspirations') and public.has_permission('aspiration.view'))
            or (lower(media.source_module) in ('announcement', 'announcements') and public.has_permission('announcements.view'))
            or (lower(media.source_module) in ('gallery', 'gallery_album') and (public.has_permission('gallery.view') or public.has_permission('gallery.manage')))
            or (lower(media.source_module) in ('history', 'timeline') and public.has_permission('history.manage'))
            or (lower(media.source_module) in ('settings', 'system', 'system_assets', 'homepage') and (public.has_permission('settings.manage') or public.has_permission('homepage.manage')))
          )
        )
      )
  );
$$;

revoke all on function public.can_read_media_object(text, text) from public;
grant execute on function public.can_read_media_object(text, text) to anon, authenticated;

-- Every upload lives under user-id/module/asset-id/variant.webp. This keeps
-- upload rollback scoped to the current user and prevents path collisions.
drop policy if exists dconnect_media_insert on storage.objects;
create policy dconnect_media_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('dconnect-public', 'dconnect-private', 'dconnect-system')
    and (storage.foldername(name))[1] = auth.uid()::text
    and array_length(storage.foldername(name), 1) = 3
    and lower(storage.extension(name)) = 'webp'
    and (
      (
        bucket_id in ('dconnect-public', 'dconnect-private')
        and public.media_source_permission((storage.foldername(name))[2], 'manage')
      )
      or (
        bucket_id = 'dconnect-system'
        and (storage.foldername(name))[2] in ('settings', 'system', 'system_assets', 'homepage')
        and (public.has_permission('settings.manage') or public.has_permission('homepage.manage'))
      )
    )
  );

drop policy if exists dconnect_media_update on storage.objects;
create policy dconnect_media_update
  on storage.objects for update to authenticated
  using (
    owner_id = auth.uid()::text
    and not public.is_registered_media_object(bucket_id, name)
    and public.media_source_permission((storage.foldername(name))[2], 'manage')
  )
  with check (
    owner_id = auth.uid()::text
    and not public.is_registered_media_object(bucket_id, name)
    and public.media_source_permission((storage.foldername(name))[2], 'manage')
  );

drop policy if exists dconnect_media_delete on storage.objects;
create policy dconnect_media_delete
  on storage.objects for delete to authenticated
  using (
    not public.is_registered_media_object(bucket_id, name)
    and (
      public.is_superadmin()
      or (
        owner_id = auth.uid()::text
        and created_at >= now() - interval '2 hours'
        and public.media_source_permission((storage.foldername(name))[2], 'manage')
      )
    )
  );

create or replace function public.register_media_asset(
  p_storage_bucket text,
  p_variant_paths jsonb,
  p_width integer,
  p_height integer,
  p_file_size bigint,
  p_source_file_size bigint,
  p_original_filename text,
  p_caption text,
  p_alt_text text,
  p_source_module text,
  p_is_public boolean default false
)
returns public.media
language plpgsql
security definer
set search_path = public, storage, pg_temp
set row_security = off
as $$
declare
  normalized_module text := lower(btrim(coalesce(p_source_module, '')));
  expected_prefix text;
  variant record;
  saved_media public.media%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;
  if not public.media_source_permission(normalized_module, 'manage') then
    raise exception 'Hak akses unggah media untuk modul ini tidak tersedia.' using errcode = '42501';
  end if;
  if p_storage_bucket not in ('dconnect-public', 'dconnect-private', 'dconnect-system') then
    raise exception 'Bucket media tidak didukung.' using errcode = '22023';
  end if;
  if p_storage_bucket = 'dconnect-system'
     and normalized_module not in ('settings', 'system', 'system_assets', 'homepage') then
    raise exception 'Bucket system hanya untuk aset sistem.' using errcode = '22023';
  end if;
  if p_storage_bucket <> 'dconnect-system'
     and normalized_module in ('settings', 'system', 'system_assets') then
    raise exception 'Aset sistem wajib disimpan pada bucket system.' using errcode = '22023';
  end if;
  if p_is_public and p_storage_bucket = 'dconnect-private' then
    raise exception 'Media private tidak dapat ditandai publik.' using errcode = '22023';
  end if;
  if p_is_public and not public.has_permission('media.manage') then
    raise exception 'Publikasi langsung media memerlukan permission Media Library.' using errcode = '42501';
  end if;
  if p_source_file_size is null or p_source_file_size <= 0 or p_source_file_size > 10485760 then
    raise exception 'File sumber maksimal 10 MB.' using errcode = '22023';
  end if;
  if p_file_size is null or p_file_size <= 0 or p_file_size > 10485760 then
    raise exception 'Ukuran full optimized tidak valid.' using errcode = '22023';
  end if;
  if p_width is null or p_height is null or p_width <= 0 or p_height <= 0
     or greatest(p_width, p_height) > 1920 then
    raise exception 'Dimensi full optimized maksimal 1920px pada sisi terpanjang.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_variant_paths) <> 'object'
     or not (p_variant_paths ?& array['thumbnail', 'medium', 'large'])
     or (select count(*) from jsonb_object_keys(p_variant_paths)) <> 3 then
    raise exception 'Variant thumbnail, medium, dan large wajib lengkap.' using errcode = '22023';
  end if;

  expected_prefix := auth.uid()::text || '/' || normalized_module || '/';
  for variant in select key, value from jsonb_each_text(p_variant_paths)
  loop
    if variant.value !~ ('^' || replace(expected_prefix, '-', '\-') || '[0-9a-f-]{36}/(thumbnail|medium|large)\.webp$') then
      raise exception 'Path variant media tidak valid.' using errcode = '22023';
    end if;
    if not exists (
      select 1
      from storage.objects object
      where object.bucket_id = p_storage_bucket
        and object.name = variant.value
        and object.owner_id = auth.uid()::text
    ) then
      raise exception 'Object variant % belum selesai diunggah.', variant.key using errcode = 'P0002';
    end if;
  end loop;
  if split_part(p_variant_paths ->> 'thumbnail', '/', 3) <> split_part(p_variant_paths ->> 'medium', '/', 3)
     or split_part(p_variant_paths ->> 'medium', '/', 3) <> split_part(p_variant_paths ->> 'large', '/', 3) then
    raise exception 'Seluruh variant harus berasal dari satu aset.' using errcode = '22023';
  end if;

  insert into public.media (
    storage_bucket,
    storage_path,
    variant_paths,
    mime_type,
    width,
    height,
    file_size,
    source_file_size,
    original_filename,
    caption,
    alt_text,
    source_module,
    is_public
  ) values (
    p_storage_bucket,
    p_variant_paths ->> 'large',
    p_variant_paths,
    'image/webp',
    p_width,
    p_height,
    p_file_size,
    p_source_file_size,
    left(btrim(p_original_filename), 255),
    nullif(btrim(coalesce(p_caption, '')), ''),
    nullif(btrim(coalesce(p_alt_text, '')), ''),
    normalized_module,
    coalesce(p_is_public, false)
  ) returning * into saved_media;

  return saved_media;
end;
$$;

revoke all on function public.register_media_asset(text, jsonb, integer, integer, bigint, bigint, text, text, text, text, boolean) from public;
grant execute on function public.register_media_asset(text, jsonb, integer, integer, bigint, bigint, text, text, text, text, boolean) to authenticated;

create or replace function public.update_media_metadata(
  p_media_id uuid,
  p_caption text,
  p_alt_text text,
  p_is_public boolean
)
returns public.media
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  current_media public.media%rowtype;
  saved_media public.media%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;
  select * into current_media
  from public.media
  where id = p_media_id and deleted_at is null
  for update;
  if not found then
    raise exception 'Media tidak ditemukan.' using errcode = 'P0002';
  end if;
  if not public.media_source_permission(current_media.source_module, 'manage') then
    raise exception 'Hak akses mengubah media tidak tersedia.' using errcode = '42501';
  end if;
  if coalesce(p_is_public, false) <> current_media.is_public
     and not public.has_permission('media.manage') then
    raise exception 'Perubahan visibilitas langsung memerlukan permission Media Library.' using errcode = '42501';
  end if;
  if coalesce(p_is_public, false) and current_media.storage_bucket = 'dconnect-private' then
    raise exception 'Media private tidak dapat ditandai publik.' using errcode = '22023';
  end if;

  update public.media
  set caption = nullif(btrim(coalesce(p_caption, '')), ''),
      alt_text = nullif(btrim(coalesce(p_alt_text, '')), ''),
      is_public = coalesce(p_is_public, false)
  where id = p_media_id
  returning * into saved_media;
  return saved_media;
end;
$$;

create or replace function public.soft_delete_media_asset(p_media_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  selected_media public.media%rowtype;
  reference_count integer;
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;
  select * into selected_media
  from public.media
  where id = p_media_id and deleted_at is null
  for update;
  if not found then
    raise exception 'Media tidak ditemukan.' using errcode = 'P0002';
  end if;
  if not public.media_source_permission(selected_media.source_module, 'manage')
     or not public.has_permission('media.manage') then
    raise exception 'Hak akses menghapus media tidak tersedia.' using errcode = '42501';
  end if;
  reference_count := public.media_reference_count(p_media_id);
  if reference_count > 0 then
    raise exception 'Media masih digunakan oleh % konten aktif. Lepaskan referensi terlebih dahulu.', reference_count using errcode = '23503';
  end if;

  update public.media
  set deleted_at = now(), deleted_by = auth.uid()
  where id = p_media_id;
end;
$$;

revoke all on function public.update_media_metadata(uuid, text, text, boolean) from public;
revoke all on function public.soft_delete_media_asset(uuid) from public;
grant execute on function public.update_media_metadata(uuid, text, text, boolean) to authenticated;
grant execute on function public.soft_delete_media_asset(uuid) to authenticated;

create or replace function public.list_media_library()
returns table (
  id uuid,
  storage_bucket text,
  storage_path text,
  variant_paths jsonb,
  mime_type text,
  width integer,
  height integer,
  file_size bigint,
  source_file_size bigint,
  original_filename text,
  caption text,
  alt_text text,
  source_module text,
  is_public boolean,
  uploaded_by uuid,
  uploaded_at timestamptz,
  updated_at timestamptz,
  reference_count integer
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null or not public.is_active_account()
     or not (public.has_permission('media.view') or public.has_permission('media.manage')) then
    raise exception 'Hak akses Media Library tidak tersedia.' using errcode = '42501';
  end if;
  return query
  select
    media.id,
    media.storage_bucket,
    media.storage_path,
    media.variant_paths,
    media.mime_type,
    media.width,
    media.height,
    media.file_size,
    media.source_file_size,
    media.original_filename,
    media.caption,
    media.alt_text,
    media.source_module,
    media.is_public,
    media.uploaded_by,
    media.uploaded_at,
    media.updated_at,
    public.media_reference_count(media.id)
  from public.media media
  where media.deleted_at is null
  order by media.uploaded_at desc;
end;
$$;

revoke all on function public.list_media_library() from public;
grant execute on function public.list_media_library() to authenticated;

create or replace function public.list_gallery_agenda_options()
returns table (
  id uuid,
  title text,
  start_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null or not public.is_active_account()
     or not (public.has_permission('gallery.view') or public.has_permission('gallery.manage')) then
    raise exception 'Hak akses Galeri tidak tersedia.' using errcode = '42501';
  end if;
  return query
  select agenda.id, agenda.title, agenda.start_at
  from public.agendas agenda
  where agenda.deleted_at is null
  order by agenda.start_at desc;
end;
$$;

revoke all on function public.list_gallery_agenda_options() from public;
grant execute on function public.list_gallery_agenda_options() to authenticated;

create or replace function public.save_gallery_album(
  p_album_id uuid,
  p_agenda_id uuid,
  p_title text,
  p_slug text,
  p_description text,
  p_visibility text,
  p_max_photos integer,
  p_cover_media_id uuid,
  p_items jsonb
)
returns public.gallery_albums
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  saved_album public.gallery_albums%rowtype;
  selected_album public.gallery_albums%rowtype;
  item_record record;
  item_count integer;
  normalized_slug text := lower(btrim(coalesce(p_slug, '')));
  effective_cover uuid := p_cover_media_id;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('gallery.manage') then
    raise exception 'Hak akses mengelola Galeri tidak tersedia.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) < 3 then
    raise exception 'Judul album minimal 3 karakter.' using errcode = '22023';
  end if;
  if normalized_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Slug album tidak valid.' using errcode = '22023';
  end if;
  if p_visibility not in ('draft', 'public') then
    raise exception 'Visibilitas album tidak valid.' using errcode = '22023';
  end if;
  if p_max_photos is not null and p_max_photos <= 0 then
    raise exception 'Batas foto harus lebih dari nol.' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then
    raise exception 'Daftar foto album tidak valid.' using errcode = '22023';
  end if;
  item_count := jsonb_array_length(coalesce(p_items, '[]'::jsonb));
  if p_max_photos is not null and item_count > p_max_photos then
    raise exception 'Jumlah foto melebihi batas album.' using errcode = '22023';
  end if;
  if p_visibility = 'public' and item_count = 0 then
    raise exception 'Album publik minimal memiliki satu foto.' using errcode = '22023';
  end if;
  if (
    select count(*) <> count(distinct (entry.value ->> 'media_id'))
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) entry
  ) then
    raise exception 'Satu media tidak boleh muncul dua kali dalam album.' using errcode = '22023';
  end if;
  if p_agenda_id is not null and not exists (
    select 1 from public.agendas agenda where agenda.id = p_agenda_id and agenda.deleted_at is null
  ) then
    raise exception 'Agenda terkait tidak ditemukan.' using errcode = 'P0002';
  end if;
  if item_count > 0 and exists (
    select 1
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) entry
    left join public.media media on media.id = (entry.value ->> 'media_id')::uuid
    where media.id is null
       or media.deleted_at is not null
       or media.storage_bucket <> 'dconnect-public'
       or lower(media.source_module) not in ('gallery', 'gallery_album', 'media')
  ) then
    raise exception 'Album memuat media yang tidak tersedia untuk Galeri.' using errcode = '22023';
  end if;
  if effective_cover is null and item_count > 0 then
    effective_cover := (coalesce(p_items, '[]'::jsonb) -> 0 ->> 'media_id')::uuid;
  end if;
  if effective_cover is not null and not exists (
    select 1
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) entry
    where (entry.value ->> 'media_id')::uuid = effective_cover
  ) then
    raise exception 'Cover harus dipilih dari foto album.' using errcode = '22023';
  end if;

  if p_album_id is null then
    insert into public.gallery_albums (
      agenda_id, title, slug, description, cover_media_id, visibility, max_photos
    ) values (
      p_agenda_id,
      btrim(p_title),
      normalized_slug,
      btrim(coalesce(p_description, '')),
      effective_cover,
      p_visibility,
      p_max_photos
    ) returning * into saved_album;
  else
    select * into selected_album
    from public.gallery_albums
    where id = p_album_id and deleted_at is null
    for update;
    if not found then
      raise exception 'Album tidak ditemukan.' using errcode = 'P0002';
    end if;
    update public.gallery_albums
    set agenda_id = p_agenda_id,
        title = btrim(p_title),
        slug = normalized_slug,
        description = btrim(coalesce(p_description, '')),
        cover_media_id = effective_cover,
        visibility = p_visibility,
        max_photos = p_max_photos
    where id = p_album_id
    returning * into saved_album;
  end if;

  update public.gallery_album_items existing
  set deleted_at = now(), deleted_by = auth.uid()
  where existing.album_id = saved_album.id
    and existing.deleted_at is null
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) entry
      where (entry.value ->> 'media_id')::uuid = existing.media_id
    );

  for item_record in
    select
      (entry.value ->> 'media_id')::uuid as media_id,
      nullif(btrim(coalesce(entry.value ->> 'caption', '')), '') as caption,
      (entry.ordinality - 1)::integer as sort_order
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality entry(value, ordinality)
  loop
    update public.gallery_album_items existing
    set caption = item_record.caption,
        sort_order = item_record.sort_order
    where existing.album_id = saved_album.id
      and existing.media_id = item_record.media_id
      and existing.deleted_at is null;
    if not found then
      insert into public.gallery_album_items (album_id, media_id, caption, sort_order)
      values (saved_album.id, item_record.media_id, item_record.caption, item_record.sort_order);
    end if;
  end loop;

  return saved_album;
exception
  when unique_violation then
    raise exception 'Slug album sudah digunakan.' using errcode = '23505';
  when invalid_text_representation then
    raise exception 'ID media album tidak valid.' using errcode = '22023';
end;
$$;

create or replace function public.soft_delete_gallery_album(p_album_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('gallery.manage') then
    raise exception 'Hak akses menghapus album tidak tersedia.' using errcode = '42501';
  end if;
  update public.gallery_album_items
  set deleted_at = now(), deleted_by = auth.uid()
  where album_id = p_album_id and deleted_at is null;
  update public.gallery_albums
  set deleted_at = now(), deleted_by = auth.uid()
  where id = p_album_id and deleted_at is null;
  if not found then
    raise exception 'Album tidak ditemukan.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.save_gallery_album(uuid, uuid, text, text, text, text, integer, uuid, jsonb) from public;
revoke all on function public.soft_delete_gallery_album(uuid) from public;
grant execute on function public.save_gallery_album(uuid, uuid, text, text, text, text, integer, uuid, jsonb) to authenticated;
grant execute on function public.soft_delete_gallery_album(uuid) to authenticated;

create or replace function public.save_history_timeline_item(
  p_item_id uuid,
  p_month smallint,
  p_year smallint,
  p_title text,
  p_description text,
  p_media_id uuid,
  p_sort_order integer,
  p_is_public boolean
)
returns public.history_timeline
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  saved_item public.history_timeline%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('history.manage') then
    raise exception 'Hak akses mengelola Sejarah tidak tersedia.' using errcode = '42501';
  end if;
  if p_month not between 1 and 12 or p_year not between 1900 and 2200 then
    raise exception 'Bulan atau tahun timeline tidak valid.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) < 3 then
    raise exception 'Judul sejarah minimal 3 karakter.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_description, ''))) < 10 then
    raise exception 'Deskripsi sejarah minimal 10 karakter.' using errcode = '22023';
  end if;
  if p_sort_order is null or p_sort_order < 0 then
    raise exception 'Urutan timeline tidak valid.' using errcode = '22023';
  end if;
  if p_media_id is not null and not exists (
    select 1 from public.media media
    where media.id = p_media_id
      and media.deleted_at is null
      and media.storage_bucket = 'dconnect-public'
      and lower(media.source_module) in ('history', 'timeline', 'media')
  ) then
    raise exception 'Media sejarah tidak tersedia.' using errcode = 'P0002';
  end if;

  if p_item_id is null then
    insert into public.history_timeline (
      month, year, title, description, media_id, sort_order, is_public
    ) values (
      p_month,
      p_year,
      btrim(p_title),
      btrim(p_description),
      p_media_id,
      p_sort_order,
      coalesce(p_is_public, false)
    ) returning * into saved_item;
  else
    update public.history_timeline
    set month = p_month,
        year = p_year,
        title = btrim(p_title),
        description = btrim(p_description),
        media_id = p_media_id,
        sort_order = p_sort_order,
        is_public = coalesce(p_is_public, false)
    where id = p_item_id and deleted_at is null
    returning * into saved_item;
    if not found then
      raise exception 'Momen sejarah tidak ditemukan.' using errcode = 'P0002';
    end if;
  end if;
  return saved_item;
end;
$$;

create or replace function public.reorder_history_timeline(p_item_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  live_count integer;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('history.manage') then
    raise exception 'Hak akses mengurutkan Sejarah tidak tersedia.' using errcode = '42501';
  end if;
  select count(*) into live_count from public.history_timeline where deleted_at is null;
  if coalesce(array_length(p_item_ids, 1), 0) <> live_count
     or (select count(distinct id) from unnest(coalesce(p_item_ids, array[]::uuid[])) id) <> live_count
     or exists (
       select 1 from unnest(coalesce(p_item_ids, array[]::uuid[])) id
       where not exists (select 1 from public.history_timeline history where history.id = id and history.deleted_at is null)
     ) then
    raise exception 'Daftar urutan timeline harus memuat seluruh item aktif tepat satu kali.' using errcode = '22023';
  end if;
  update public.history_timeline history
  set sort_order = ordered.ordinality - 1
  from unnest(p_item_ids) with ordinality ordered(id, ordinality)
  where history.id = ordered.id;
end;
$$;

create or replace function public.soft_delete_history_timeline_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('history.manage') then
    raise exception 'Hak akses menghapus Sejarah tidak tersedia.' using errcode = '42501';
  end if;
  update public.history_timeline
  set deleted_at = now(), deleted_by = auth.uid()
  where id = p_item_id and deleted_at is null;
  if not found then
    raise exception 'Momen sejarah tidak ditemukan.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.save_history_timeline_item(uuid, smallint, smallint, text, text, uuid, integer, boolean) from public;
revoke all on function public.reorder_history_timeline(uuid[]) from public;
revoke all on function public.soft_delete_history_timeline_item(uuid) from public;
grant execute on function public.save_history_timeline_item(uuid, smallint, smallint, text, text, uuid, integer, boolean) to authenticated;
grant execute on function public.reorder_history_timeline(uuid[]) to authenticated;
grant execute on function public.soft_delete_history_timeline_item(uuid) to authenticated;

-- All metadata mutations are RPC-only. Reads remain governed by module-aware RLS.
revoke insert, update, delete on table
  public.media,
  public.gallery_albums,
  public.gallery_album_items,
  public.history_timeline
from authenticated;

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
        or (lower(source_module) in ('aspiration', 'aspirations') and (public.has_permission('aspiration.view') or public.has_permission('aspiration.manage')))
        or (lower(source_module) in ('announcement', 'announcements') and (public.has_permission('announcements.view') or public.has_permission('announcements.manage')))
        or (lower(source_module) in ('gallery', 'gallery_album') and (public.has_permission('gallery.view') or public.has_permission('gallery.manage')))
        or (lower(source_module) in ('history', 'timeline') and public.has_permission('history.manage'))
        or (lower(source_module) in ('settings', 'system', 'system_assets', 'homepage') and (public.has_permission('settings.manage') or public.has_permission('homepage.manage')))
      )
    )
  );

drop policy if exists media_insert_authorized on public.media;
drop policy if exists gallery_albums_insert_authorized on public.gallery_albums;
drop policy if exists gallery_album_items_insert_authorized on public.gallery_album_items;
drop policy if exists history_timeline_insert_authorized on public.history_timeline;

create or replace view public.public_media
with (security_barrier = true)
as
select
  media.id,
  media.storage_bucket,
  media.storage_path,
  media.variant_paths,
  media.mime_type,
  media.width,
  media.height,
  media.file_size,
  media.caption,
  media.alt_text,
  media.source_module,
  media.uploaded_at,
  media.updated_at
from public.media media
where media.deleted_at is null
  and (media.is_public or public.is_media_publicly_referenced(media.id));

create or replace view public.public_gallery_albums
with (security_barrier = true)
as
select
  album.id,
  album.agenda_id,
  album.title,
  album.slug,
  album.description,
  case
    when cover.deleted_at is null and public.is_media_publicly_referenced(cover.id) then album.cover_media_id
    else null
  end as cover_media_id,
  album.max_photos,
  album.published_at,
  album.created_at,
  album.updated_at,
  count(item.id) filter (
    where item.deleted_at is null
      and media.deleted_at is null
  )::integer as photo_count
from public.gallery_albums album
left join public.media cover on cover.id = album.cover_media_id
left join public.gallery_album_items item on item.album_id = album.id
left join public.media media on media.id = item.media_id
where album.visibility = 'public'
  and album.deleted_at is null
group by album.id, cover.id, cover.deleted_at;

create or replace view public.public_gallery_album_items
with (security_barrier = true)
as
select
  item.id,
  item.album_id,
  item.media_id,
  coalesce(item.caption, media.caption) as caption,
  item.sort_order,
  item.created_at,
  media.alt_text
from public.gallery_album_items item
join public.gallery_albums album
  on album.id = item.album_id
 and album.visibility = 'public'
 and album.deleted_at is null
join public.media media
  on media.id = item.media_id
 and media.deleted_at is null
where item.deleted_at is null;

create or replace view public.public_history_timeline
with (security_barrier = true)
as
select
  history.id,
  history.month,
  history.year,
  history.title,
  history.description,
  case when media.deleted_at is null then history.media_id else null end as media_id,
  history.sort_order,
  history.created_at,
  history.updated_at
from public.history_timeline history
left join public.media media on media.id = history.media_id
where history.is_public
  and history.deleted_at is null;

revoke all on table public.public_media from public;
revoke all on table public.public_gallery_albums from public;
revoke all on table public.public_gallery_album_items from public;
revoke all on table public.public_history_timeline from public;
grant select on table public.public_media to anon, authenticated;
grant select on table public.public_gallery_albums to anon, authenticated;
grant select on table public.public_gallery_album_items to anon, authenticated;
grant select on table public.public_history_timeline to anon, authenticated;

commit;
