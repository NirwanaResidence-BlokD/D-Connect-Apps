begin;

create or replace function public.save_announcement(
  p_title text,
  p_slug text,
  p_content text,
  p_attachment_media_id uuid default null,
  p_is_pinned boolean default false,
  p_is_published boolean default false,
  p_publish_from timestamptz default null,
  p_publish_until timestamptz default null,
  p_announcement_id uuid default null
)
returns public.announcements
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  announcement_row public.announcements%rowtype;
  existing_row public.announcements%rowtype;
begin
  if not public.is_active_account() or not public.has_permission('announcements.manage') then
    raise exception 'Anda tidak memiliki hak untuk mengelola pengumuman.' using errcode = '42501';
  end if;

  if btrim(coalesce(p_title, '')) = '' then
    raise exception 'Judul pengumuman wajib diisi.' using errcode = '22023';
  end if;

  if btrim(coalesce(p_content, '')) = '' then
    raise exception 'Isi pengumuman wajib diisi.' using errcode = '22023';
  end if;

  if lower(btrim(coalesce(p_slug, ''))) !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Slug pengumuman tidak valid.' using errcode = '22023';
  end if;

  if p_publish_until is not null and p_publish_from is not null and p_publish_until < p_publish_from then
    raise exception 'Akhir masa tayang tidak boleh lebih awal dari awal tayang.' using errcode = '22023';
  end if;

  if p_attachment_media_id is not null and not exists (
    select 1 from public.media
    where id = p_attachment_media_id
      and lower(source_module) in ('announcement', 'announcements')
      and deleted_at is null
  ) then
    raise exception 'Lampiran pengumuman tidak valid.' using errcode = '22023';
  end if;

  if p_announcement_id is null then
    insert into public.announcements (
      title,
      slug,
      content,
      attachment_media_id,
      is_pinned,
      is_published,
      publish_from,
      publish_until,
      published_at,
      created_by
    ) values (
      btrim(p_title),
      lower(btrim(p_slug)),
      btrim(p_content),
      p_attachment_media_id,
      coalesce(p_is_pinned, false),
      coalesce(p_is_published, false),
      p_publish_from,
      p_publish_until,
      case when coalesce(p_is_published, false) then now() else null end,
      auth.uid()
    ) returning * into announcement_row;
  else
    select * into existing_row
    from public.announcements
    where id = p_announcement_id
      and deleted_at is null
    for update;

    if existing_row.id is null then
      raise exception 'Pengumuman tidak ditemukan.' using errcode = 'P0002';
    end if;

    update public.announcements
    set title = btrim(p_title),
        slug = lower(btrim(p_slug)),
        content = btrim(p_content),
        attachment_media_id = p_attachment_media_id,
        is_pinned = coalesce(p_is_pinned, false),
        is_published = coalesce(p_is_published, false),
        publish_from = p_publish_from,
        publish_until = p_publish_until,
        published_at = case
          when not coalesce(p_is_published, false) then null
          when not existing_row.is_published then now()
          else existing_row.published_at
        end
    where id = p_announcement_id
    returning * into announcement_row;
  end if;

  return announcement_row;
exception
  when unique_violation then
    raise exception 'Slug pengumuman sudah digunakan.' using errcode = '23505';
end;
$$;

create or replace function public.soft_delete_announcement(p_announcement_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_active_account() or not public.has_permission('announcements.manage') then
    raise exception 'Anda tidak memiliki hak untuk menghapus pengumuman.' using errcode = '42501';
  end if;

  update public.announcements
  set deleted_at = now(),
      deleted_by = auth.uid()
  where id = p_announcement_id
    and deleted_at is null;

  if not found then
    raise exception 'Pengumuman tidak ditemukan.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.save_announcement(text, text, text, uuid, boolean, boolean, timestamptz, timestamptz, uuid) from public;
revoke all on function public.soft_delete_announcement(uuid) from public;
grant execute on function public.save_announcement(text, text, text, uuid, boolean, boolean, timestamptz, timestamptz, uuid) to authenticated;
grant execute on function public.soft_delete_announcement(uuid) to authenticated;

revoke insert, update, delete on public.announcements from authenticated;

commit;
