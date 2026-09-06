begin;

create table if not exists public.agenda_checkin_requests (
  id uuid primary key default gen_random_uuid(),
  agenda_id uuid not null references public.agendas(id) on delete restrict,
  house_id uuid not null references public.houses(id) on delete restrict,
  status text not null default 'pending',
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agenda_checkin_requests_status_valid check (status in ('pending', 'accepted', 'rejected')),
  constraint agenda_checkin_requests_review_metadata check (
    (status = 'pending' and reviewed_at is null and reviewed_by is null)
    or (status in ('accepted', 'rejected') and reviewed_at is not null)
  )
);

create unique index if not exists agenda_checkin_requests_agenda_house_unique_idx
  on public.agenda_checkin_requests (agenda_id, house_id);
create index if not exists agenda_checkin_requests_pending_idx
  on public.agenda_checkin_requests (agenda_id, requested_at desc)
  where status = 'pending';

alter table public.agenda_checkin_requests enable row level security;
alter table public.agenda_checkin_requests force row level security;
revoke all on table public.agenda_checkin_requests from anon, authenticated;

drop trigger if exists set_agenda_checkin_request_updated_at on public.agenda_checkin_requests;
create trigger set_agenda_checkin_request_updated_at
  before update on public.agenda_checkin_requests
  for each row execute function public.set_updated_at();

drop trigger if exists audit_agenda_checkin_requests on public.agenda_checkin_requests;
create trigger audit_agenda_checkin_requests
  after insert or update or delete on public.agenda_checkin_requests
  for each row execute function public.write_audit_log('attendance');

-- QR issuance is an attendance operation, while all other agenda changes keep
-- the existing agenda.update/agenda.delete enforcement from hardening.
drop trigger if exists "10_enforce_soft_delete" on public.agendas;
create trigger "10_enforce_soft_delete"
  before update on public.agendas
  for each row execute function public.enforce_soft_delete_permissions(
    'agenda.update',
    'agenda.delete',
    'qr_token_hash',
    'attendance.manage'
  );

create or replace function public.generate_agenda_reference_code(
  p_category text,
  p_start_at timestamptz,
  p_exclude_agenda_id uuid default null
)
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  normalized_category text := upper(regexp_replace(coalesce(p_category, ''), '[^a-zA-Z0-9]+', '', 'g'));
  date_part text;
  candidate text;
  suffix integer := 1;
begin
  if normalized_category = '' then
    raise exception 'Kategori agenda wajib diisi.' using errcode = '22023';
  end if;

  if p_start_at is null then
    raise exception 'Waktu mulai agenda wajib diisi.' using errcode = '22023';
  end if;

  date_part := to_char(p_start_at at time zone 'Asia/Jakarta', 'DD-MM-YYYY');
  candidate := 'NRBD-' || left(normalized_category, 24) || '-' || date_part;

  while exists (
    select 1
    from public.agendas
    where reference_code = candidate
      and id is distinct from p_exclude_agenda_id
  ) loop
    suffix := suffix + 1;
    candidate := 'NRBD-' || left(normalized_category, 20) || suffix::text || '-' || date_part;
  end loop;

  return candidate;
end;
$$;

revoke all on function public.generate_agenda_reference_code(text, timestamptz, uuid) from public;

