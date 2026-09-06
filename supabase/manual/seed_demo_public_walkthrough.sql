-- D-Connect public walkthrough seed
--
-- Run this file in Supabase SQL Editor only after migrations 001-017 are
-- applied. The seed is idempotent: rerunning it refreshes the relative dates
-- and restores the same deterministic demo records.
--
-- No resident, house, authentication, or Storage data is created or changed.
-- Gallery data is intentionally omitted because a useful public album requires
-- a real uploaded object and registered public.media row.

begin;

do $seed$
declare
  actor_id uuid;
  today_jakarta date := (now() at time zone 'Asia/Jakarta')::date;
  upcoming_start timestamptz;
  upcoming_end timestamptz;
  completed_start timestamptz;
  completed_end timestamptz;
  upcoming_reference text;
  completed_reference text;
begin
  perform pg_advisory_xact_lock(
    hashtextextended('dconnect:demo-public-walkthrough:v1', 0)
  );

  if to_regclass('public.fund_activities') is null
     or to_regclass('public.fund_transactions') is null
     or to_regclass('public.agendas') is null
     or to_regclass('public.agenda_minutes') is null
     or to_regclass('public.aspirations') is null
     or to_regclass('public.aspiration_votes') is null
     or to_regclass('public.announcements') is null
     or to_regclass('public.history_timeline') is null
     or to_regclass('public.system_settings') is null then
    raise exception 'Schema D-Connect belum lengkap. Terapkan migration 001-017 terlebih dahulu.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'fund_activities'
      and column_name = 'fund_kind'
  ) then
    raise exception 'Migration 015 belum diterapkan: fund_activities.fund_kind tidak ditemukan.';
  end if;

  if to_regclass('public.public_fund_activities') is null
     or to_regclass('public.public_fund_transactions') is null
     or to_regclass('public.public_agendas') is null
     or to_regclass('public.public_agenda_minutes') is null
     or to_regclass('public.public_aspirations') is null
     or to_regclass('public.public_announcements') is null
     or to_regclass('public.public_history_timeline') is null then
    raise exception 'Public API view D-Connect belum lengkap. Periksa migration dan reload schema.';
  end if;

  select profile.id
  into actor_id
  from public.profiles profile
  join public.user_roles user_role on user_role.user_id = profile.id
  join public.roles role on role.id = user_role.role_id
  where profile.is_active
    and role.key = 'superadmin'
  order by profile.created_at, profile.id
  limit 1;

  if actor_id is null then
    raise exception 'Superadmin aktif belum tersedia. Buat akun Superadmin sebelum menjalankan seed demo.';
  end if;

  -- created_by/updated_by fields use this existing account to satisfy their
  -- foreign keys. The SQL Editor session intentionally keeps auth.uid() null,
  -- so Audit Log does not falsely attribute the seed operation to that user.

  -- Fill only missing public location labels. Existing non-blank values and all
  -- map URLs, coordinates, payment settings, and media references are preserved.
  update public.system_settings
  set address = case
        when nullif(btrim(address), '') is null then 'Nirwana Residence Blok D'
        else address
      end,
      map_config = case
        when nullif(btrim(coalesce(map_config ->> 'label', '')), '') is null
          then jsonb_set(
            map_config,
            '{label}',
            to_jsonb('Nirwana Residence Blok D'::text),
            true
          )
        else map_config
      end,
      updated_by = actor_id
  where singleton
    and (
      nullif(btrim(address), '') is null
      or nullif(btrim(coalesce(map_config ->> 'label', '')), '') is null
    );

  upcoming_start := ((today_jakarta + 10) + time '19:30') at time zone 'Asia/Jakarta';
  upcoming_end := upcoming_start + interval '2 hours';
  completed_start := ((today_jakarta - 14) + time '08:00') at time zone 'Asia/Jakarta';
  completed_end := completed_start + interval '3 hours';
  upcoming_reference := 'NRBD-DEMO-' || to_char(upcoming_start at time zone 'Asia/Jakarta', 'DD-MM-YYYY');
  completed_reference := 'NRBD-DEMO-' || to_char(completed_start at time zone 'Asia/Jakarta', 'DD-MM-YYYY');

  -- Refuse to overwrite non-demo rows if a deterministic ID or demo slug was
  -- already used for something else.
  if exists (
    select 1 from public.fund_activities
    where (id = 'de000001-0000-4000-8000-000000000001'::uuid and slug <> 'demo-taman-blok-d')
       or (slug = 'demo-taman-blok-d' and id <> 'de000001-0000-4000-8000-000000000001'::uuid)
  ) then
    raise exception 'Konflik identitas demo pada fund_activities; tidak ada data yang diubah.';
  end if;

  if exists (
    select 1 from public.fund_transactions
    where id in (
      'de000001-0000-4000-8000-000000000011',
      'de000001-0000-4000-8000-000000000012',
      'de000001-0000-4000-8000-000000000013'
    )
      and coalesce(internal_note, '') not like 'demo-public-walkthrough:%'
  ) then
    raise exception 'Konflik identitas demo pada fund_transactions; tidak ada data yang diubah.';
  end if;

  if exists (
    select 1 from public.agendas
    where (id = 'de000001-0000-4000-8000-000000000021'::uuid and slug <> 'demo-rapat-koordinasi-warga')
       or (slug = 'demo-rapat-koordinasi-warga' and id <> 'de000001-0000-4000-8000-000000000021'::uuid)
       or (id = 'de000001-0000-4000-8000-000000000022'::uuid and slug <> 'demo-kerja-bakti-lingkungan')
       or (slug = 'demo-kerja-bakti-lingkungan' and id <> 'de000001-0000-4000-8000-000000000022'::uuid)
       or (reference_code = upcoming_reference and id <> 'de000001-0000-4000-8000-000000000021'::uuid)
       or (reference_code = completed_reference and id <> 'de000001-0000-4000-8000-000000000022'::uuid)
  ) then
    raise exception 'Konflik identitas demo pada agendas; tidak ada data yang diubah.';
  end if;

  if exists (
    select 1 from public.agenda_minutes
    where id = 'de000001-0000-4000-8000-000000000023'
      and agenda_id <> 'de000001-0000-4000-8000-000000000022'
  ) then
    raise exception 'Konflik identitas demo pada agenda_minutes; tidak ada data yang diubah.';
  end if;

  if exists (
    select 1 from public.aspirations
    where id = 'de000001-0000-4000-8000-000000000031'
      and content <> 'Mohon dipertimbangkan penambahan lampu penerangan di jalur pejalan kaki dekat taman agar lebih nyaman pada malam hari.'
  ) or exists (
    select 1 from public.aspirations
    where id = 'de000001-0000-4000-8000-000000000032'
      and content <> 'Usulan penambahan tempat sampah terpilah di area fasilitas umum untuk mendukung kebersihan lingkungan.'
  ) then
    raise exception 'Konflik identitas demo pada aspirations; tidak ada data yang diubah.';
  end if;

  if exists (
    select 1 from public.announcements
    where (id = 'de000001-0000-4000-8000-000000000041'::uuid and slug <> 'demo-jadwal-pemeliharaan-lingkungan')
       or (slug = 'demo-jadwal-pemeliharaan-lingkungan' and id <> 'de000001-0000-4000-8000-000000000041'::uuid)
  ) then
    raise exception 'Konflik identitas demo pada announcements; tidak ada data yang diubah.';
  end if;

  if exists (
    select 1 from public.history_timeline
    where id = 'de000001-0000-4000-8000-000000000051'
      and title <> 'Pembentukan Forum Warga Blok D'
  ) or exists (
    select 1 from public.history_timeline
    where id = 'de000001-0000-4000-8000-000000000052'
      and title <> 'Peresmian Ruang Terbuka Hijau'
  ) then
    raise exception 'Konflik identitas demo pada history_timeline; tidak ada data yang diubah.';
  end if;

  insert into public.fund_activities (
    id,
    title,
    slug,
    description,
    target_amount,
    deadline,
    payment_config_override,
    is_public,
    created_by,
    created_at,
    deleted_at,
    deleted_by,
    fund_kind
  ) values (
    'de000001-0000-4000-8000-000000000001',
    'Program Taman Blok D',
    'demo-taman-blok-d',
    'Pengadaan tanaman, alat perawatan, dan fasilitas sederhana untuk ruang hijau bersama.',
    3000000,
    today_jakarta + 45,
    null,
    true,
    actor_id,
    now() - interval '5 days',
    null,
    null,
    'activity'
  )
  on conflict (id) do update
  set title = excluded.title,
      slug = excluded.slug,
      description = excluded.description,
      target_amount = excluded.target_amount,
      deadline = excluded.deadline,
      payment_config_override = excluded.payment_config_override,
      is_public = excluded.is_public,
      created_at = excluded.created_at,
      deleted_at = null,
      deleted_by = null,
      fund_kind = excluded.fund_kind;

  insert into public.fund_transactions (
    id,
    fund_activity_id,
    direction,
    amount,
    description,
    public_source_category,
    receipt_media_id,
    is_receipt_public,
    internal_note,
    transaction_at,
    created_by,
    created_at,
    deleted_at,
    deleted_by
  ) values
    (
      'de000001-0000-4000-8000-000000000011',
      'de000001-0000-4000-8000-000000000001',
      'income',
      1250000,
      'Penerimaan dukungan warga untuk program taman.',
      'Partisipasi warga',
      null,
      false,
      'demo-public-walkthrough:fund-income-1',
      now() - interval '4 days',
      actor_id,
      now() - interval '4 days',
      null,
      null
    ),
    (
      'de000001-0000-4000-8000-000000000012',
      'de000001-0000-4000-8000-000000000001',
      'income',
      750000,
      'Penerimaan tambahan untuk program taman.',
      'Dukungan kegiatan',
      null,
      false,
      'demo-public-walkthrough:fund-income-2',
      now() - interval '3 days',
      actor_id,
      now() - interval '3 days',
      null,
      null
    ),
    (
      'de000001-0000-4000-8000-000000000013',
      'de000001-0000-4000-8000-000000000001',
      'expense',
      425000,
      'Pembelian bibit dan alat kebersihan taman.',
      null,
      null,
      false,
      'demo-public-walkthrough:fund-expense-1',
      now() - interval '2 days',
      actor_id,
      now() - interval '2 days',
      null,
      null
    )
  on conflict (id) do update
  set fund_activity_id = excluded.fund_activity_id,
      direction = excluded.direction,
      amount = excluded.amount,
      description = excluded.description,
      public_source_category = excluded.public_source_category,
      receipt_media_id = null,
      is_receipt_public = false,
      internal_note = excluded.internal_note,
      transaction_at = excluded.transaction_at,
      created_at = excluded.created_at,
      deleted_at = null,
      deleted_by = null;

  insert into public.agendas (
    id,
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
    qr_token_hash,
    created_by,
    created_at,
    deleted_at,
    deleted_by,
    recurrence_parent_id,
    recurrence_sequence
  ) values
    (
      'de000001-0000-4000-8000-000000000021',
      upcoming_reference,
      'Rapat Koordinasi Warga',
      'demo-rapat-koordinasi-warga',
      'Pembahasan agenda lingkungan, keamanan, dan kegiatan warga bulan berikutnya.',
      'Balai Warga Blok D',
      'Koordinator Lingkungan',
      upcoming_start,
      upcoming_end,
      null,
      true,
      null,
      actor_id,
      now() - interval '2 days',
      null,
      null,
      null,
      0
    ),
    (
      'de000001-0000-4000-8000-000000000022',
      completed_reference,
      'Kerja Bakti Lingkungan',
      'demo-kerja-bakti-lingkungan',
      'Kegiatan bersama untuk membersihkan saluran air dan area fasilitas umum.',
      'Area Fasilitas Umum Blok D',
      'Seksi Kebersihan',
      completed_start,
      completed_end,
      null,
      true,
      null,
      actor_id,
      now() - interval '20 days',
      null,
      null,
      null,
      0
    )
  on conflict (id) do update
  set reference_code = excluded.reference_code,
      title = excluded.title,
      slug = excluded.slug,
      description = excluded.description,
      location = excluded.location,
      person_in_charge = excluded.person_in_charge,
      start_at = excluded.start_at,
      end_at = excluded.end_at,
      recurrence_config = excluded.recurrence_config,
      is_public = excluded.is_public,
      qr_token_hash = null,
      created_at = excluded.created_at,
      deleted_at = null,
      deleted_by = null,
      recurrence_parent_id = null,
      recurrence_sequence = 0;

  insert into public.agenda_minutes (
    id,
    agenda_id,
    content,
    draft_content,
    is_public,
    updated_by,
    created_at,
    deleted_at,
    deleted_by
  ) values (
    'de000001-0000-4000-8000-000000000023',
    'de000001-0000-4000-8000-000000000022',
    'Kegiatan selesai sesuai rencana. Saluran air utama dibersihkan, area fasilitas umum dirapikan, dan jadwal perawatan berikutnya disepakati untuk bulan depan.',
    'Kegiatan selesai sesuai rencana. Saluran air utama dibersihkan, area fasilitas umum dirapikan, dan jadwal perawatan berikutnya disepakati untuk bulan depan.',
    true,
    actor_id,
    now() - interval '13 days',
    null,
    null
  )
  on conflict (agenda_id) do update
  set content = excluded.content,
      draft_content = excluded.draft_content,
      is_public = excluded.is_public,
      updated_by = excluded.updated_by,
      created_at = excluded.created_at,
      deleted_at = null,
      deleted_by = null;

  insert into public.aspirations (
    id,
    content,
    attachment_media_id,
    status,
    is_public,
    official_response,
    responded_by,
    responded_at,
    created_at,
    deleted_at,
    deleted_by
  ) values
    (
      'de000001-0000-4000-8000-000000000031',
      'Mohon dipertimbangkan penambahan lampu penerangan di jalur pejalan kaki dekat taman agar lebih nyaman pada malam hari.',
      null,
      'new',
      true,
      null,
      null,
      null,
      now() - interval '2 days',
      null,
      null
    ),
    (
      'de000001-0000-4000-8000-000000000032',
      'Usulan penambahan tempat sampah terpilah di area fasilitas umum untuk mendukung kebersihan lingkungan.',
      null,
      'completed',
      true,
      'Tempat sampah terpilah telah ditempatkan di dua titik fasilitas umum dan akan dievaluasi penggunaannya secara berkala.',
      actor_id,
      now() - interval '1 day',
      now() - interval '8 days',
      null,
      null
    )
  on conflict (id) do update
  set content = excluded.content,
      attachment_media_id = null,
      status = excluded.status,
      is_public = excluded.is_public,
      official_response = excluded.official_response,
      responded_by = excluded.responded_by,
      responded_at = excluded.responded_at,
      created_at = excluded.created_at,
      deleted_at = null,
      deleted_by = null;

  insert into public.aspiration_votes (
    id,
    aspiration_id,
    anonymous_token_hash,
    vote,
    created_at
  ) values
    (
      'de000001-0000-4000-8000-000000000033',
      'de000001-0000-4000-8000-000000000031',
      'demo-public-walkthrough:aspiration-lighting-upvote',
      1,
      now() - interval '1 day'
    ),
    (
      'de000001-0000-4000-8000-000000000034',
      'de000001-0000-4000-8000-000000000032',
      'demo-public-walkthrough:aspiration-waste-upvote',
      1,
      now() - interval '7 days'
    )
  on conflict (aspiration_id, anonymous_token_hash) do update
  set vote = excluded.vote,
      created_at = excluded.created_at;

  insert into public.announcements (
    id,
    title,
    slug,
    content,
    attachment_media_id,
    is_pinned,
    is_published,
    publish_from,
    publish_until,
    published_at,
    created_by,
    created_at,
    deleted_at,
    deleted_by
  ) values (
    'de000001-0000-4000-8000-000000000041',
    'Jadwal Pemeliharaan Lingkungan',
    'demo-jadwal-pemeliharaan-lingkungan',
    'Pemeliharaan rutin area fasilitas umum akan dilakukan pada Sabtu pagi. Warga diimbau menjaga akses jalan tetap lapang selama kegiatan berlangsung.',
    null,
    true,
    true,
    now() - interval '1 day',
    now() + interval '30 days',
    now() - interval '1 day',
    actor_id,
    now() - interval '1 day',
    null,
    null
  )
  on conflict (id) do update
  set title = excluded.title,
      slug = excluded.slug,
      content = excluded.content,
      attachment_media_id = null,
      is_pinned = excluded.is_pinned,
      is_published = excluded.is_published,
      publish_from = excluded.publish_from,
      publish_until = excluded.publish_until,
      published_at = excluded.published_at,
      created_at = excluded.created_at,
      deleted_at = null,
      deleted_by = null;

  insert into public.history_timeline (
    id,
    month,
    year,
    title,
    description,
    media_id,
    sort_order,
    is_public,
    created_by,
    created_at,
    deleted_at,
    deleted_by
  ) values
    (
      'de000001-0000-4000-8000-000000000051',
      8,
      2023,
      'Pembentukan Forum Warga Blok D',
      'Forum warga dibentuk sebagai ruang koordinasi kegiatan lingkungan dan komunikasi antarwarga.',
      null,
      9001,
      true,
      actor_id,
      now() - interval '3 days',
      null,
      null
    ),
    (
      'de000001-0000-4000-8000-000000000052',
      1,
      2025,
      'Peresmian Ruang Terbuka Hijau',
      'Area hijau bersama mulai digunakan untuk kegiatan keluarga, olahraga ringan, dan pertemuan warga.',
      null,
      9002,
      true,
      actor_id,
      now() - interval '2 days',
      null,
      null
    )
  on conflict (id) do update
  set month = excluded.month,
      year = excluded.year,
      title = excluded.title,
      description = excluded.description,
      media_id = null,
      sort_order = excluded.sort_order,
      is_public = excluded.is_public,
      created_at = excluded.created_at,
      deleted_at = null,
      deleted_by = null;
