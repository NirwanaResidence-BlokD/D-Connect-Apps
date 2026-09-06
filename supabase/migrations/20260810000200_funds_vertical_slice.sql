begin;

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
as $$
declare
  source_activity public.fund_activities%rowtype;
  destination_activity public.fund_activities%rowtype;
  source_balance numeric(14,2);
  expense_id uuid;
  income_id uuid;
begin
  if not public.is_active_account() or not public.has_permission('funds.update') then
    raise exception 'Anda tidak memiliki hak untuk memindahkan saldo kegiatan.' using errcode = '42501';
  end if;

  if p_source_activity_id = p_destination_activity_id then
    raise exception 'Kegiatan asal dan tujuan harus berbeda.' using errcode = '22023';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal transfer harus lebih dari nol.' using errcode = '22023';
  end if;

  -- Lock both activities in a stable order so concurrent transfers remain safe.
  perform id
  from public.fund_activities
  where id in (p_source_activity_id, p_destination_activity_id)
    and deleted_at is null
  order by id
  for update;

  select * into source_activity
  from public.fund_activities
  where id = p_source_activity_id
    and deleted_at is null;

  select * into destination_activity
  from public.fund_activities
  where id = p_destination_activity_id
    and deleted_at is null;

  if source_activity.id is null or destination_activity.id is null then
    raise exception 'Kegiatan asal atau tujuan tidak ditemukan.' using errcode = 'P0002';
  end if;

  select coalesce(sum(
    case when direction = 'income' then amount else -amount end
  ), 0)::numeric(14,2)
  into source_balance
  from public.fund_transactions
  where fund_activity_id = p_source_activity_id
    and deleted_at is null;

  if source_balance < p_amount then
    raise exception 'Saldo kegiatan asal tidak mencukupi.' using errcode = '22003';
  end if;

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
    'Transfer saldo ke ' || destination_activity.title,
    'Transfer antar kegiatan',
    nullif(btrim(p_note), ''),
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
    'Transfer saldo dari ' || source_activity.title,
    'Transfer antar kegiatan',
    nullif(btrim(p_note), ''),
    coalesce(p_transaction_at, now()),
    auth.uid()
  ) returning id into income_id;

  return jsonb_build_object(
    'source_transaction_id', expense_id,
    'destination_transaction_id', income_id,
    'amount', p_amount
  );
end;
$$;

revoke all on function public.transfer_fund_balance(uuid, uuid, numeric, timestamptz, text) from public;
grant execute on function public.transfer_fund_balance(uuid, uuid, numeric, timestamptz, text) to authenticated;

create or replace function public.save_fund_activity(
  p_title text,
  p_slug text,
  p_description text default '',
  p_target_amount numeric default null,
  p_deadline date default null,
  p_payment_config_override jsonb default null,
  p_is_public boolean default true,
  p_activity_id uuid default null
)
returns public.fund_activities
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  activity_row public.fund_activities%rowtype;
begin
  if p_activity_id is null then
    if not public.is_active_account() or not public.has_permission('funds.create') then
      raise exception 'Anda tidak memiliki hak untuk membuat kegiatan dana.' using errcode = '42501';
    end if;

    insert into public.fund_activities (
      title,
      slug,
      description,
      target_amount,
      deadline,
      payment_config_override,
      is_public,
      created_by
    ) values (
      btrim(p_title),
      lower(btrim(p_slug)),
      coalesce(btrim(p_description), ''),
      p_target_amount,
      p_deadline,
      p_payment_config_override,
      coalesce(p_is_public, true),
      auth.uid()
    ) returning * into activity_row;
  else
    if not public.is_active_account() or not public.has_permission('funds.update') then
      raise exception 'Anda tidak memiliki hak untuk mengubah kegiatan dana.' using errcode = '42501';
    end if;

    update public.fund_activities
    set title = btrim(p_title),
        slug = lower(btrim(p_slug)),
        description = coalesce(btrim(p_description), ''),
        target_amount = p_target_amount,
        deadline = p_deadline,
        payment_config_override = p_payment_config_override,
        is_public = coalesce(p_is_public, true)
    where id = p_activity_id
      and deleted_at is null
    returning * into activity_row;

    if activity_row.id is null then
      raise exception 'Kegiatan dana tidak ditemukan.' using errcode = 'P0002';
    end if;
  end if;

  return activity_row;
end;
$$;

create or replace function public.save_fund_transaction(
  p_activity_id uuid,
  p_direction text,
  p_amount numeric,
  p_description text,
  p_public_source_category text default null,
  p_receipt_media_id uuid default null,
  p_is_receipt_public boolean default false,
  p_internal_note text default null,
  p_transaction_at timestamptz default now(),
  p_transaction_id uuid default null
)
returns public.fund_transactions
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  transaction_row public.fund_transactions%rowtype;
  existing_row public.fund_transactions%rowtype;
  balance_without_transaction numeric(14,2);
  resulting_balance numeric(14,2);
