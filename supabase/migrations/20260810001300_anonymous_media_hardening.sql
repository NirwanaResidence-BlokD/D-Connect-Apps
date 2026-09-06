begin;

-- Anonymous uploads are bound to the device token that created them. The
-- hash is never projected through a public view.
alter table public.media
  add column if not exists anonymous_owner_hash text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'media_anonymous_owner_hash_format'
      and conrelid = 'public.media'::regclass
  ) then
    alter table public.media
      add constraint media_anonymous_owner_hash_format
      check (anonymous_owner_hash is null or anonymous_owner_hash ~ '^[0-9a-f]{64}$');
  end if;
end;
$$;

create unique index if not exists aspirations_attachment_media_unique
  on public.aspirations (attachment_media_id)
  where attachment_media_id is not null;

create table if not exists public.aspiration_upload_guards (
  id uuid primary key default gen_random_uuid(),
  anonymous_token_hash text not null,
  ip_hash text not null,
  submitted_on date not null,
  attempt_count smallint not null default 1,
  status text not null default 'reserved',
  reservation_expires_at timestamptz,
  aspiration_id uuid references public.aspirations(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aspiration_upload_guards_token_hash_format
    check (anonymous_token_hash ~ '^[0-9a-f]{64}$'),
  constraint aspiration_upload_guards_ip_hash_format
    check (ip_hash ~ '^[0-9a-f]{64}$'),
  constraint aspiration_upload_guards_attempt_count
    check (attempt_count between 1 and 2),
  constraint aspiration_upload_guards_status
    check (status in ('reserved', 'failed', 'completed'))
);

-- Each retry gets its own immutable reservation row. A late worker can only
-- fail its own attempt and cannot cancel a newer lease for the same device.
alter table public.aspiration_upload_guards
  drop constraint if exists aspiration_upload_guards_anonymous_token_hash_submitted_on_key;

create unique index if not exists aspiration_upload_guards_token_day_attempt_idx
  on public.aspiration_upload_guards (anonymous_token_hash, submitted_on, attempt_count);

create index if not exists aspiration_upload_guards_ip_day_idx
  on public.aspiration_upload_guards (ip_hash, submitted_on);

alter table public.aspiration_upload_guards enable row level security;
alter table public.aspiration_upload_guards force row level security;
revoke all on table public.aspiration_upload_guards from anon, authenticated;

alter table public.agendas
  add column if not exists recurrence_parent_id uuid references public.agendas(id) on delete set null,
  add column if not exists recurrence_sequence integer not null default 0;

create index if not exists agendas_recurrence_parent_idx
  on public.agendas (recurrence_parent_id, recurrence_sequence)
  where recurrence_parent_id is not null;

create or replace function public.protect_agenda_recurrence_schedule()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if exists (select 1 from public.agendas where recurrence_parent_id = old.id)
     and (
       old.start_at is distinct from new.start_at
       or old.end_at is distinct from new.end_at
       or old.recurrence_config is distinct from new.recurrence_config
     ) then
    raise exception 'Jadwal seri yang sudah dibuat tidak dapat diubah. Edit tiap kejadian atau buat seri baru.' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_agenda_recurrence_schedule_before_update on public.agendas;
create trigger protect_agenda_recurrence_schedule_before_update
  before update of start_at, end_at, recurrence_config on public.agendas
  for each row execute function public.protect_agenda_recurrence_schedule();

revoke all on function public.protect_agenda_recurrence_schedule() from public;

create or replace function public.expand_agenda_recurrence()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  frequency text;
  recurrence_category text;
  recurrence_interval integer;
  recurrence_until date;
  occurrence_start timestamptz := new.start_at;
  occurrence_end timestamptz := new.end_at;
  occurrence_sequence integer := 0;
  occurrence_slug text;
begin
  if tg_op = 'UPDATE' and old.recurrence_config is not distinct from new.recurrence_config then
    return new;
  end if;
  if tg_op = 'UPDATE' and exists (
    select 1 from public.agendas where recurrence_parent_id = new.id
  ) then
    raise exception 'Seri agenda yang sudah dibuat tidak dapat diubah. Edit tiap kejadian atau buat seri baru.' using errcode = '22023';
  end if;
  if new.recurrence_config is null then
    return new;
  end if;
  if jsonb_typeof(new.recurrence_config) <> 'object'
     or not (new.recurrence_config ?& array['frequency', 'interval', 'until'])
     or (new.recurrence_config - array['frequency', 'interval', 'until']::text[]) <> '{}'::jsonb then
    raise exception 'Konfigurasi agenda berulang tidak valid.' using errcode = '22023';
  end if;
  if jsonb_typeof(new.recurrence_config -> 'frequency') <> 'string'
     or jsonb_typeof(new.recurrence_config -> 'interval') <> 'number'
     or jsonb_typeof(new.recurrence_config -> 'until') <> 'string' then
    raise exception 'Tipe konfigurasi agenda berulang tidak valid.' using errcode = '22023';
  end if;

  frequency := new.recurrence_config ->> 'frequency';
  recurrence_category := split_part(new.reference_code, '-', 2);
  begin
    recurrence_interval := (new.recurrence_config ->> 'interval')::integer;
    recurrence_until := (new.recurrence_config ->> 'until')::date;
  exception when others then
    raise exception 'Interval dan tanggal akhir agenda berulang tidak valid.' using errcode = '22023';
  end;

  if frequency not in ('weekly', 'monthly')
     or recurrence_interval not between 1 and 12
     or recurrence_until < (new.start_at at time zone 'Asia/Jakarta')::date then
    raise exception 'Konfigurasi agenda berulang tidak valid.' using errcode = '22023';
  end if;

  loop
    if frequency = 'weekly' then
      occurrence_start := occurrence_start + make_interval(weeks => recurrence_interval);
      occurrence_end := occurrence_end + make_interval(weeks => recurrence_interval);
    else
      occurrence_start := occurrence_start + make_interval(months => recurrence_interval);
      occurrence_end := occurrence_end + make_interval(months => recurrence_interval);
    end if;

    exit when (occurrence_start at time zone 'Asia/Jakarta')::date > recurrence_until;
    if occurrence_sequence >= 52 then
      raise exception 'Satu seri agenda maksimal memiliki 52 kejadian lanjutan.' using errcode = '22023';
    end if;
    occurrence_sequence := occurrence_sequence + 1;
    occurrence_slug := new.slug || '-' || to_char(occurrence_start at time zone 'Asia/Jakarta', 'YYYY-MM-DD') || '-' || occurrence_sequence;

    perform pg_advisory_xact_lock(hashtextextended(
      left(upper(regexp_replace(recurrence_category, '[^a-zA-Z0-9]+', '', 'g')), 20)
        || ':' || to_char(occurrence_start at time zone 'Asia/Jakarta', 'YYYY-MM-DD'),
      0
    ));

    insert into public.agendas (
      reference_code,
      title,
      slug,
      description,
      location,
      person_in_charge,
      start_at,
      end_at,
      recurrence_config,
      recurrence_parent_id,
      recurrence_sequence,
      is_public,
      created_by
    ) values (
      public.generate_agenda_reference_code(
        recurrence_category,
        occurrence_start,
        null
      ),
      new.title,
      occurrence_slug,
      new.description,
      new.location,
      new.person_in_charge,
      occurrence_start,
      occurrence_end,
      null,
      new.id,
      occurrence_sequence,
      new.is_public,
      new.created_by
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists expand_agenda_recurrence_after_insert on public.agendas;
create trigger expand_agenda_recurrence_after_insert
  after insert or update of recurrence_config on public.agendas
  for each row execute function public.expand_agenda_recurrence();

revoke all on function public.expand_agenda_recurrence() from public;

drop function if exists public.complete_aspiration_upload(uuid, uuid);
drop function if exists public.reserve_aspiration_upload(text, text);
drop function if exists public.fail_aspiration_upload(uuid);

create or replace function public.reserve_aspiration_upload(
  p_anonymous_token text,
  p_ip_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  token_hash text;
  jakarta_day date := (now() at time zone 'Asia/Jakarta')::date;
  guard public.aspiration_upload_guards%rowtype;
  ip_attempts integer;
  token_attempts integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Reservasi upload hanya tersedia untuk backend tepercaya.' using errcode = '42501';
  end if;
  if char_length(coalesce(p_anonymous_token, '')) not between 16 and 256 then
    raise exception 'Token perangkat tidak valid.' using errcode = '22023';
  end if;
  if coalesce(p_ip_hash, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'Identitas jaringan tidak valid.' using errcode = '22023';
  end if;

  token_hash := encode(digest(p_anonymous_token, 'sha256'), 'hex');
  perform pg_advisory_xact_lock(hashtextextended('aspiration-token:' || token_hash || ':' || jakarta_day::text, 0));

  select *
    into guard
  from public.aspiration_upload_guards
  where anonymous_token_hash = token_hash
    and submitted_on = jakarta_day
    and status = 'completed'
  order by attempt_count desc
  limit 1;

  if guard.id is not null then
    return jsonb_build_object(
      'reservation_id', guard.id,
      'status', guard.status,
      'aspiration_id', guard.aspiration_id
    );
  end if;

  update public.aspiration_upload_guards
    set status = 'failed', reservation_expires_at = null, updated_at = now()
  where anonymous_token_hash = token_hash
    and submitted_on = jakarta_day
    and status = 'reserved'
    and reservation_expires_at <= now();

  select *
    into guard
  from public.aspiration_upload_guards
  where anonymous_token_hash = token_hash
    and submitted_on = jakarta_day
    and status = 'reserved'
    and reservation_expires_at > now()
  order by attempt_count desc
  limit 1;

  if guard.id is not null then
    raise exception 'Upload aspirasi sedang diproses.' using errcode = '55P03';
  end if;

  select coalesce(max(attempt_count), 0)::integer
    into token_attempts
  from public.aspiration_upload_guards
  where anonymous_token_hash = token_hash
    and submitted_on = jakarta_day;

  if token_attempts >= 2 then
    raise exception 'Batas percobaan upload perangkat ini telah tercapai.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('aspiration-ip:' || p_ip_hash || ':' || jakarta_day::text, 0));

  select count(*)::integer
    into ip_attempts
  from public.aspiration_upload_guards
  where ip_hash = p_ip_hash
    and submitted_on = jakarta_day;
  if ip_attempts >= 8 then
    raise exception 'Batas upload aspirasi dari jaringan ini telah tercapai.' using errcode = 'P0001';
  end if;

  insert into public.aspiration_upload_guards (
    anonymous_token_hash,
    ip_hash,
    submitted_on,
    attempt_count,
    reservation_expires_at
  ) values (
    token_hash,
    p_ip_hash,
    jakarta_day,
    token_attempts + 1,
    now() + interval '10 minutes'
  ) returning * into guard;

  return jsonb_build_object(
    'reservation_id', guard.id,
    'status', guard.status,
    'aspiration_id', null
  );
end;
$$;

create or replace function public.fail_aspiration_upload(p_reservation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  guard public.aspiration_upload_guards%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Perubahan reservasi hanya tersedia untuk backend tepercaya.' using errcode = '42501';
  end if;
  update public.aspiration_upload_guards
    set status = 'failed', reservation_expires_at = null, updated_at = now()
    where id = p_reservation_id and status = 'reserved'
    returning * into guard;

  if guard.id is null then
    select * into guard
    from public.aspiration_upload_guards
    where id = p_reservation_id;
  end if;

  return jsonb_build_object(
    'aborted', guard.id is not null and guard.status = 'failed',
    'status', guard.status,
    'aspiration_id', guard.aspiration_id
  );
end;
$$;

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
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  token_hash text;
  saved_aspiration_id uuid;
  reservation_day date;
  guard public.aspiration_upload_guards%rowtype;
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

  token_hash := encode(digest(p_anonymous_token, 'sha256'), 'hex');

  select submitted_on
    into reservation_day
  from public.aspiration_upload_guards
  where id = p_reservation_id;

  if reservation_day is null then
    raise exception 'Reservasi upload tidak valid.' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    'aspiration-token:' || token_hash || ':' || reservation_day::text,
    0
  ));

  select *
    into guard
  from public.aspiration_upload_guards
  where id = p_reservation_id
  for update;

  if guard.id is null or guard.anonymous_token_hash <> token_hash then
    raise exception 'Reservasi upload tidak valid.' using errcode = 'P0002';
  end if;

  if guard.status = 'completed' then
    if exists (
      select 1
      from public.aspirations aspiration
      where aspiration.id = guard.aspiration_id
        and aspiration.deleted_at is null
        and aspiration.content = btrim(p_content)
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
    select 1
    from public.media media
    where media.id = p_attachment_media_id
      and media.source_module = 'aspiration'
      and media.storage_bucket = 'dconnect-public'
      and media.mime_type = 'image/webp'
      and not media.is_public
      and media.deleted_at is null
      and media.anonymous_owner_hash = token_hash
      and not exists (
        select 1 from public.aspirations used
        where used.attachment_media_id = media.id
      )
  ) then
    raise exception 'Lampiran aspirasi tidak valid.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.aspiration_submission_guards submission
    where submission.anonymous_token_hash = token_hash
      and submission.submitted_on = guard.submitted_on
  ) then
    raise exception 'Aspirasi dari perangkat ini sudah dikirim hari ini.' using errcode = '23505';
  end if;

  insert into public.aspirations (content, attachment_media_id)
  values (btrim(p_content), p_attachment_media_id)
  returning id into saved_aspiration_id;

  insert into public.aspiration_submission_guards (
    anonymous_token_hash,
    submitted_on,
    aspiration_id
  ) values (token_hash, guard.submitted_on, saved_aspiration_id);

  update public.aspiration_upload_guards
    set status = 'completed',
        aspiration_id = saved_aspiration_id,
        reservation_expires_at = null,
        updated_at = now()
    where id = guard.id and status = 'reserved';

  if not found then
    raise exception 'Reservasi upload tidak aktif.' using errcode = 'P0002';
  end if;

  return saved_aspiration_id;
end;
$$;

revoke all on function public.reserve_aspiration_upload(text, text) from public;
revoke all on function public.fail_aspiration_upload(uuid) from public;
revoke all on function public.finalize_aspiration_upload(uuid, text, text, uuid, text) from public;
grant execute on function public.reserve_aspiration_upload(text, text) to service_role;
grant execute on function public.fail_aspiration_upload(uuid) to service_role;
grant execute on function public.finalize_aspiration_upload(uuid, text, text, uuid, text) to service_role;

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
begin
  raise exception 'Gunakan finalisasi aspirasi dengan reservasi aktif.' using errcode = '42501';
end;
$$;

revoke all on function public.submit_aspiration(text, text, uuid, text) from public, anon, authenticated;

-- A fund-specific QRIS may be a controlled Media Library asset. It becomes
-- readable only while referenced by a public fund activity.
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
    where id = candidate_uuid
      and storage_bucket = 'dconnect-public'
      and mime_type like 'image/%'
      and deleted_at is null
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

revoke all on function public.safe_public_media_id(text, uuid) from public;

update public.fund_activities activity
set payment_config_override = activity.payment_config_override - 'qris_media_id'
where nullif(activity.payment_config_override ->> 'qris_media_id', '') is not null
  and not exists (
    select 1
    from public.media media
    where media.id::text = activity.payment_config_override ->> 'qris_media_id'
      and media.storage_bucket = 'dconnect-public'
      and media.mime_type like 'image/%'
      and lower(media.source_module) in ('fund', 'funds')
      and media.deleted_at is null
  );

create or replace function public.validate_fund_activity_qris()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  qris_id uuid;
begin
  if nullif(btrim(coalesce(new.payment_config_override ->> 'qris_media_id', '')), '') is null then
    return new;
  end if;
  begin
    qris_id := (new.payment_config_override ->> 'qris_media_id')::uuid;
  exception when invalid_text_representation then
    raise exception 'QRIS kegiatan tidak valid.' using errcode = '22023';
  end;
  if not exists (
    select 1
    from public.media media
    where media.id = qris_id
      and media.storage_bucket = 'dconnect-public'
      and media.mime_type like 'image/%'
      and lower(media.source_module) in ('fund', 'funds')
      and media.deleted_at is null
  ) then
    raise exception 'QRIS kegiatan harus berasal dari Media Library Dana Kegiatan.' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_fund_activity_qris_media on public.fund_activities;
create trigger validate_fund_activity_qris_media
  before insert or update of payment_config_override on public.fund_activities
  for each row execute function public.validate_fund_activity_qris();

revoke all on function public.validate_fund_activity_qris() from public;

-- Archived announcements remain public records, so their public attachment
-- must remain readable after the display window ends.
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
      and activity.payment_config_override ->> 'qris_media_id' = p_media_id::text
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

revoke all on function public.is_media_publicly_referenced(uuid) from public;
grant execute on function public.is_media_publicly_referenced(uuid) to anon, authenticated;

create or replace view public.public_aspirations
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

revoke all on table public.public_aspirations from public;
grant select on table public.public_aspirations to anon, authenticated;

-- Iframes are limited to the official Google Maps embed endpoint. Existing
-- invalid values are cleared instead of remaining active after hardening.
update public.system_settings
set map_config = jsonb_set(coalesce(map_config, '{}'::jsonb), '{embed_url}', '""'::jsonb, true)
where nullif(btrim(coalesce(map_config ->> 'embed_url', '')), '') is not null
  and map_config ->> 'embed_url' !~* '^https://(www|maps)\.google\.(com|co\.id)/maps/embed([/?]|$)';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'system_settings_google_maps_embed_only'
      and conrelid = 'public.system_settings'::regclass
  ) then
    alter table public.system_settings
      add constraint system_settings_google_maps_embed_only
      check (
        nullif(btrim(coalesce(map_config ->> 'embed_url', '')), '') is null
        or map_config ->> 'embed_url' ~* '^https://(www|maps)\.google\.(com|co\.id)/maps/embed([/?]|$)'
      );
  end if;
end;
$$;

commit;