end
$seed$;

-- Fail the whole transaction if any public projection does not expose the
-- intended walkthrough data.
do $verify$
begin
  if not exists (
    select 1
    from public.system_settings
    where singleton
      and nullif(btrim(address), '') is not null
      and nullif(btrim(coalesce(map_config ->> 'label', '')), '') is not null
  ) then
    raise exception 'Validasi label alamat/peta publik gagal.';
  end if;

  if (select count(*) from public.public_fund_activities where slug = 'demo-taman-blok-d') <> 1
     or (select count(*) from public.public_fund_transactions where fund_activity_id = 'de000001-0000-4000-8000-000000000001') <> 3 then
    raise exception 'Validasi seed Dana publik gagal.';
  end if;

  if (select count(*) from public.public_agendas where slug like 'demo-%') < 2
     or not exists (
       select 1 from public.public_agendas
       where id = 'de000001-0000-4000-8000-000000000021'
         and status = 'upcoming'
     )
     or not exists (
       select 1 from public.public_agendas
       where id = 'de000001-0000-4000-8000-000000000022'
         and status = 'completed'
     )
     or not exists (
       select 1 from public.public_agenda_minutes
       where agenda_id = 'de000001-0000-4000-8000-000000000022'
     ) then
    raise exception 'Validasi seed Agenda/Notulen publik gagal.';
  end if;

  if (select count(*) from public.public_aspirations where id in (
    'de000001-0000-4000-8000-000000000031',
    'de000001-0000-4000-8000-000000000032'
  )) <> 2 then
    raise exception 'Validasi seed Aspirasi publik gagal.';
  end if;

  if not exists (
    select 1 from public.public_announcements
    where slug = 'demo-jadwal-pemeliharaan-lingkungan'
      and is_active
  ) then
    raise exception 'Validasi seed Pengumuman publik gagal.';
  end if;

  if (select count(*) from public.public_history_timeline where id in (
    'de000001-0000-4000-8000-000000000051',
    'de000001-0000-4000-8000-000000000052'
  )) <> 2 then
    raise exception 'Validasi seed Sejarah publik gagal.';
  end if;
