begin;

alter table public.fund_activities
  add column if not exists fund_kind text not null default 'activity';

alter table public.fund_activities
  drop constraint if exists fund_activities_kind_valid;
alter table public.fund_activities
  add constraint fund_activities_kind_valid
  check (fund_kind in ('activity', 'general_public'));

create unique index if not exists fund_activities_single_general_public_idx
  on public.fund_activities (fund_kind)
  where fund_kind = 'general_public';

comment on column public.fund_activities.fund_kind is
  'Distinguishes ordinary activity funds from the single system-managed public general fund.';

-- API users may create ordinary activity wallets only. The system-managed
-- general fund is inserted by ensure_general_public_fund() with RLS disabled.
drop policy if exists fund_activities_insert_authorized on public.fund_activities;
create policy fund_activities_insert_authorized
  on public.fund_activities for insert to authenticated
  with check (
    fund_kind = 'activity'
    and public.has_permission('funds.create')
  );

create or replace function public.protect_general_public_fund()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' and old.fund_kind = 'general_public' then
    raise exception 'Kas Umum Publik tidak dapat dihapus.' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if new.fund_kind is distinct from old.fund_kind then
      raise exception 'Jenis kantong dana tidak dapat diubah.' using errcode = '23514';
    end if;

    if old.fund_kind = 'general_public' and (
      new.title is distinct from old.title
      or new.slug is distinct from old.slug
      or new.is_public is distinct from true
      or new.deleted_at is not null
    ) then
      raise exception 'Identitas dan visibilitas Kas Umum Publik dilindungi sistem.' using errcode = '23514';
    end if;
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke all on function public.protect_general_public_fund() from public;

drop trigger if exists protect_general_public_fund on public.fund_activities;
create trigger protect_general_public_fund
  before update or delete on public.fund_activities
  for each row execute function public.protect_general_public_fund();

create or replace function public.ensure_general_public_fund()
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  general_fund_id uuid;
  generated_id uuid;
begin
  -- Serialize the first creation without relying on a seeded or hardcoded UUID.
  perform pg_advisory_xact_lock(hashtextextended('dconnect:general-public-fund', 0));

  select id into general_fund_id
  from public.fund_activities
  where fund_kind = 'general_public'
  limit 1;

  if general_fund_id is not null then
    return general_fund_id;
  end if;

  generated_id := gen_random_uuid();

  begin
    insert into public.fund_activities (
      id,
      fund_kind,
      title,
      slug,
      description,
      target_amount,
      deadline,
      payment_config_override,
      is_public,
      created_by
    ) values (
      generated_id,
      'general_public',
      'Kas Umum Publik',
      'kas-umum-publik',
      'Kas bersama Blok D yang terbuka untuk kebutuhan lingkungan dan warga.',
      null,
      null,
      null,
      true,
      auth.uid()
    ) returning id into general_fund_id;
  exception when unique_violation then
    -- Preserve an existing user-created slug instead of adopting or overwriting it.
    insert into public.fund_activities (
      id,
      fund_kind,
      title,
      slug,
      description,
      target_amount,
      deadline,
      payment_config_override,
      is_public,
      created_by
    ) values (
      generated_id,
      'general_public',
      'Kas Umum Publik',
      'kas-umum-publik-' || left(replace(generated_id::text, '-', ''), 12),
      'Kas bersama Blok D yang terbuka untuk kebutuhan lingkungan dan warga.',
      null,
      null,
      null,
      true,
      auth.uid()
    ) returning id into general_fund_id;
  end;

  return general_fund_id;
end;
$$;

revoke all on function public.ensure_general_public_fund() from public;

