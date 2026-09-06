begin;

-- NEW is a polymorphic record inside trigger functions. Guard each table
-- before referencing columns that only exist on that table.
create or replace function public.validate_module_media_reference()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  selected_media public.media%rowtype;
begin
  if tg_table_name = 'fund_transactions' then
    if new.receipt_media_id is not null then
      select * into selected_media
      from public.media
      where id = new.receipt_media_id
        and deleted_at is null;

      if selected_media.id is null
         or lower(selected_media.source_module) not in ('fund', 'funds') then
        raise exception 'Bukti transaksi harus berasal dari Media Library Dana Kegiatan.' using errcode = '22023';
      end if;

      if new.is_receipt_public and selected_media.storage_bucket <> 'dconnect-public' then
        raise exception 'Bukti transaksi publik wajib berada di bucket publik.' using errcode = '22023';
      end if;
    end if;
  elsif tg_table_name = 'announcements' then
    if new.attachment_media_id is not null and new.is_published then
      select * into selected_media
      from public.media
      where id = new.attachment_media_id
        and deleted_at is null;

      if selected_media.id is null
         or lower(selected_media.source_module) not in ('announcement', 'announcements')
         or selected_media.storage_bucket <> 'dconnect-public' then
        raise exception 'Lampiran pengumuman publik harus berasal dari Media Library Pengumuman.' using errcode = '22023';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.validate_module_media_reference() from public;

commit;