begin
  if not public.is_active_account() or not public.has_permission('funds.update') then
    raise exception 'Anda tidak memiliki hak untuk mencatat transaksi dana.' using errcode = '42501';
  end if;

  if p_direction not in ('income', 'expense') then
    raise exception 'Arah transaksi harus pemasukan atau pengeluaran.' using errcode = '22023';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal transaksi harus lebih dari nol.' using errcode = '22023';
  end if;

  perform id
  from public.fund_activities
  where id = p_activity_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Kegiatan dana tidak ditemukan.' using errcode = 'P0002';
  end if;

  if p_transaction_id is not null then
    select * into existing_row
    from public.fund_transactions
    where id = p_transaction_id
      and deleted_at is null
    for update;

    if existing_row.id is null then
      raise exception 'Transaksi dana tidak ditemukan.' using errcode = 'P0002';
    end if;

    if existing_row.fund_activity_id <> p_activity_id then
      raise exception 'Transaksi lama tidak dapat dipindahkan ke kegiatan lain.' using errcode = '22023';
    end if;
  end if;

  select coalesce(sum(
    case when direction = 'income' then amount else -amount end
  ), 0)::numeric(14,2)
  into balance_without_transaction
  from public.fund_transactions
  where fund_activity_id = p_activity_id
    and deleted_at is null
    and (p_transaction_id is null or id <> p_transaction_id);

  resulting_balance := balance_without_transaction
    + case when p_direction = 'income' then p_amount else -p_amount end;

  if resulting_balance < 0 then
    raise exception 'Transaksi akan membuat saldo kegiatan menjadi negatif.' using errcode = '22003';
  end if;

  if p_transaction_id is null then
    insert into public.fund_transactions (
      fund_activity_id,
      direction,
      amount,
      description,
      public_source_category,
      receipt_media_id,
      is_receipt_public,
      internal_note,
      transaction_at,
      created_by
    ) values (
      p_activity_id,
      p_direction,
      p_amount,
      btrim(p_description),
      nullif(btrim(p_public_source_category), ''),
      p_receipt_media_id,
      coalesce(p_is_receipt_public, false) and p_receipt_media_id is not null,
      nullif(btrim(p_internal_note), ''),
      coalesce(p_transaction_at, now()),
      auth.uid()
    ) returning * into transaction_row;
  else
    update public.fund_transactions
    set direction = p_direction,
        amount = p_amount,
        description = btrim(p_description),
        public_source_category = nullif(btrim(p_public_source_category), ''),
        receipt_media_id = p_receipt_media_id,
        is_receipt_public = coalesce(p_is_receipt_public, false) and p_receipt_media_id is not null,
        internal_note = nullif(btrim(p_internal_note), ''),
        transaction_at = coalesce(p_transaction_at, transaction_at)
    where id = p_transaction_id
    returning * into transaction_row;
  end if;

  return transaction_row;
end;
$$;

create or replace function public.soft_delete_fund_activity(p_activity_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  activity_balance numeric(14,2);
begin
  if not public.is_active_account() or not public.has_permission('funds.delete') then
    raise exception 'Anda tidak memiliki hak untuk menghapus kegiatan dana.' using errcode = '42501';
  end if;

  perform id from public.fund_activities
  where id = p_activity_id and deleted_at is null
  for update;
  if not found then
    raise exception 'Kegiatan dana tidak ditemukan.' using errcode = 'P0002';
  end if;

  select coalesce(sum(case when direction = 'income' then amount else -amount end), 0)::numeric(14,2)
  into activity_balance
  from public.fund_transactions
  where fund_activity_id = p_activity_id and deleted_at is null;

  if activity_balance <> 0 then
    raise exception 'Pindahkan atau nolkan saldo kegiatan sebelum menghapusnya.' using errcode = '23514';
  end if;

  update public.fund_activities
  set deleted_at = now(), deleted_by = auth.uid()
  where id = p_activity_id;
end;
$$;

create or replace function public.soft_delete_fund_transaction(p_transaction_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  transaction_row public.fund_transactions%rowtype;
  resulting_balance numeric(14,2);
begin
  if not public.is_active_account() or not public.has_permission('funds.delete') then
    raise exception 'Anda tidak memiliki hak untuk menghapus transaksi dana.' using errcode = '42501';
  end if;

  select * into transaction_row
  from public.fund_transactions
  where id = p_transaction_id and deleted_at is null
  for update;
  if transaction_row.id is null then
    raise exception 'Transaksi dana tidak ditemukan.' using errcode = 'P0002';
  end if;

  perform id from public.fund_activities
  where id = transaction_row.fund_activity_id and deleted_at is null
  for update;

  select coalesce(sum(
    case when direction = 'income' then amount else -amount end
  ), 0)::numeric(14,2)
  into resulting_balance
  from public.fund_transactions
  where fund_activity_id = transaction_row.fund_activity_id
    and deleted_at is null
    and id <> p_transaction_id;

  if resulting_balance < 0 then
    raise exception 'Transaksi pemasukan ini tidak dapat dihapus karena saldo akan menjadi negatif.' using errcode = '23514';
  end if;

  update public.fund_transactions
  set deleted_at = now(), deleted_by = auth.uid()
  where id = p_transaction_id;
end;
$$;

revoke all on function public.save_fund_activity(text, text, text, numeric, date, jsonb, boolean, uuid) from public;
revoke all on function public.save_fund_transaction(uuid, text, numeric, text, text, uuid, boolean, text, timestamptz, uuid) from public;
revoke all on function public.soft_delete_fund_activity(uuid) from public;
revoke all on function public.soft_delete_fund_transaction(uuid) from public;
grant execute on function public.save_fund_activity(text, text, text, numeric, date, jsonb, boolean, uuid) to authenticated;
grant execute on function public.save_fund_transaction(uuid, text, numeric, text, text, uuid, boolean, text, timestamptz, uuid) to authenticated;
grant execute on function public.soft_delete_fund_activity(uuid) to authenticated;
grant execute on function public.soft_delete_fund_transaction(uuid) to authenticated;

revoke insert, update, delete on public.fund_activities from authenticated;
revoke insert, update, delete on public.fund_transactions from authenticated;

commit;
