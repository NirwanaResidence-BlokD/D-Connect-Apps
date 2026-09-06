begin;

-- Auth users may predate the database baseline. Preserve existing profile choices
-- while ensuring every existing account can participate in RBAC bootstrap.
insert into public.profiles (id, email, display_name)
select
  users.id,
  coalesce(users.email, users.id::text || '@invalid.local'),
  coalesce(
    nullif(btrim(users.raw_user_meta_data ->> 'display_name'), ''),
    split_part(coalesce(users.email, 'Pengurus'), '@', 1)
  )
from auth.users as users
on conflict (id) do update
  set email = excluded.email,
      display_name = case
        when btrim(public.profiles.display_name) = '' then excluded.display_name
        else public.profiles.display_name
      end,
      updated_at = case
        when public.profiles.email is distinct from excluded.email then now()
        else public.profiles.updated_at
      end;

-- Module viewers only see live rows. Trash managers retain visibility for restore.
drop policy if exists houses_select_authorized on public.houses;
create policy houses_select_authorized
  on public.houses for select to authenticated
  using (
    (
      deleted_at is null
      and (
        public.has_permission('residents.view')
        or public.has_permission('attendance.manage')
        or public.has_permission('dues.view')
      )
    )
    or public.has_permission('trash.manage')
  );

drop policy if exists resident_households_select_authorized on public.resident_households;
create policy resident_households_select_authorized
  on public.resident_households for select to authenticated
  using (
    (deleted_at is null and public.has_permission('residents.view'))
    or public.has_permission('trash.manage')
  );

drop policy if exists dues_categories_select_authorized on public.dues_categories;
create policy dues_categories_select_authorized
  on public.dues_categories for select to authenticated
  using (
    (deleted_at is null and public.has_permission('dues.view'))
    or public.has_permission('trash.manage')
  );

drop policy if exists dues_period_rates_select_authorized on public.dues_period_rates;
create policy dues_period_rates_select_authorized
  on public.dues_period_rates for select to authenticated
  using (
    (deleted_at is null and public.has_permission('dues.view'))
    or public.has_permission('trash.manage')
  );

drop policy if exists dues_payments_select_authorized on public.dues_payments;
create policy dues_payments_select_authorized
  on public.dues_payments for select to authenticated
  using (
    (deleted_at is null and public.has_permission('dues.view'))
    or public.has_permission('trash.manage')
  );

-- UPDATE cannot target an already deleted row unless the actor manages Trash.
-- WITH CHECK still permits an authorized live-to-deleted transition; the
-- soft-delete trigger remains the final field-level authorization layer.
drop policy if exists houses_update_authorized on public.houses;
create policy houses_update_authorized
  on public.houses for update to authenticated
  using (
    (
      deleted_at is null
      and (
        public.has_permission('residents.update')
        or public.has_permission('residents.delete')
      )
    )
    or public.has_permission('trash.manage')
  )
  with check (
    (
      deleted_at is null
      and public.has_permission('residents.update')
    )
    or (
      deleted_at is not null
      and public.has_permission('residents.delete')
    )
    or public.has_permission('trash.manage')
  );

drop policy if exists resident_households_update_authorized on public.resident_households;
create policy resident_households_update_authorized
  on public.resident_households for update to authenticated
  using (
    (
      deleted_at is null
      and (
        public.has_permission('residents.update')
        or public.has_permission('residents.delete')
      )
    )
    or public.has_permission('trash.manage')
  )
  with check (
    (
      deleted_at is null
      and public.has_permission('residents.update')
    )
    or (
      deleted_at is not null
      and public.has_permission('residents.delete')
    )
    or public.has_permission('trash.manage')
  );

drop policy if exists dues_categories_update_authorized on public.dues_categories;
create policy dues_categories_update_authorized
  on public.dues_categories for update to authenticated
  using (
    (deleted_at is null and public.has_permission('dues.manage'))
    or public.has_permission('trash.manage')
  )
  with check (
    public.has_permission('dues.manage')
    or public.has_permission('trash.manage')
  );