create or replace function public.transfer_fund_balance(
  p_source_activity_id uuid,
  p_destination_activity_id uuid,
  p_amount numeric,
  p_transaction_at timestamptz default now(),
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  source_activity public.fund_activities%rowtype;
  destination_activity public.fund_activities%rowtype;
  destination_activity_id uuid;
  source_balance numeric(14,2);
  transfer_category text;
  source_public_label text;
  destination_public_label text;
  transfer_internal_note text;
  expense_id uuid;
  income_id uuid;
begin
  if not public.is_active_account() or not public.has_permission('funds.update') then
    raise exception 'Anda tidak memiliki hak untuk memindahkan saldo kegiatan.' using errcode = '42501';
  end if;

  if p_source_activity_id is null then
    raise exception 'Kegiatan asal wajib dipilih.' using errcode = '22023';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal transfer harus lebih dari nol.' using errcode = '22023';
  end if;

  destination_activity_id := coalesce(
    p_destination_activity_id,
    public.ensure_general_public_fund()
  );

  if p_source_activity_id = destination_activity_id then
    raise exception 'Kegiatan asal dan tujuan harus berbeda.' using errcode = '22023';
  end if;

  -- Lock both wallets in a stable order so concurrent transfers remain safe.
  perform id
  from public.fund_activities
  where id in (p_source_activity_id, destination_activity_id)
    and deleted_at is null
  order by id
  for update;

  select * into source_activity
  from public.fund_activities
  where id = p_source_activity_id
    and deleted_at is null;

  select * into destination_activity
  from public.fund_activities
  where id = destination_activity_id
    and deleted_at is null;

  if source_activity.id is null or source_activity.fund_kind <> 'activity' then
    raise exception 'Kegiatan asal tidak ditemukan.' using errcode = 'P0002';
  end if;

  if destination_activity.id is null then
    raise exception 'Kegiatan tujuan tidak ditemukan.' using errcode = 'P0002';
  end if;

  select coalesce(sum(
    case when direction = 'income' then amount else -amount end
  ), 0)::numeric(14,2)
  into source_balance
  from public.fund_transactions
  where fund_activity_id = source_activity.id
    and deleted_at is null;

  if source_balance < p_amount then
    raise exception 'Saldo kegiatan asal tidak mencukupi.' using errcode = '22003';
  end if;

  transfer_category := case
    when destination_activity.fund_kind = 'general_public' then 'Transfer ke kas umum publik'
    else 'Transfer antar kegiatan'
  end;
  source_public_label := case
    when source_activity.is_public then source_activity.title
    else 'kegiatan internal'
  end;
  destination_public_label := case
    when destination_activity.is_public then destination_activity.title
    else 'kegiatan internal'
  end;
  transfer_internal_note := concat_ws(
    E'\n',
    nullif(btrim(p_note), ''),
    'Rute transfer: ' || source_activity.title || ' -> ' || destination_activity.title
  );

  insert into public.fund_transactions (
    fund_activity_id,
    direction,
    amount,
    description,
    public_source_category,
    internal_note,
    transaction_at,
    created_by
  ) values (
    source_activity.id,
    'expense',
    p_amount,
    'Transfer saldo ke ' || destination_public_label,
    transfer_category,
    transfer_internal_note,
    coalesce(p_transaction_at, now()),
    auth.uid()
  ) returning id into expense_id;

  insert into public.fund_transactions (
    fund_activity_id,
    direction,
    amount,
    description,
    public_source_category,
    internal_note,
    transaction_at,
    created_by
  ) values (
    destination_activity.id,
    'income',
    p_amount,
    'Transfer saldo dari ' || source_public_label,
    transfer_category,
    transfer_internal_note,
    coalesce(p_transaction_at, now()),
    auth.uid()
  ) returning id into income_id;

  return jsonb_build_object(
    'source_transaction_id', expense_id,
    'destination_transaction_id', income_id,
    'destination_activity_id', destination_activity.id,
    'destination_kind', destination_activity.fund_kind,
    'amount', p_amount
  );
end;
$$;

revoke all on function public.transfer_fund_balance(uuid, uuid, numeric, timestamptz, text) from public;
grant execute on function public.transfer_fund_balance(uuid, uuid, numeric, timestamptz, text) to authenticated;

-- Kas Umum is a wallet, not an activity. Keep the combined balance intact,
-- but do not let it inflate the dashboard's active activity count.
create or replace function public.dashboard_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  result jsonb := '{}'::jsonb;
  recent_activity jsonb := '[]'::jsonb;
begin
  if not public.is_active_account() then
    raise exception 'Sesi pengurus tidak aktif.' using errcode = '42501';
  end if;

  if public.has_permission('residents.view') then
    result := result || jsonb_build_object('residents', (
      select jsonb_build_object(
        'total_houses', count(*),
        'occupied_houses', count(*) filter (where status in ('occupied', 'rented'))
      )
      from public.houses
      where deleted_at is null and status <> 'inactive'
    ));
  end if;

  if public.has_permission('dues.view') then
    result := result || jsonb_build_object('dues', (
      select jsonb_build_object(
        'paid_houses', count(distinct payment.house_id),
        'total_amount', coalesce(sum(payment.amount), 0),
        'period', date_trunc('month', now() at time zone 'Asia/Jakarta')::date
      )
      from public.dues_payments payment
      where payment.deleted_at is null
        and payment.period = date_trunc('month', now() at time zone 'Asia/Jakarta')::date
    ));
  end if;

  if public.has_permission('funds.view') then
    result := result || jsonb_build_object('funds', (
      select jsonb_build_object(
        'active_activities', count(*) filter (where activity_balance.fund_kind = 'activity'),
        'balance', coalesce(sum(activity_balance.balance), 0)
      )
      from (
        select
          activity.id,
          activity.fund_kind,
          coalesce(sum(case when transaction.direction = 'income' then transaction.amount else -transaction.amount end), 0) as balance
        from public.fund_activities activity
        left join public.fund_transactions transaction
          on transaction.fund_activity_id = activity.id and transaction.deleted_at is null
        where activity.deleted_at is null
        group by activity.id
      ) activity_balance
    ));
  end if;

  if public.has_permission('agenda.view') then
    result := result || jsonb_build_object('next_agenda', (
      select to_jsonb(next_agenda)
      from (
        select id, reference_code, title, slug, location, start_at, end_at
        from public.agendas
        where deleted_at is null and end_at >= now()
        order by start_at
        limit 1
      ) next_agenda
    ));
  end if;

  if public.has_permission('aspiration.view') then
    result := result || jsonb_build_object('new_aspirations', (
      select count(*) from public.aspirations
      where status = 'new' and deleted_at is null
    ));
  end if;

  if public.has_permission('announcements.view') then
    result := result || jsonb_build_object('active_announcements', (
      select count(*) from public.announcements
      where is_published and deleted_at is null
        and coalesce(publish_from, published_at) <= now()
        and (publish_until is null or publish_until >= now())
    ));
  end if;

  select coalesce(jsonb_agg(to_jsonb(activity_row) order by activity_row.created_at desc), '[]'::jsonb)
  into recent_activity
  from (
    select
      audit.id,
      audit.action,
      audit.module,
      audit.entity_id,
      audit.created_at,
      profile.display_name as actor_display_name,
      profile.email as actor_email
    from public.audit_logs audit
    left join public.profiles profile on profile.id = audit.actor_user_id
    where case audit.module
      when 'residents' then public.has_permission('residents.view')
      when 'dues' then public.has_permission('dues.view')
      when 'funds' then public.has_permission('funds.view')
      when 'agenda' then public.has_permission('agenda.view')
      when 'attendance' then public.has_permission('attendance.manage')
      when 'minutes' then public.has_permission('minutes.view') or public.has_permission('minutes.manage')
      when 'aspirations' then public.has_permission('aspiration.view')
      when 'announcements' then public.has_permission('announcements.view')
      when 'gallery' then public.has_permission('gallery.view')
      when 'media' then public.has_permission('media.view')
      when 'history' then public.has_permission('history.manage')
      when 'access' then public.has_permission('users.manage') or public.has_permission('roles.manage')
      else public.has_permission('audit.view')
    end
    order by audit.created_at desc
    limit 8
  ) activity_row;

  return result || jsonb_build_object('recent_activity', recent_activity);
end;
$$;

revoke all on function public.dashboard_overview() from public;
grant execute on function public.dashboard_overview() to authenticated;

create or replace view public.public_fund_activities
with (security_barrier = true)
as
select
  activities.id,
  activities.title,
  activities.slug,
  activities.description,
  activities.target_amount,
  activities.deadline,
  coalesce(sum(transactions.amount) filter (where transactions.direction = 'income'), 0)::numeric(14,2) as total_income,
  coalesce(sum(transactions.amount) filter (where transactions.direction = 'expense'), 0)::numeric(14,2) as total_expense,
  (
    coalesce(sum(transactions.amount) filter (where transactions.direction = 'income'), 0)
    - coalesce(sum(transactions.amount) filter (where transactions.direction = 'expense'), 0)
  )::numeric(14,2) as balance,
  jsonb_strip_nulls(jsonb_build_object(
    'qris_media_id', public.safe_public_media_id(
      activities.payment_config_override ->> 'qris_media_id',
      settings.default_qris_media_id
    ),
    'dana', public.safe_public_dana(
      case
        when jsonb_typeof(activities.payment_config_override -> 'dana') = 'object'
          then activities.payment_config_override -> 'dana'
        else settings.default_dana
      end
    ),
    'bank_va', public.safe_public_bank(
      case
        when jsonb_typeof(activities.payment_config_override -> 'bank_va') = 'object'
          then activities.payment_config_override -> 'bank_va'
        else settings.default_bank_va
      end
    )
  )) as payment_config,
  activities.created_at,
  activities.updated_at,
  activities.fund_kind
from public.fund_activities activities
left join public.fund_transactions transactions
  on transactions.fund_activity_id = activities.id
 and transactions.deleted_at is null
left join public.system_settings settings on settings.singleton
where activities.is_public
  and activities.deleted_at is null
group by activities.id, settings.default_qris_media_id, settings.default_dana, settings.default_bank_va;

revoke all on table public.public_fund_activities from public;
grant select on table public.public_fund_activities to anon, authenticated;

commit;
