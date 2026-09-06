begin;

-- Income descriptions can contain donor notes. The public view exposes only
-- the explicitly public category for income while keeping expense labels.
create or replace view public.public_fund_transactions
with (security_barrier = true)
as
select
  tx.id,
  tx.fund_activity_id,
  tx.direction,
  tx.amount,
  case
    when tx.direction = 'income' then coalesce(
      nullif(btrim(tx.public_source_category), ''),
      'Pemasukan kegiatan'
    )
    else tx.description
  end as description,
  tx.public_source_category,
  case
    when tx.is_receipt_public
      and media.storage_bucket = 'dconnect-public'
      and media.deleted_at is null
      then tx.receipt_media_id
    else null
  end as receipt_media_id,
  tx.transaction_at,
  tx.created_at,
  tx.updated_at
from public.fund_transactions tx
join public.fund_activities activity
  on activity.id = tx.fund_activity_id
 and activity.is_public
 and activity.deleted_at is null
left join public.media media on media.id = tx.receipt_media_id
where tx.deleted_at is null;

create or replace view public.public_announcements
with (security_barrier = true)
as
select
  announcement.id,
  announcement.title,
  announcement.slug,
  announcement.content,
  case
    when media.storage_bucket = 'dconnect-public' and media.deleted_at is null
      then announcement.attachment_media_id
    else null
  end as attachment_media_id,
  announcement.is_pinned,
  announcement.publish_from,
  announcement.publish_until,
  announcement.published_at,
  (announcement.publish_until is not null and announcement.publish_until < now()) as is_archived,
  (announcement.publish_until is null or announcement.publish_until >= now()) as is_active,
  announcement.created_at,
  announcement.updated_at
from public.announcements announcement
left join public.media media on media.id = announcement.attachment_media_id
where announcement.is_published
  and announcement.deleted_at is null
  and coalesce(announcement.publish_from, announcement.published_at) <= now();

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
  if tg_table_name = 'fund_transactions' and new.receipt_media_id is not null then
    select * into selected_media from public.media
    where id = new.receipt_media_id and deleted_at is null;
    if selected_media.id is null or lower(selected_media.source_module) not in ('fund', 'funds') then
      raise exception 'Bukti transaksi harus berasal dari Media Library Dana Kegiatan.' using errcode = '22023';
    end if;
    if new.is_receipt_public and selected_media.storage_bucket <> 'dconnect-public' then
      raise exception 'Bukti transaksi publik wajib berada di bucket publik.' using errcode = '22023';
    end if;
  elsif tg_table_name = 'announcements' and new.attachment_media_id is not null and new.is_published then
    select * into selected_media from public.media
    where id = new.attachment_media_id and deleted_at is null;
    if selected_media.id is null
       or lower(selected_media.source_module) not in ('announcement', 'announcements')
       or selected_media.storage_bucket <> 'dconnect-public' then
      raise exception 'Lampiran pengumuman publik harus berasal dari Media Library Pengumuman.' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists validate_fund_transaction_media on public.fund_transactions;
create trigger validate_fund_transaction_media
  before insert or update of receipt_media_id, is_receipt_public on public.fund_transactions
  for each row execute function public.validate_module_media_reference();

drop trigger if exists validate_announcement_media on public.announcements;
create trigger validate_announcement_media
  before insert or update of attachment_media_id, is_published on public.announcements
  for each row execute function public.validate_module_media_reference();

revoke all on function public.validate_module_media_reference() from public;

create or replace function public.public_homepage_statistics()
returns table (
  total_houses bigint,
  occupied_houses bigint,
  agendas_this_year bigint,
  completed_activities bigint,
  completed_aspirations bigint
)
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select
    (
      select count(*)
      from public.houses house
      where house.deleted_at is null
        and house.status <> 'inactive'
    ) as total_houses,
    (
      select count(*)
      from public.houses house
      where house.deleted_at is null
        and house.status = 'occupied'
    ) as occupied_houses,
    (
      select count(*)
      from public.agendas agenda
      where agenda.deleted_at is null
        and agenda.is_public
        and extract(year from agenda.start_at at time zone 'Asia/Jakarta')
          = extract(year from now() at time zone 'Asia/Jakarta')
    ) as agendas_this_year,
    (
      select count(*)
      from public.agendas agenda
      where agenda.deleted_at is null
        and agenda.is_public
        and agenda.end_at < now()
        and extract(year from agenda.end_at at time zone 'Asia/Jakarta')
          = extract(year from now() at time zone 'Asia/Jakarta')
    ) as completed_activities,
    (
      select count(*)
      from public.aspirations aspiration
      where aspiration.deleted_at is null
        and aspiration.is_public
        and aspiration.status = 'completed'
    ) as completed_aspirations;
$$;

revoke all on function public.public_homepage_statistics() from public;
grant execute on function public.public_homepage_statistics() to anon, authenticated;

commit;
