begin;

-- Publicly expose only house numbers and payment status for the previous,
-- current, and next WIB month. Resident names and other private fields stay
-- behind the projection boundary.
create schema if not exists dconnect_public_projection;
revoke all on schema dconnect_public_projection from public, anon, authenticated;

drop view if exists public.public_dues_status;
drop view if exists dconnect_public_projection.public_dues_status;

create view dconnect_public_projection.public_dues_status
with (security_barrier = true)
as
with current_period as (
  select date_trunc('month', now() at time zone 'Asia/Jakarta')::date as period
), periods as (
  select generate_series(
    current_period.period - interval '1 month',
    current_period.period + interval '1 month',
    interval '1 month'
  )::date as period
  from current_period
), house_numbers as (
  select format('D%s', number)::text as house_number
  from generate_series(1, 56) as numbers(number)
  where number <> 13
)
select
  house_numbers.house_number,
  periods.period,
  coalesce(house.participates_waste_fee, false) as waste_eligible,
  coalesce(bool_or(category.type = 'monthly_cash'), false) as cash_paid,
  coalesce(bool_or(category.type = 'waste'), false) as waste_paid
from house_numbers
cross join periods
left join public.houses house
  on house.house_number = house_numbers.house_number
 and house.deleted_at is null
left join public.dues_payments payment
  on payment.house_id = house.id
 and payment.period = periods.period
 and payment.deleted_at is null
left join public.dues_categories category
  on category.id = payment.category_id
 and category.deleted_at is null
 and category.type in ('monthly_cash', 'waste')
group by
  house_numbers.house_number,
  periods.period,
  house.participates_waste_fee
order by periods.period, house_numbers.house_number;

revoke all on table dconnect_public_projection.public_dues_status from public, anon, authenticated;
grant select on table dconnect_public_projection.public_dues_status to anon, authenticated, service_role;

create view public.public_dues_status
with (security_barrier = true, security_invoker = true)
as
select projection.*
from dconnect_public_projection.public_dues_status projection;

revoke all on table public.public_dues_status from public;
grant select on table public.public_dues_status to anon, authenticated, service_role;

comment on view public.public_dues_status is
  'Status kas dan sampah tiga periode (bulan lalu, berjalan, dan depan) WIB berdasarkan nomor rumah saja.';

notify pgrst, 'reload schema';
commit;