drop policy if exists dues_period_rates_update_authorized on public.dues_period_rates;
create policy dues_period_rates_update_authorized
  on public.dues_period_rates for update to authenticated
  using (
    (deleted_at is null and public.has_permission('dues.manage'))
    or public.has_permission('trash.manage')
  )
  with check (
    public.has_permission('dues.manage')
    or public.has_permission('trash.manage')
  );

drop policy if exists dues_payments_update_authorized on public.dues_payments;
create policy dues_payments_update_authorized
  on public.dues_payments for update to authenticated
  using (
    (deleted_at is null and public.has_permission('dues.manage'))
    or public.has_permission('trash.manage')
  )
  with check (
    public.has_permission('dues.manage')
    or public.has_permission('trash.manage')
  );

create or replace function public.save_resident_house(
  p_house_number text,
  p_status text,
  p_participates_waste_fee boolean,
  p_house_id uuid default null,
  p_household_id uuid default null,
  p_head_name text default null,
  p_whatsapp text default null,
  p_emergency_contact text default null,
  p_spouse_count integer default 0,
  p_spouse_data jsonb default '[]'::jsonb,
  p_children_count integer default 0,
  p_family_data jsonb default '{}'::jsonb,
  p_active_from date default null,
  p_record_replacement boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  normalized_house_number text := upper(btrim(coalesce(p_house_number, '')));
  normalized_status text := lower(btrim(coalesce(p_status, '')));
  normalized_head_name text := nullif(btrim(coalesce(p_head_name, '')), '');
  effective_active_from date := coalesce(
    p_active_from,
    (now() at time zone 'Asia/Jakarta')::date
  );
  effective_close_date date := (now() at time zone 'Asia/Jakarta')::date;
  needs_household boolean;
  house_row public.houses%rowtype;
  active_household public.resident_households%rowtype;
  result_household public.resident_households%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;

  if normalized_house_number !~ '^D[1-9][0-9]*$' then
    raise exception 'Nomor rumah harus menggunakan format D1, D2, D3, dan seterusnya.'
      using errcode = '22023';
  end if;

  if normalized_status not in ('occupied', 'vacant', 'rented', 'inactive') then
    raise exception 'Status rumah tidak valid.' using errcode = '22023';
  end if;

  if coalesce(p_spouse_count, 0) < 0 or coalesce(p_children_count, 0) < 0 then
    raise exception 'Jumlah pasangan dan anggota keluarga tidak boleh negatif.'
      using errcode = '22023';
  end if;

  if jsonb_typeof(coalesce(p_spouse_data, '[]'::jsonb)) <> 'array' then
    raise exception 'Data pasangan harus berupa array.' using errcode = '22023';
  end if;

  if jsonb_typeof(coalesce(p_family_data, '{}'::jsonb)) <> 'object' then
    raise exception 'Data keluarga harus berupa object.' using errcode = '22023';
  end if;

  needs_household := normalized_status in ('occupied', 'rented');
  if needs_household and normalized_head_name is null then
    raise exception 'Nama kepala keluarga wajib untuk rumah dihuni atau disewakan.'
      using errcode = '22023';
  end if;

  -- Serialize creates and renames that target the same normalized house number.
  perform pg_advisory_xact_lock(hashtextextended(normalized_house_number, 0));

  if p_house_id is null then
    if not public.has_permission('residents.create') then
      raise exception 'Hak akses tambah Data Warga tidak tersedia.' using errcode = '42501';
    end if;

    insert into public.houses (
      house_number,
      status,
      participates_waste_fee,
      created_by
    ) values (
      normalized_house_number,
      normalized_status,
      coalesce(p_participates_waste_fee, false),
      auth.uid()
    )
    returning * into house_row;
  else
    if not public.has_permission('residents.update') then
      raise exception 'Hak akses ubah Data Warga tidak tersedia.' using errcode = '42501';
    end if;

    select *
      into house_row
    from public.houses
    where id = p_house_id
      and deleted_at is null
    for update;

    if not found then
      raise exception 'Data rumah tidak ditemukan atau sudah dihapus.' using errcode = 'P0002';
    end if;

    update public.houses
      set house_number = normalized_house_number,
          status = normalized_status,
          participates_waste_fee = coalesce(p_participates_waste_fee, false)
      where id = house_row.id
      returning * into house_row;
  end if;

  if p_household_id is not null then
    select *
      into active_household
    from public.resident_households
    where id = p_household_id
      and house_id = house_row.id
      and is_active
      and deleted_at is null
    for update;

    if not found then
      raise exception 'Data penghuni aktif tidak ditemukan pada rumah tersebut.' using errcode = 'P0002';
    end if;
  else
    select *
      into active_household
    from public.resident_households
    where house_id = house_row.id
      and is_active
      and deleted_at is null
    order by active_from desc, created_at desc
    limit 1
    for update;
  end if;

  if not needs_household then
    if active_household.id is not null then
      if effective_close_date < active_household.active_from then
        raise exception 'Tanggal akhir penghuni tidak boleh sebelum tanggal mulai.'
          using errcode = '22023';
      end if;

      update public.resident_households
        set is_active = false,
            active_until = effective_close_date
        where id = active_household.id
        returning * into result_household;
    end if;

    return jsonb_build_object(
      'house', to_jsonb(house_row),
      'household', null
    );
  end if;

  if active_household.id is null then
    if not public.has_permission('residents.create') then
      raise exception 'Hak akses tambah penghuni tidak tersedia.' using errcode = '42501';
    end if;

    insert into public.resident_households (
      house_id,
      head_name,
      whatsapp,
      emergency_contact,
      spouse_count,
      spouse_data,
      children_count,
      family_data,
      active_from,
      active_until,
      is_active,
      created_by
    ) values (
      house_row.id,
      normalized_head_name,
      nullif(btrim(coalesce(p_whatsapp, '')), ''),
      nullif(btrim(coalesce(p_emergency_contact, '')), ''),
      coalesce(p_spouse_count, 0),
      coalesce(p_spouse_data, '[]'::jsonb),
      coalesce(p_children_count, 0),
      coalesce(p_family_data, '{}'::jsonb),
      effective_active_from,
      null,
      true,
      auth.uid()
    )
    returning * into result_household;
  elsif coalesce(p_record_replacement, false) then
    if not public.has_permission('residents.create') then
      raise exception 'Hak akses tambah penghuni pengganti tidak tersedia.' using errcode = '42501';
    end if;

    if effective_active_from < active_household.active_from then
      raise exception 'Tanggal mulai penghuni baru tidak boleh sebelum penghuni lama.'
        using errcode = '22023';
    end if;

    update public.resident_households
      set is_active = false,
          active_until = effective_active_from
      where id = active_household.id;

    insert into public.resident_households (
      house_id,
      head_name,
      whatsapp,
      emergency_contact,
      spouse_count,
      spouse_data,
      children_count,
      family_data,
      active_from,
      active_until,
      is_active,
      created_by
    ) values (
      house_row.id,
      normalized_head_name,
      nullif(btrim(coalesce(p_whatsapp, '')), ''),
      nullif(btrim(coalesce(p_emergency_contact, '')), ''),
      coalesce(p_spouse_count, 0),
      coalesce(p_spouse_data, '[]'::jsonb),
      coalesce(p_children_count, 0),
      coalesce(p_family_data, '{}'::jsonb),
      effective_active_from,
      null,
      true,
      auth.uid()
    )
    returning * into result_household;
  else
    update public.resident_households
      set head_name = normalized_head_name,
          whatsapp = nullif(btrim(coalesce(p_whatsapp, '')), ''),
          emergency_contact = nullif(btrim(coalesce(p_emergency_contact, '')), ''),
          spouse_count = coalesce(p_spouse_count, 0),
          spouse_data = coalesce(p_spouse_data, '[]'::jsonb),
          children_count = coalesce(p_children_count, 0),
          family_data = coalesce(p_family_data, '{}'::jsonb),
          active_from = effective_active_from,
          active_until = null,
          is_active = true
      where id = active_household.id
      returning * into result_household;
  end if;

  return jsonb_build_object(
    'house', to_jsonb(house_row),
    'household', to_jsonb(result_household)
  );
end;
$$;

revoke all on function public.save_resident_house(
  text, text, boolean, uuid, uuid, text, text, text,
  integer, jsonb, integer, jsonb, date, boolean
) from public;
grant execute on function public.save_resident_house(
  text, text, boolean, uuid, uuid, text, text, text,
  integer, jsonb, integer, jsonb, date, boolean
) to authenticated;

create or replace function public.soft_delete_resident_house(p_house_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  house_row public.houses%rowtype;
  deleted_timestamp timestamptz := now();
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;

  if not public.has_permission('residents.delete') then
    raise exception 'Hak akses hapus Data Warga tidak tersedia.' using errcode = '42501';
  end if;

  select *
    into house_row
  from public.houses
  where id = p_house_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Data rumah tidak ditemukan atau sudah dihapus.' using errcode = 'P0002';
  end if;

  update public.resident_households
    set deleted_at = deleted_timestamp
    where house_id = house_row.id
      and deleted_at is null;

  update public.houses
    set deleted_at = deleted_timestamp
    where id = house_row.id;
end;
$$;

revoke all on function public.soft_delete_resident_house(uuid) from public;
grant execute on function public.soft_delete_resident_house(uuid) to authenticated;

create or replace function public.import_resident_houses(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  input_row jsonb;
  duplicate_house_number text;
  database_house_number text;
  imported_result jsonb;
  imported_ids jsonb := '[]'::jsonb;
  imported_count integer := 0;
begin
  if auth.uid() is null or not public.is_active_account() or not public.is_superadmin() then
    raise exception 'Import Data Warga hanya tersedia untuk Superadmin.' using errcode = '42501';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Payload import harus berupa array JSON.' using errcode = '22023';
  end if;

  if jsonb_array_length(p_rows) = 0 then
    raise exception 'Payload import tidak boleh kosong.' using errcode = '22023';
  end if;

  if jsonb_array_length(p_rows) > 1000 then
    raise exception 'Maksimal 1000 rumah dapat diimpor dalam satu proses.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_rows) as rows(value)
    where jsonb_typeof(rows.value) <> 'object'
  ) then
    raise exception 'Setiap item import harus berupa object JSON.' using errcode = '22023';
  end if;

  select upper(btrim(rows.value ->> 'house_number'))
    into duplicate_house_number
  from jsonb_array_elements(p_rows) as rows(value)
  group by upper(btrim(rows.value ->> 'house_number'))
  having count(*) > 1
  limit 1;

  if duplicate_house_number is not null then
    raise exception 'Nomor rumah % muncul lebih dari sekali pada file import.', duplicate_house_number
      using errcode = '23505';
  end if;

  select houses.house_number
    into database_house_number
  from public.houses as houses
  join jsonb_array_elements(p_rows) as rows(value)
    on houses.house_number = upper(btrim(rows.value ->> 'house_number'))
  limit 1;

  if database_house_number is not null then
    raise exception 'Nomor rumah % sudah tersedia di database.', database_house_number
      using errcode = '23505';
  end if;

  for input_row in
    select value from jsonb_array_elements(p_rows)
  loop
    imported_result := public.save_resident_house(
      p_house_number => input_row ->> 'house_number',
      p_status => coalesce(input_row ->> 'status', 'occupied'),
      p_participates_waste_fee => coalesce((input_row ->> 'participates_waste_fee')::boolean, false),
      p_head_name => input_row ->> 'head_name',
      p_whatsapp => input_row ->> 'whatsapp',
      p_emergency_contact => input_row ->> 'emergency_contact',
      p_spouse_count => coalesce((input_row ->> 'spouse_count')::integer, 0),
      p_spouse_data => coalesce(input_row -> 'spouse_data', '[]'::jsonb),
      p_children_count => coalesce((input_row ->> 'children_count')::integer, 0),
      p_family_data => coalesce(input_row -> 'family_data', '{}'::jsonb),
      p_active_from => coalesce(
        (input_row ->> 'active_from')::date,
        (now() at time zone 'Asia/Jakarta')::date
      ),
      p_record_replacement => false
    );

    imported_count := imported_count + 1;
    imported_ids := imported_ids || jsonb_build_array(imported_result #>> '{house,id}');
  end loop;

  return jsonb_build_object(
    'imported_count', imported_count,
    'house_ids', imported_ids
  );
end;
$$;

revoke all on function public.import_resident_houses(jsonb) from public;
grant execute on function public.import_resident_houses(jsonb) to authenticated;

create or replace function public.list_dues_house_directory()
returns table (
  house_id uuid,
  house_number text,
  status text,
  participates_waste_fee boolean,
  head_name text,
  whatsapp text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('dues.view') then
    raise exception 'Hak akses melihat direktori Iuran tidak tersedia.' using errcode = '42501';
  end if;

  return query
  select
    houses.id,
    houses.house_number,
    houses.status,
    houses.participates_waste_fee,
    household.head_name,
    household.whatsapp
  from public.houses as houses
  left join lateral (
    select residents.head_name, residents.whatsapp
    from public.resident_households as residents
    where residents.house_id = houses.id
      and residents.is_active
      and residents.deleted_at is null
    order by residents.active_from desc, residents.created_at desc
    limit 1
  ) as household on true
  where houses.deleted_at is null
    and houses.status <> 'inactive'
  order by
    substring(houses.house_number from 2)::integer,
    houses.house_number;
end;
$$;

revoke all on function public.list_dues_house_directory() from public;
grant execute on function public.list_dues_house_directory() to authenticated;

create or replace function public.record_dues_payments(
  p_house_id uuid,
  p_category_id uuid,
  p_periods date[],
  p_paid_at timestamptz,
  p_payment_method text,
  p_note text default null
)
returns setof public.dues_payments
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  house_row public.houses%rowtype;
  category_row public.dues_categories%rowtype;
  inserted_payment public.dues_payments%rowtype;
  target_period date;
  period_amount numeric(14,2);
  payment_batch_id uuid := gen_random_uuid();
  period_count integer;
  distinct_period_count integer;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('dues.manage') then
    raise exception 'Hak akses kelola Iuran tidak tersedia.' using errcode = '42501';
  end if;

  if p_periods is null or cardinality(p_periods) = 0 then
    raise exception 'Pilih setidaknya satu periode pembayaran.' using errcode = '22023';
  end if;

  select count(*), count(distinct periods.period)
    into period_count, distinct_period_count
  from unnest(p_periods) as periods(period);

  if period_count <> distinct_period_count then
    raise exception 'Periode pembayaran tidak boleh duplikat.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_periods) as periods(period)
    where periods.period is null
      or periods.period <> date_trunc('month', periods.period)::date
  ) then
    raise exception 'Setiap periode harus menggunakan tanggal pertama pada bulan tersebut.'
      using errcode = '22023';
  end if;

  if lower(btrim(coalesce(p_payment_method, ''))) not in ('cash', 'transfer') then
    raise exception 'Metode pembayaran harus cash atau transfer.' using errcode = '22023';
  end if;

  select *
    into house_row
  from public.houses
  where id = p_house_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Data rumah tidak ditemukan atau sudah dihapus.' using errcode = 'P0002';
  end if;

  if house_row.status = 'inactive' then
    raise exception 'Pembayaran tidak dapat dicatat untuk rumah nonaktif.' using errcode = '22023';
  end if;

  select *
    into category_row
  from public.dues_categories
  where id = p_category_id
    and is_active
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Jenis iuran tidak ditemukan atau sudah nonaktif.' using errcode = 'P0002';
  end if;

  if category_row.type = 'waste' and not house_row.participates_waste_fee then
    raise exception 'Rumah ini tidak mengikuti Iuran Sampah.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_periods) as periods(period)
    where periods.period < date_trunc('month', category_row.active_from)::date
  ) then
    raise exception 'Periode pembayaran mendahului periode aktif jenis iuran.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.dues_payments as payments
    where payments.house_id = house_row.id
      and payments.category_id = category_row.id
      and payments.period = any(p_periods)
      and payments.deleted_at is null
  ) then
    raise exception 'Salah satu periode yang dipilih sudah tercatat Lunas.' using errcode = '23505';
  end if;

  for target_period in
    select periods.period
    from unnest(p_periods) as periods(period)
    order by periods.period
  loop
    period_amount := null;

    select rates.amount
      into period_amount
    from public.dues_period_rates as rates
    where rates.category_id = category_row.id
      and rates.period <= target_period
      and rates.deleted_at is null
    order by rates.period desc
    limit 1;

    period_amount := coalesce(period_amount, category_row.default_amount);
    if period_amount <= 0 then
      raise exception 'Nominal iuran untuk periode % harus lebih besar dari nol.', target_period
        using errcode = '22023';
    end if;

    insert into public.dues_payments (
      house_id,
      category_id,
      period,
      amount,
      paid_at,
      payment_method,
      note,
      batch_id,
      recorded_by
    ) values (
      house_row.id,
      category_row.id,
      target_period,
      period_amount,
      coalesce(p_paid_at, now()),
      lower(btrim(p_payment_method)),
      nullif(btrim(coalesce(p_note, '')), ''),
      payment_batch_id,
      auth.uid()
    )
    returning * into inserted_payment;

    return next inserted_payment;
  end loop;

  return;
end;
$$;

revoke all on function public.record_dues_payments(uuid, uuid, date[], timestamptz, text, text) from public;
grant execute on function public.record_dues_payments(uuid, uuid, date[], timestamptz, text, text) to authenticated;

create or replace function public.correct_dues_payment(p_payment_id uuid)
returns public.dues_payments
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  payment_row public.dues_payments%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('dues.manage') then
    raise exception 'Hak akses koreksi Iuran tidak tersedia.' using errcode = '42501';
  end if;

  select *
    into payment_row
  from public.dues_payments
  where id = p_payment_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Pembayaran tidak ditemukan atau sudah dikoreksi.' using errcode = 'P0002';
  end if;

  update public.dues_payments
    set deleted_at = now()
    where id = payment_row.id
    returning * into payment_row;

  return payment_row;
end;
$$;

revoke all on function public.correct_dues_payment(uuid) from public;
grant execute on function public.correct_dues_payment(uuid) to authenticated;

create or replace function public.set_dues_period_rate(
  p_category_id uuid,
  p_period date,
  p_amount numeric
)
returns public.dues_period_rates
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  category_row public.dues_categories%rowtype;
  rate_row public.dues_period_rates%rowtype;
  normalized_amount numeric(14,2) := p_amount;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_permission('dues.manage') then
    raise exception 'Hak akses kelola nominal Iuran tidak tersedia.' using errcode = '42501';
  end if;

  if p_period is null or p_period <> date_trunc('month', p_period)::date then
    raise exception 'Periode nominal harus menggunakan tanggal pertama pada bulan tersebut.'
      using errcode = '22023';
  end if;

  if normalized_amount is null or normalized_amount <= 0 then
    raise exception 'Nominal iuran harus lebih besar dari nol.' using errcode = '22023';
  end if;

  select *
    into category_row
  from public.dues_categories
  where id = p_category_id
    and is_active
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Jenis iuran tidak ditemukan atau sudah nonaktif.' using errcode = 'P0002';
  end if;

  if p_period < date_trunc('month', category_row.active_from)::date then
    raise exception 'Periode nominal mendahului periode aktif jenis iuran.' using errcode = '22023';
  end if;

  -- The partial unique index and category row lock make this upsert race-safe.
  select *
    into rate_row
  from public.dues_period_rates
  where category_id = category_row.id
    and period = p_period
    and deleted_at is null
  for update;

  if found then
    update public.dues_period_rates
      set amount = normalized_amount
      where id = rate_row.id
      returning * into rate_row;
  else
    insert into public.dues_period_rates (
      category_id,
      period,
      amount,
      created_by
    ) values (
      category_row.id,
      p_period,
      normalized_amount,
      auth.uid()
    )
    returning * into rate_row;
  end if;

  -- Existing dues_payments rows intentionally keep their recorded amount snapshot.
  return rate_row;
end;
$$;

revoke all on function public.set_dues_period_rate(uuid, date, numeric) from public;
grant execute on function public.set_dues_period_rate(uuid, date, numeric) to authenticated;

commit;
