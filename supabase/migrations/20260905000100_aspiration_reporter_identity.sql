begin;

-- New submissions carry a snapshot of the selected house and active household.
-- Nullable columns preserve older anonymous records without weakening the new
-- submit path, which validates both values before inserting.
alter table public.aspirations
  add column if not exists reporter_house_id uuid,
  add column if not exists reporter_house_number text,
  add column if not exists reporter_name text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'aspirations_reporter_house_fk'
      and conrelid = 'public.aspirations'::regclass
  ) then
    alter table public.aspirations
      add constraint aspirations_reporter_house_fk
      foreign key (reporter_house_id) references public.houses(id) on delete set null;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'aspirations_reporter_house_number_format'
      and conrelid = 'public.aspirations'::regclass
  ) then
    alter table public.aspirations
      add constraint aspirations_reporter_house_number_format
      check (reporter_house_number is null or reporter_house_number ~ '^D([1-9]|[1-4][0-9]|5[0-6])$');
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'aspirations_reporter_name_valid'
      and conrelid = 'public.aspirations'::regclass
  ) then
    alter table public.aspirations
      add constraint aspirations_reporter_name_valid
      check (reporter_name is null or char_length(btrim(reporter_name)) between 2 and 200);
  end if;
end;
$$;

create index if not exists aspirations_reporter_house_idx
  on public.aspirations (reporter_house_number, created_at desc)
  where deleted_at is null;

