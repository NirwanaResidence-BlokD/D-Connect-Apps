begin;

-- Bulk resident import remains explicitly assignable by Superadmin. It is not
-- granted to a default role because the PRD identifies Superadmin as the
-- operator for the initial Data Warga import.

insert into public.permissions (key, description)
values ('residents.import', 'Mengimpor Data Warga secara massal')
on conflict (key) do update
set description = excluded.description;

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
  if auth.uid() is null
    or not public.is_active_account()
    or not public.has_permission('residents.import')
    or not public.has_permission('residents.create')
  then
    raise exception 'Hak akses import Data Warga tidak tersedia.' using errcode = '42501';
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

notify pgrst, 'reload schema';

commit;