create or replace function public.save_agenda(
  p_agenda_id uuid,
  p_category text,
  p_title text,
  p_slug text,
  p_description text,
  p_location text,
  p_person_in_charge text,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_recurrence_config jsonb,
  p_is_public boolean
)
returns public.agendas
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  existing_agenda public.agendas%rowtype;
  saved_agenda public.agendas%rowtype;
  generated_reference text;
  normalized_slug text := lower(btrim(coalesce(p_slug, '')));
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;

  if p_agenda_id is null then
    if not public.has_permission('agenda.create') then
      raise exception 'Hak akses membuat agenda tidak tersedia.' using errcode = '42501';
    end if;
  elsif not public.has_permission('agenda.update') then
    raise exception 'Hak akses mengubah agenda tidak tersedia.' using errcode = '42501';
  end if;

  if char_length(btrim(coalesce(p_title, ''))) < 3 then
    raise exception 'Judul agenda minimal 3 karakter.' using errcode = '22023';
  end if;
  if normalized_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Slug agenda tidak valid.' using errcode = '22023';
  end if;
  if btrim(coalesce(p_location, '')) = '' or btrim(coalesce(p_person_in_charge, '')) = '' then
    raise exception 'Lokasi dan penanggung jawab wajib diisi.' using errcode = '22023';
  end if;
  if p_start_at is null or p_end_at is null or p_end_at <= p_start_at then
    raise exception 'Waktu selesai harus setelah waktu mulai.' using errcode = '22023';
  end if;
  if p_recurrence_config is not null and jsonb_typeof(p_recurrence_config) <> 'object' then
    raise exception 'Konfigurasi agenda berulang tidak valid.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    left(upper(regexp_replace(coalesce(p_category, ''), '[^a-zA-Z0-9]+', '', 'g')), 20)
      || ':' || to_char(p_start_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD'),
    0
  ));

  if p_agenda_id is not null then
    select * into existing_agenda
    from public.agendas
    where id = p_agenda_id
      and deleted_at is null
    for update;

    if existing_agenda.id is null then
      raise exception 'Agenda tidak ditemukan.' using errcode = 'P0002';
    end if;
  end if;

  generated_reference := public.generate_agenda_reference_code(p_category, p_start_at, p_agenda_id);

  if p_agenda_id is null then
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
      is_public,
      created_by
    ) values (
      generated_reference,
      btrim(p_title),
      normalized_slug,
      btrim(coalesce(p_description, '')),
      btrim(p_location),
      btrim(p_person_in_charge),
      p_start_at,
      p_end_at,
      p_recurrence_config,
      coalesce(p_is_public, true),
      auth.uid()
    ) returning * into saved_agenda;
  else
    update public.agendas
    set reference_code = generated_reference,
        title = btrim(p_title),
        slug = normalized_slug,
        description = btrim(coalesce(p_description, '')),
        location = btrim(p_location),
        person_in_charge = btrim(p_person_in_charge),
        start_at = p_start_at,
        end_at = p_end_at,
        recurrence_config = p_recurrence_config,
        is_public = coalesce(p_is_public, true)
    where id = p_agenda_id
    returning * into saved_agenda;
  end if;

  return saved_agenda;
end;
$$;

revoke all on function public.save_agenda(uuid, text, text, text, text, text, text, timestamptz, timestamptz, jsonb, boolean) from public;
grant execute on function public.save_agenda(uuid, text, text, text, text, text, text, timestamptz, timestamptz, jsonb, boolean) to authenticated;