end
$verify$;

commit;

select *
from (
  values
    ('identitas_lokasi', (select count(*)::integer from public.system_settings where singleton and nullif(btrim(address), '') is not null and nullif(btrim(coalesce(map_config ->> 'label', '')), '') is not null)),
    ('dana', (select count(*)::integer from public.public_fund_activities where slug = 'demo-taman-blok-d')),
    ('transaksi_dana', (select count(*)::integer from public.public_fund_transactions where fund_activity_id = 'de000001-0000-4000-8000-000000000001')),
    ('agenda', (select count(*)::integer from public.public_agendas where id in ('de000001-0000-4000-8000-000000000021', 'de000001-0000-4000-8000-000000000022'))),
    ('notulen', (select count(*)::integer from public.public_agenda_minutes where agenda_id = 'de000001-0000-4000-8000-000000000022')),
    ('aspirasi', (select count(*)::integer from public.public_aspirations where id in ('de000001-0000-4000-8000-000000000031', 'de000001-0000-4000-8000-000000000032'))),
    ('pengumuman', (select count(*)::integer from public.public_announcements where slug = 'demo-jadwal-pemeliharaan-lingkungan')),
    ('sejarah', (select count(*)::integer from public.public_history_timeline where id in ('de000001-0000-4000-8000-000000000051', 'de000001-0000-4000-8000-000000000052')))
) as seeded(module, public_rows)
order by module;