-- Return house number and head name to authenticated dashboard users only.
drop function if exists public.list_aspirations_admin();
create function public.list_aspirations_admin()
returns table (
  id uuid,
  content text,
  attachment_media_id uuid,
  reporter_house_number text,
  reporter_name text,
  status text,
  is_public boolean,
  official_response text,
  responded_at timestamptz,
  vote_score integer,
  upvotes integer,
  downvotes integer,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_active_account()
     or not (
       public.has_permission('aspiration.view')
       or public.has_permission('aspiration.manage')
       or public.has_permission('aspiration.hide')
       or public.has_permission('aspiration.delete')
     ) then
    raise exception 'Anda tidak memiliki hak untuk melihat aspirasi.' using errcode = '42501';
  end if;

  return query
  select
    aspiration.id,
    aspiration.content,
    aspiration.attachment_media_id,
    aspiration.reporter_house_number,
    aspiration.reporter_name,
    aspiration.status,
    aspiration.is_public,
    aspiration.official_response,
    aspiration.responded_at,
    coalesce(sum(vote.vote), 0)::integer,
    count(vote.id) filter (where vote.vote = 1)::integer,
    count(vote.id) filter (where vote.vote = -1)::integer,
    aspiration.created_at,
    aspiration.updated_at
  from public.aspirations aspiration
  left join public.aspiration_votes vote on vote.aspiration_id = aspiration.id
  where aspiration.deleted_at is null
  group by aspiration.id
  order by aspiration.created_at desc;
end;
$$;

-- Keep response metadata consistent with the table check constraint.
create or replace function public.moderate_aspiration(
  p_aspiration_id uuid,
  p_status text,
  p_is_public boolean,
  p_official_response text default null
)
returns public.aspirations
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  current_row public.aspirations%rowtype;
  updated_row public.aspirations%rowtype;
  normalized_response text := nullif(btrim(coalesce(p_official_response, '')), '');
begin
  if not public.is_active_account() then
    raise exception 'Akun Anda tidak aktif.' using errcode = '42501';
  end if;
  if p_status not in ('new', 'completed', 'closed') then
    raise exception 'Status aspirasi tidak valid.' using errcode = '22023';
  end if;

  select * into current_row
  from public.aspirations
  where id = p_aspiration_id and deleted_at is null
  for update;
  if current_row.id is null then
    raise exception 'Aspirasi tidak ditemukan.' using errcode = 'P0002';
  end if;

  if (p_status is distinct from current_row.status
      or normalized_response is distinct from current_row.official_response)
     and not public.has_permission('aspiration.manage') then
    raise exception 'Anda tidak memiliki hak untuk menanggapi atau mengubah status aspirasi.' using errcode = '42501';
  end if;
  if p_is_public is distinct from current_row.is_public
     and not (public.has_permission('aspiration.hide') or public.has_permission('aspiration.manage')) then
    raise exception 'Anda tidak memiliki hak untuk mengubah visibilitas aspirasi.' using errcode = '42501';
  end if;

  update public.aspirations
  set status = p_status,
      is_public = p_is_public,
      official_response = normalized_response,
      responded_by = case when normalized_response is null then null else auth.uid() end,
      responded_at = case
        when normalized_response is null then null
        when normalized_response is distinct from current_row.official_response or current_row.responded_at is null then now()
        else current_row.responded_at
      end
  where id = p_aspiration_id
  returning * into updated_row;
  return updated_row;
end;
$$;

-- The old signature is intentionally disabled so service-role callers cannot
-- create an identity-less aspiration after this migration.
create or replace function public.finalize_aspiration_upload(
  p_reservation_id uuid,
  p_content text,
  p_anonymous_token text,
  p_attachment_media_id uuid default null,
  p_honeypot text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  raise exception 'Nomor rumah wajib dipilih untuk aspirasi baru.' using errcode = '42501';
end;
$$;

drop function if exists public.finalize_aspiration_upload_with_reporter(uuid, text, text, text, uuid, text);
create function public.finalize_aspiration_upload_with_reporter(
  p_reservation_id uuid,
  p_content text,
  p_anonymous_token text,
  p_reporter_house_number text,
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
  saved_aspiration_id uuid;
  reservation_day date;
  guard public.aspiration_upload_guards%rowtype;
  normalized_house_number text := upper(regexp_replace(coalesce(p_reporter_house_number, ''), '\s+', '', 'g'));
  reporter_house_id uuid;
  reporter_name text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Finalisasi aspirasi hanya tersedia untuk backend tepercaya.' using errcode = '42501';
  end if;
  if nullif(btrim(coalesce(p_honeypot, '')), '') is not null then
    raise exception 'Permintaan tidak dapat diproses.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_content, ''))) not between 10 and 5000 then
    raise exception 'Aspirasi harus berisi 10 sampai 5000 karakter.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_anonymous_token, '')) not between 16 and 256 then
    raise exception 'Token perangkat tidak valid.' using errcode = '22023';
  end if;
  if normalized_house_number !~ '^D([1-9]|[1-4][0-9]|5[0-6])$' then
    raise exception 'Nomor rumah tidak valid.' using errcode = '22023';
  end if;

  select house.id, btrim(household.head_name)
    into reporter_house_id, reporter_name
  from public.houses house
  join lateral (
    select resident.head_name
    from public.resident_households resident
    where resident.house_id = house.id
      and resident.is_active
      and resident.deleted_at is null
    order by resident.active_from desc, resident.created_at desc
    limit 1
  ) household on true
  where house.house_number = normalized_house_number
    and house.status <> 'inactive'
    and house.deleted_at is null;

  if reporter_house_id is null or reporter_name is null then
    raise exception 'Nomor rumah belum memiliki data kepala keluarga aktif.' using errcode = 'P0002';
  end if;

  token_hash := encode(digest(p_anonymous_token, 'sha256'), 'hex');
  select submitted_on into reservation_day
  from public.aspiration_upload_guards
  where id = p_reservation_id;
  if reservation_day is null then
    raise exception 'Reservasi upload tidak valid.' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('aspiration-token:' || token_hash || ':' || reservation_day::text, 0));
  select * into guard
  from public.aspiration_upload_guards
  where id = p_reservation_id
  for update;
  if guard.id is null or guard.anonymous_token_hash <> token_hash then
    raise exception 'Reservasi upload tidak valid.' using errcode = 'P0002';
  end if;

  if guard.status = 'completed' then
    if exists (
      select 1 from public.aspirations aspiration
      where aspiration.id = guard.aspiration_id
        and aspiration.deleted_at is null
        and aspiration.content = btrim(p_content)
        and aspiration.reporter_house_number = normalized_house_number
        and aspiration.attachment_media_id is not distinct from p_attachment_media_id
    ) then
      return guard.aspiration_id;
    end if;
    raise exception 'Reservasi telah diselesaikan dengan data berbeda.' using errcode = '23505';
  end if;
  if guard.status <> 'reserved' or guard.reservation_expires_at <= now() then
    raise exception 'Reservasi upload tidak aktif.' using errcode = 'P0002';
  end if;

  if p_attachment_media_id is not null and not exists (
    select 1 from public.media media
    where media.id = p_attachment_media_id
      and media.source_module = 'aspiration'
      and media.storage_bucket = 'dconnect-public'
      and media.mime_type = 'image/webp'
      and not media.is_public
      and media.deleted_at is null
      and media.anonymous_owner_hash = token_hash
      and not exists (select 1 from public.aspirations used where used.attachment_media_id = media.id)
  ) then
    raise exception 'Lampiran aspirasi tidak valid.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.aspiration_submission_guards submission
    where submission.anonymous_token_hash = token_hash
      and submission.submitted_on = guard.submitted_on
  ) then
    raise exception 'Aspirasi dari perangkat ini sudah dikirim hari ini.' using errcode = '23505';
  end if;

  insert into public.aspirations (
    content,
    attachment_media_id,
    reporter_house_id,
    reporter_house_number,
    reporter_name
  ) values (
    btrim(p_content),
    p_attachment_media_id,
    reporter_house_id,
    normalized_house_number,
    reporter_name
  ) returning id into saved_aspiration_id;

  insert into public.aspiration_submission_guards (anonymous_token_hash, submitted_on, aspiration_id)
  values (token_hash, guard.submitted_on, saved_aspiration_id);

  update public.aspiration_upload_guards
  set status = 'completed', aspiration_id = saved_aspiration_id, reservation_expires_at = null, updated_at = now()
  where id = guard.id and status = 'reserved';
  if not found then
    raise exception 'Reservasi upload tidak aktif.' using errcode = 'P0002';
  end if;
  return saved_aspiration_id;
end;
$$;

revoke all on function public.list_aspirations_admin() from public;
revoke all on function public.finalize_aspiration_upload(uuid, text, text, uuid, text) from public, service_role;
revoke all on function public.finalize_aspiration_upload_with_reporter(uuid, text, text, text, uuid, text) from public;
grant execute on function public.list_aspirations_admin() to authenticated;
grant execute on function public.finalize_aspiration_upload_with_reporter(uuid, text, text, text, uuid, text) to service_role;

-- Keep the post-00200 invoker-wrapper boundary intact. The internal
-- projection may contain the new public-safe house number; the wrapper never
-- exposes reporter_name.
create schema if not exists dconnect_public_projection;
drop view if exists public.public_aspirations;
drop view if exists dconnect_public_projection.public_aspirations;
create view dconnect_public_projection.public_aspirations
with (security_barrier = true)
as
select
  aspiration.id,
  aspiration.content,
  case
    when media.deleted_at is null
      and public.is_media_publicly_referenced(media.id)
      then aspiration.attachment_media_id
    else null
  end as attachment_media_id,
  aspiration.reporter_house_number,
  aspiration.status,
  aspiration.official_response,
  aspiration.responded_at,
  coalesce(sum(vote.vote), 0)::integer as vote_score,
  count(vote.id) filter (where vote.vote = 1)::integer as upvotes,
  count(vote.id) filter (where vote.vote = -1)::integer as downvotes,
  aspiration.created_at,
  aspiration.updated_at
from public.aspirations aspiration
left join public.aspiration_votes vote on vote.aspiration_id = aspiration.id
left join public.media media on media.id = aspiration.attachment_media_id
where aspiration.is_public
  and aspiration.deleted_at is null
group by aspiration.id, media.id, media.deleted_at;

revoke all on table dconnect_public_projection.public_aspirations from public, anon, authenticated;
grant select on table dconnect_public_projection.public_aspirations to anon, authenticated, service_role;
create view public.public_aspirations
with (security_barrier = true, security_invoker = true)
as select projection.* from dconnect_public_projection.public_aspirations projection;
revoke all on table public.public_aspirations from public;
grant select on table public.public_aspirations to anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
