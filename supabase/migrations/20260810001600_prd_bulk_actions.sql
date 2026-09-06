begin;

create or replace function public.record_dues_payments_bulk(
  p_house_ids uuid[],
  p_category_id uuid,
  p_period date,
  p_paid_at timestamptz,
  p_payment_method text,
  p_note text default null
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  target_house_id uuid;
  affected_count integer := 0;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('dues.manage') then
    raise exception 'Hak akses kelola Iuran tidak tersedia.' using errcode = '42501';
  end if;
  if p_house_ids is null or cardinality(p_house_ids) = 0 then
    raise exception 'Pilih setidaknya satu rumah.' using errcode = '22023';
  end if;
  if cardinality(p_house_ids) > 200 then
    raise exception 'Maksimal 200 rumah dapat diproses sekaligus.' using errcode = '22023';
  end if;
  if cardinality(p_house_ids) <> (select count(distinct id) from unnest(p_house_ids) selected(id)) then
    raise exception 'Daftar rumah tidak boleh duplikat.' using errcode = '22023';
  end if;
  if p_period is null or p_period <> date_trunc('month', p_period)::date then
    raise exception 'Periode harus menggunakan tanggal pertama pada bulan tersebut.' using errcode = '22023';
  end if;

  -- Stable ordering avoids lock-order inversions when two bulk jobs overlap.
  for target_house_id in
    select selected.id from unnest(p_house_ids) selected(id) order by selected.id
  loop
    perform public.record_dues_payments(
      target_house_id,
      p_category_id,
      array[p_period],
      p_paid_at,
      p_payment_method,
      p_note
    );
    affected_count := affected_count + 1;
  end loop;

  return affected_count;
end;
$$;

create or replace function public.archive_announcements_bulk(p_announcement_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  affected_count integer;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('announcements.manage') then
    raise exception 'Anda tidak memiliki hak untuk mengelola pengumuman.' using errcode = '42501';
  end if;
  if p_announcement_ids is null or cardinality(p_announcement_ids) = 0 then
    raise exception 'Pilih setidaknya satu pengumuman.' using errcode = '22023';
  end if;
  if cardinality(p_announcement_ids) > 200 then
    raise exception 'Maksimal 200 pengumuman dapat diproses sekaligus.' using errcode = '22023';
  end if;
  if cardinality(p_announcement_ids) <> (select count(distinct id) from unnest(p_announcement_ids) selected(id)) then
    raise exception 'Daftar pengumuman tidak boleh duplikat.' using errcode = '22023';
  end if;
  if (select count(*) from public.announcements where id = any(p_announcement_ids) and deleted_at is null)
     <> cardinality(p_announcement_ids) then
    raise exception 'Salah satu pengumuman tidak ditemukan atau sudah dihapus.' using errcode = 'P0002';
  end if;

  update public.announcements
  set is_published = true,
      is_pinned = false,
      publish_from = case when publish_from >= now() - interval '1 second' then null else publish_from end,
      publish_until = now() - interval '1 second'
  where id = any(p_announcement_ids)
    and deleted_at is null;
  get diagnostics affected_count = row_count;

  return affected_count;
end;
$$;

create or replace function public.set_gallery_albums_visibility_bulk(
  p_album_ids uuid[],
  p_visibility text
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  affected_count integer;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('gallery.manage') then
    raise exception 'Hak akses mengelola Galeri tidak tersedia.' using errcode = '42501';
  end if;
  if p_album_ids is null or cardinality(p_album_ids) = 0 then
    raise exception 'Pilih setidaknya satu album.' using errcode = '22023';
  end if;
  if cardinality(p_album_ids) > 200 then
    raise exception 'Maksimal 200 album dapat diproses sekaligus.' using errcode = '22023';
  end if;
  if cardinality(p_album_ids) <> (select count(distinct id) from unnest(p_album_ids) selected(id)) then
    raise exception 'Daftar album tidak boleh duplikat.' using errcode = '22023';
  end if;
  if p_visibility not in ('draft', 'public') then
    raise exception 'Visibilitas album tidak valid.' using errcode = '22023';
  end if;
  if (select count(*) from public.gallery_albums where id = any(p_album_ids) and deleted_at is null)
     <> cardinality(p_album_ids) then
    raise exception 'Salah satu album tidak ditemukan atau sudah dihapus.' using errcode = 'P0002';
  end if;
  if p_visibility = 'public' and exists (
    select 1
    from public.gallery_albums album
    where album.id = any(p_album_ids)
      and not exists (
        select 1 from public.gallery_album_items item
        where item.album_id = album.id and item.deleted_at is null
      )
  ) then
    raise exception 'Semua album yang dipublikasikan harus memiliki minimal satu foto.' using errcode = '22023';
  end if;

  update public.gallery_albums
  set visibility = p_visibility
  where id = any(p_album_ids)
    and deleted_at is null;
  get diagnostics affected_count = row_count;

  return affected_count;
end;
$$;

revoke all on function public.record_dues_payments_bulk(uuid[], uuid, date, timestamptz, text, text) from public;
revoke all on function public.archive_announcements_bulk(uuid[]) from public;
revoke all on function public.set_gallery_albums_visibility_bulk(uuid[], text) from public;
grant execute on function public.record_dues_payments_bulk(uuid[], uuid, date, timestamptz, text, text) to authenticated;
grant execute on function public.archive_announcements_bulk(uuid[]) to authenticated;
grant execute on function public.set_gallery_albums_visibility_bulk(uuid[], text) to authenticated;

commit;
