begin;

-- Restore the dashboard API on remotes where the original Aspirasi migration
-- was only partially applied.
create or replace function public.list_aspirations_admin()
returns table (
  id uuid,
  content text,
  attachment_media_id uuid,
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
  where aspirations.id = p_aspiration_id
    and deleted_at is null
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
     and not (
       public.has_permission('aspiration.hide')
       or public.has_permission('aspiration.manage')
     ) then
    raise exception 'Anda tidak memiliki hak untuk mengubah visibilitas aspirasi.' using errcode = '42501';
  end if;

  update public.aspirations
  set status = p_status,
      is_public = p_is_public,
      official_response = normalized_response
  where aspirations.id = p_aspiration_id
  returning * into updated_row;

  return updated_row;
end;
$$;

create or replace function public.soft_delete_aspiration(p_aspiration_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_active_account() or not public.has_permission('aspiration.delete') then
    raise exception 'Anda tidak memiliki hak untuk menghapus aspirasi.' using errcode = '42501';
  end if;

  update public.aspirations
  set deleted_at = now(),
      deleted_by = auth.uid()
  where id = p_aspiration_id
    and deleted_at is null;

  if not found then
    raise exception 'Aspirasi tidak ditemukan.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.list_aspirations_admin() from public;
revoke all on function public.moderate_aspiration(uuid, text, boolean, text) from public;
revoke all on function public.soft_delete_aspiration(uuid) from public;
grant execute on function public.list_aspirations_admin() to authenticated;
grant execute on function public.moderate_aspiration(uuid, text, boolean, text) to authenticated;
grant execute on function public.soft_delete_aspiration(uuid) to authenticated;

revoke update on public.aspirations from authenticated;

notify pgrst, 'reload schema';

commit;
