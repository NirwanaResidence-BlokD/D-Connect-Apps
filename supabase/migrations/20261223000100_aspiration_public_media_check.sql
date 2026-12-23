begin;

create or replace view dconnect_public_projection.public_aspirations
with (security_barrier = true)
as
select
  aspiration.id,
  aspiration.content,
  case
    when media.deleted_at is null
      and dconnect_public_projection.is_media_publicly_referenced(media.id)
      then aspiration.attachment_media_id
    else null
  end as attachment_media_id,
  aspiration.reporter_house_number,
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

-- Exercise the public projection with the same permissions as a visitor.
set local role anon;
select reporter_house_number, attachment_media_id from public.public_aspirations limit 1;
reset role;
commit;
