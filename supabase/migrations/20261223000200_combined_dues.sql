begin;

-- One cutover, no historical rewrites. NULL policy means awaiting a decision.
create table public.combined_dues_policy (
  effective date primary key check (effective = date '2027-01-01'),
  exempt_ids uuid[] not null,
  amount numeric(14,0) not null check (amount > 0),
  approved_at timestamptz not null default now(),
  approved_by uuid not null references auth.users(id)
);
alter table public.combined_dues_policy enable row level security;
revoke all on public.combined_dues_policy from public, anon, authenticated;

create function public.combined_dues_exemptions() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select exempt_ids from public.combined_dues_policy
  where public.is_active_account() and public.has_permission('dues.view')
$$;
revoke all on function public.combined_dues_exemptions() from public,anon;
grant execute on function public.combined_dues_exemptions() to authenticated;

create function public.start_combined_dues(p_amount numeric, p_exempt uuid[], p_accept_advances boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  cash_id uuid;
begin
  if auth.uid() is null or not coalesce(public.is_active_account() and public.is_superadmin()
    and public.has_permission('dues.manage') and public.has_permission('dues.view'),false) then
    raise exception 'Hanya superadmin pengelola iuran.' using errcode='42501';
  end if;
  if (now() at time zone 'Asia/Jakarta')::date < date '2027-01-09' or p_accept_advances is not true then
    raise exception 'Konfirmasi keputusan rapat dan pembayaran di muka terlebih dahulu.';
  end if;
  if p_amount is null or p_amount not between 1 and 999999999999 or p_amount <> trunc(p_amount)
     or p_exempt is null or cardinality(p_exempt) <> (select count(*) from public.houses
       where id=any(p_exempt) and deleted_at is null and status <> 'inactive') then
    raise exception 'Nominal atau daftar rumah tidak valid.';
  end if;
  select id into strict cash_id from public.dues_categories
    where type='monthly_cash' and is_active and deleted_at is null for update;
  if exists(select 1 from public.dues_payments p where p.period >= date '2027-01-01' and p.deleted_at is null
    and (p.house_id=any(p_exempt) or not exists(select 1 from public.dues_payments c
      where c.house_id=p.house_id and c.period=p.period and c.category_id=cash_id and c.deleted_at is null))) then
    raise exception 'Periksa pembayaran rumah bebas iuran atau pembayaran sampah tanpa kas.';
  end if;
  insert into public.combined_dues_policy(effective,exempt_ids,amount,approved_by)
  values ('2027-01-01',p_exempt,p_amount,auth.uid());
  perform public.set_dues_period_rate(cash_id,'2027-01-01',p_amount);
end $$;
revoke all on function public.start_combined_dues(numeric,uuid[],boolean) from public,anon;
grant execute on function public.start_combined_dues(numeric,uuid[],boolean) to authenticated;

create function public.guard_combined_dues() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  exempt uuid[];
begin
  if new.period < date '2027-01-01' or new.deleted_at is not null then return new; end if;
  select exempt_ids into exempt from public.combined_dues_policy;
  if exempt is null then raise exception 'Iuran gabungan menunggu keputusan rapat.'; end if;
  if not exists(select 1 from public.dues_categories where id=new.category_id and type='monthly_cash') then
    raise exception 'Iuran sampah sudah digabung dengan kas.';
  end if;
  if tg_table_name='dues_payments' then
    if new.house_id=any(exempt) then raise exception 'Rumah bebas iuran.'; end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_combined_dues() from public,anon,authenticated;
create trigger check_combined_payment before insert or update of house_id,category_id,period,deleted_at
on public.dues_payments for each row execute function public.guard_combined_dues();
create trigger check_combined_rate before insert or update of category_id,period,amount,deleted_at
on public.dues_period_rates for each row execute function public.guard_combined_dues();

-- Retain the original public columns and grants, expose no names or internal IDs.
create view dconnect_public_projection.combined_dues_flags with (security_barrier=true) as
select h.house_number, h.id=any(p.exempt_ids) as exempt
from public.houses h cross join public.combined_dues_policy p where h.deleted_at is null;
revoke all on dconnect_public_projection.combined_dues_flags from public;
grant select on dconnect_public_projection.combined_dues_flags to anon,authenticated,service_role;
create or replace view public.public_dues_status with (security_invoker=true,security_barrier=true) as
select d.*, case when d.period < date '2027-01-01' then null
  when f.exempt is null then 'pending' when f.exempt then 'exempt' else 'active' end as cash_policy
from dconnect_public_projection.public_dues_status d
left join dconnect_public_projection.combined_dues_flags f using(house_number);
notify pgrst, 'reload schema';
commit;