create or replace function public.soft_delete_agenda(p_agenda_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('agenda.delete') then
    raise exception 'Hak akses menghapus agenda tidak tersedia.' using errcode = '42501';
  end if;

  update public.agendas
  set deleted_at = now(), deleted_by = auth.uid()
  where id = p_agenda_id and deleted_at is null;

  if not found then
    raise exception 'Agenda tidak ditemukan.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.soft_delete_agenda(uuid) from public;
grant execute on function public.soft_delete_agenda(uuid) to authenticated;

create or replace function public.save_agenda_minutes_draft(
  p_agenda_id uuid,
  p_draft_content text
)
returns public.agenda_minutes
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  saved_minutes public.agenda_minutes%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('minutes.manage') then
    raise exception 'Hak akses mengelola notulen tidak tersedia.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.agendas where id = p_agenda_id and deleted_at is null) then
    raise exception 'Agenda tidak ditemukan.' using errcode = 'P0002';
  end if;

  insert into public.agenda_minutes (agenda_id, draft_content, updated_by)
  values (p_agenda_id, coalesce(p_draft_content, ''), auth.uid())
  on conflict (agenda_id)
  do update set draft_content = excluded.draft_content, updated_by = auth.uid(), deleted_at = null, deleted_by = null
  returning * into saved_minutes;

  return saved_minutes;
end;
$$;

revoke all on function public.save_agenda_minutes_draft(uuid, text) from public;
grant execute on function public.save_agenda_minutes_draft(uuid, text) to authenticated;

create or replace function public.publish_agenda_minutes(
  p_agenda_id uuid,
  p_content text,
  p_is_public boolean
)
returns public.agenda_minutes
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  saved_minutes public.agenda_minutes%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('minutes.manage') then
    raise exception 'Hak akses menerbitkan notulen tidak tersedia.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.agendas where id = p_agenda_id and deleted_at is null) then
    raise exception 'Agenda tidak ditemukan.' using errcode = 'P0002';
  end if;

  insert into public.agenda_minutes (agenda_id, content, draft_content, is_public, updated_by)
  values (p_agenda_id, coalesce(p_content, ''), coalesce(p_content, ''), coalesce(p_is_public, false), auth.uid())
  on conflict (agenda_id)
  do update set content = excluded.content,
                draft_content = excluded.draft_content,
                is_public = excluded.is_public,
                updated_by = auth.uid(),
                deleted_at = null,
                deleted_by = null
  returning * into saved_minutes;

  return saved_minutes;
end;
$$;

revoke all on function public.publish_agenda_minutes(uuid, text, boolean) from public;
grant execute on function public.publish_agenda_minutes(uuid, text, boolean) to authenticated;

create or replace function public.list_agenda_attendance_directory(p_agenda_id uuid)
returns table (
  house_id uuid,
  house_number text,
  head_name text,
  attendance_id uuid,
  attendance_status text,
  attendance_note text,
  attendance_source text,
  checked_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('attendance.manage') then
    raise exception 'Hak akses melihat absensi tidak tersedia.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.agendas where id = p_agenda_id and deleted_at is null) then
    raise exception 'Agenda tidak ditemukan.' using errcode = 'P0002';
  end if;

  return query
  select
    houses.id,
    houses.house_number,
    household.head_name,
    attendance.id,
    coalesce(attendance.status, 'absent'),
    attendance.note,
    coalesce(attendance.source, 'manual'),
    attendance.checked_at
  from public.houses as houses
  left join lateral (
    select residents.head_name
    from public.resident_households as residents
    where residents.house_id = houses.id
      and residents.is_active
      and residents.deleted_at is null
    order by residents.active_from desc, residents.created_at desc
    limit 1
  ) as household on true
  left join public.attendance_records as attendance
    on attendance.agenda_id = p_agenda_id
   and attendance.house_id = houses.id
   and attendance.deleted_at is null
  where houses.deleted_at is null
    and houses.status <> 'inactive'
  order by substring(houses.house_number from 2)::integer, houses.house_number;
end;
$$;

revoke all on function public.list_agenda_attendance_directory(uuid) from public;
grant execute on function public.list_agenda_attendance_directory(uuid) to authenticated;

create or replace function public.save_agenda_attendance_bulk(
  p_agenda_id uuid,
  p_records jsonb
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  item jsonb;
  item_house_id uuid;
  item_status text;
  item_note text;
  saved_count integer := 0;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('attendance.manage') then
    raise exception 'Hak akses menyimpan absensi tidak tersedia.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.agendas where id = p_agenda_id and deleted_at is null) then
    raise exception 'Agenda tidak ditemukan.' using errcode = 'P0002';
  end if;
  if p_records is null
     or jsonb_typeof(p_records) <> 'array'
     or jsonb_array_length(p_records) > 250 then
    raise exception 'Payload absensi tidak valid.' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(p_records)
  loop
    item_house_id := nullif(item ->> 'house_id', '')::uuid;
    item_status := coalesce(item ->> 'status', 'absent');
    item_note := nullif(btrim(item ->> 'note'), '');

    if item_status not in ('present', 'excused', 'absent') then
      raise exception 'Status absensi tidak valid.' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.houses
      where id = item_house_id and deleted_at is null and status <> 'inactive'
    ) then
      raise exception 'Rumah pada payload absensi tidak valid.' using errcode = '22023';
    end if;

    insert into public.attendance_records (
      agenda_id,
      house_id,
      status,
      checked_at,
      checked_by,
      source,
      note
    ) values (
      p_agenda_id,
      item_house_id,
      item_status,
      case when item_status = 'present' then now() else null end,
      auth.uid(),
      'manual',
      item_note
    )
    on conflict (agenda_id, house_id) where deleted_at is null
    do update set status = excluded.status,
                  checked_at = excluded.checked_at,
                  checked_by = auth.uid(),
                  source = 'manual',
                  note = excluded.note;

    saved_count := saved_count + 1;
  end loop;

  return saved_count;
end;
$$;

revoke all on function public.save_agenda_attendance_bulk(uuid, jsonb) from public;
grant execute on function public.save_agenda_attendance_bulk(uuid, jsonb) to authenticated;

create or replace function public.issue_agenda_qr_token(p_agenda_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  plain_token text := encode(gen_random_bytes(24), 'hex');
begin
  if auth.uid() is null or not public.is_active_account()
     or not (public.has_permission('agenda.update') or public.has_permission('attendance.manage')) then
    raise exception 'Hak akses membuat QR agenda tidak tersedia.' using errcode = '42501';
  end if;

  update public.agendas
  set qr_token_hash = encode(digest(plain_token, 'sha256'), 'hex')
  where id = p_agenda_id and deleted_at is null;

  if not found then
    raise exception 'Agenda tidak ditemukan.' using errcode = 'P0002';
  end if;

  return plain_token;
end;
$$;

revoke all on function public.issue_agenda_qr_token(uuid) from public;
grant execute on function public.issue_agenda_qr_token(uuid) to authenticated;

create or replace function public.submit_agenda_checkin_request(
  p_agenda_slug text,
  p_qr_token text,
  p_house_number text,
  p_honeypot text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  selected_agenda public.agendas%rowtype;
  selected_house public.houses%rowtype;
  request_id uuid;
begin
  if nullif(btrim(coalesce(p_honeypot, '')), '') is not null then
    raise exception 'Permintaan tidak dapat diproses.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_qr_token, '')) < 32 then
    raise exception 'Tautan check-in tidak valid.' using errcode = '22023';
  end if;

  select * into selected_agenda
  from public.agendas
  where slug = lower(btrim(coalesce(p_agenda_slug, '')))
    and is_public
    and deleted_at is null
    and qr_token_hash = encode(digest(p_qr_token, 'sha256'), 'hex')
    and now() between start_at - interval '12 hours' and end_at + interval '2 hours';

  if selected_agenda.id is null then
    raise exception 'Tautan check-in tidak valid atau belum aktif.' using errcode = 'P0002';
  end if;

  select * into selected_house
  from public.houses
  where house_number = upper(regexp_replace(coalesce(p_house_number, ''), '\s+', '', 'g'))
    and status <> 'inactive'
    and deleted_at is null;

  if selected_house.id is null then
    raise exception 'Nomor rumah tidak dapat diproses.' using errcode = 'P0002';
  end if;

  insert into public.agenda_checkin_requests (agenda_id, house_id)
  values (selected_agenda.id, selected_house.id)
  on conflict (agenda_id, house_id)
  do update set status = 'pending',
                requested_at = now(),
                reviewed_at = null,
                reviewed_by = null
  returning id into request_id;

  return request_id;
end;
$$;

revoke all on function public.submit_agenda_checkin_request(text, text, text, text) from public;
grant execute on function public.submit_agenda_checkin_request(text, text, text, text) to anon, authenticated;

create or replace function public.list_agenda_checkin_requests(p_agenda_id uuid)
returns table (
  request_id uuid,
  house_id uuid,
  house_number text,
  head_name text,
  request_status text,
  requested_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('attendance.manage') then
    raise exception 'Hak akses melihat request QR tidak tersedia.' using errcode = '42501';
  end if;

  return query
  select
    requests.id,
    houses.id,
    houses.house_number,
    household.head_name,
    requests.status,
    requests.requested_at
  from public.agenda_checkin_requests as requests
  join public.houses as houses on houses.id = requests.house_id
  left join lateral (
    select residents.head_name
    from public.resident_households as residents
    where residents.house_id = houses.id
      and residents.is_active
      and residents.deleted_at is null
    order by residents.active_from desc, residents.created_at desc
    limit 1
  ) as household on true
  where requests.agenda_id = p_agenda_id
  order by (requests.status = 'pending') desc, requests.requested_at desc;
end;
$$;

revoke all on function public.list_agenda_checkin_requests(uuid) from public;
grant execute on function public.list_agenda_checkin_requests(uuid) to authenticated;

create or replace function public.review_agenda_checkin_request(
  p_request_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  selected_request public.agenda_checkin_requests%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('attendance.manage') then
    raise exception 'Hak akses memvalidasi request QR tidak tersedia.' using errcode = '42501';
  end if;
  if p_accept is null then
    raise exception 'Keputusan request QR wajib diisi.' using errcode = '22023';
  end if;

  select * into selected_request
  from public.agenda_checkin_requests
  where id = p_request_id
    and status = 'pending'
  for update;

  if selected_request.id is null then
    raise exception 'Request QR tidak ditemukan atau sudah ditinjau.' using errcode = 'P0002';
  end if;

  update public.agenda_checkin_requests
  set status = case when p_accept then 'accepted' else 'rejected' end,
      reviewed_at = now(),
      reviewed_by = auth.uid()
  where id = selected_request.id;

  if p_accept then
    insert into public.attendance_records (
      agenda_id,
      house_id,
      status,
      checked_at,
      checked_by,
      source,
      note
    ) values (
      selected_request.agenda_id,
      selected_request.house_id,
      'present',
      now(),
      auth.uid(),
      'qr',
      'Divalidasi dari QR check-in request.'
    )
    on conflict (agenda_id, house_id) where deleted_at is null
    do update set status = 'present',
                  checked_at = now(),
                  checked_by = auth.uid(),
                  source = 'qr',
                  note = 'Divalidasi dari QR check-in request.';
  end if;
end;
$$;

revoke all on function public.review_agenda_checkin_request(uuid, boolean) from public;
grant execute on function public.review_agenda_checkin_request(uuid, boolean) to authenticated;

commit;