-- Optional cleanup / rollback
--
-- Run only this DO block after changing confirm_cleanup to true. It hard-deletes
-- only deterministic IDs whose marker still identifies them as demo records.
-- Any mismatch or extra reference aborts the entire cleanup atomically.
-- The address/map-label fallback is intentionally preserved because it only
-- repaired previously blank public identity fields and contains no demo data.
do $cleanup$
declare
  confirm_cleanup boolean := false;
begin
  if not confirm_cleanup then
    raise notice 'Cleanup dilewati. Ubah confirm_cleanup menjadi true dan jalankan hanya blok cleanup ini.';
    return;
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('dconnect:demo-public-walkthrough:v1', 0)
  );

  if exists (
    select 1 from public.fund_activities
    where id = 'de000001-0000-4000-8000-000000000001'
      and slug <> 'demo-taman-blok-d'
  ) or exists (
    select 1 from public.fund_transactions
    where id in (
      'de000001-0000-4000-8000-000000000011',
      'de000001-0000-4000-8000-000000000012',
      'de000001-0000-4000-8000-000000000013'
    )
      and internal_note not like 'demo-public-walkthrough:%'
  ) or exists (
    select 1 from public.agendas
    where id in (
      'de000001-0000-4000-8000-000000000021',
      'de000001-0000-4000-8000-000000000022'
    )
      and slug not like 'demo-%'
  ) or exists (
    select 1 from public.gallery_albums
    where agenda_id in (
      'de000001-0000-4000-8000-000000000021',
      'de000001-0000-4000-8000-000000000022'
    )
  ) or exists (
    select 1 from public.agendas
    where recurrence_parent_id in (
      'de000001-0000-4000-8000-000000000021',
      'de000001-0000-4000-8000-000000000022'
    )
      and id not in (
        'de000001-0000-4000-8000-000000000021',
        'de000001-0000-4000-8000-000000000022'
      )
  ) or exists (
    select 1 from public.announcements
    where id = 'de000001-0000-4000-8000-000000000041'
      and slug <> 'demo-jadwal-pemeliharaan-lingkungan'
  ) or exists (
    select 1 from public.aspirations aspiration
    where aspiration.id in (
      'de000001-0000-4000-8000-000000000031',
      'de000001-0000-4000-8000-000000000032'
    )
      and not exists (
        select 1 from public.aspiration_votes vote
        where vote.aspiration_id = aspiration.id
          and vote.anonymous_token_hash like 'demo-public-walkthrough:%'
      )
  ) or exists (
    select 1 from public.history_timeline
    where id = 'de000001-0000-4000-8000-000000000051'
      and title <> 'Pembentukan Forum Warga Blok D'
  ) or exists (
    select 1 from public.history_timeline
    where id = 'de000001-0000-4000-8000-000000000052'
      and title <> 'Peresmian Ruang Terbuka Hijau'
  ) then
    raise exception 'Cleanup dibatalkan: satu atau lebih marker demo tidak cocok.';
  end if;

  delete from public.agenda_minutes
  where agenda_id in (
    'de000001-0000-4000-8000-000000000021',
    'de000001-0000-4000-8000-000000000022'
  );

  delete from public.agendas
  where id in (
    'de000001-0000-4000-8000-000000000021',
    'de000001-0000-4000-8000-000000000022'
  )
    and slug like 'demo-%';

  delete from public.aspiration_votes
  where aspiration_id in (
    'de000001-0000-4000-8000-000000000031',
    'de000001-0000-4000-8000-000000000032'
  )
    and anonymous_token_hash in (
      'demo-public-walkthrough:aspiration-lighting-upvote',
      'demo-public-walkthrough:aspiration-waste-upvote'
    );

  delete from public.aspirations
  where id in (
    'de000001-0000-4000-8000-000000000031',
    'de000001-0000-4000-8000-000000000032'
  );

  delete from public.announcements
  where id = 'de000001-0000-4000-8000-000000000041'
    and slug = 'demo-jadwal-pemeliharaan-lingkungan';

  delete from public.fund_transactions
  where id in (
    'de000001-0000-4000-8000-000000000011',
    'de000001-0000-4000-8000-000000000012',
    'de000001-0000-4000-8000-000000000013'
  )
    and internal_note like 'demo-public-walkthrough:%';

  delete from public.fund_activities
  where id = 'de000001-0000-4000-8000-000000000001'
    and slug = 'demo-taman-blok-d';

  delete from public.history_timeline
  where id in (
    'de000001-0000-4000-8000-000000000051',
    'de000001-0000-4000-8000-000000000052'
  );

  raise notice 'Seluruh data demo public walkthrough berhasil dibersihkan.';
end
$cleanup$;
