begin;

-- Keep the public projection anonymous while adding period-level nominal totals.
-- Totals are repeated per house row so the client can render them without a
-- second request; individual payment amounts remain private.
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
), payment_totals as (
  select
    payment.period,
    coalesce(sum(payment.amount) filter (where category.type = 'monthly_cash'), 0)::numeric as cash_total,
    coalesce(sum(payment.amount) filter (where category.type = 'waste'), 0)::numeric as waste_total
  from public.dues_payments payment
  join public.houses house
    on house.id = payment.house_id
   and house.deleted_at is null
  join house_numbers allowed_house
    on allowed_house.house_number = house.house_number
  join public.dues_categories category
    on category.id = payment.category_id
   and category.deleted_at is null
   and category.type in ('monthly_cash', 'waste')
  where payment.deleted_at is null
  group by payment.period
)
select
  house_numbers.house_number,
  periods.period,
  coalesce(house.participates_waste_fee, false) as waste_eligible,
  coalesce(bool_or(category.type = 'monthly_cash'), false) as cash_paid,
  coalesce(bool_or(category.type = 'waste'), false) as waste_paid,
  coalesce(payment_totals.cash_total, 0)::numeric as cash_total,
  coalesce(payment_totals.waste_total, 0)::numeric as waste_total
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
left join payment_totals
  on payment_totals.period = periods.period
group by
  house_numbers.house_number,
  periods.period,
  house.participates_waste_fee,
  payment_totals.cash_total,
  payment_totals.waste_total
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
  'Status dan total nominal kas serta sampah tiga periode WIB berdasarkan nomor rumah saja.';

notify pgrst, 'reload schema';
commit;
