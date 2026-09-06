begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_email_not_blank check (btrim(email) <> ''),
  constraint profiles_display_name_not_blank check (btrim(display_name) <> '')
);

create unique index if not exists profiles_email_unique_idx
  on public.profiles (lower(email));

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null unique,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint roles_key_format check (key ~ '^[a-z][a-z0-9_]*$'),
  constraint roles_name_not_blank check (btrim(name) <> '')
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  description text not null,
  created_at timestamptz not null default now(),
  constraint permissions_key_format check (key ~ '^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$')
);

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_id, permission_id)
);

create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role_id)
);

create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  storage_bucket text not null,
  storage_path text not null,
  variant_paths jsonb not null default '{}'::jsonb,
  mime_type text not null,
  width integer,
  height integer,
  file_size bigint not null,
  caption text,
  alt_text text,
  source_module text not null,
  is_public boolean not null default false,
  uploaded_by uuid references auth.users(id) on delete set null,
  uploaded_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint media_storage_path_not_blank check (btrim(storage_path) <> ''),
  constraint media_file_size_valid check (file_size > 0 and file_size <= 10485760),
  constraint media_dimensions_valid check (
    (width is null and height is null) or (width > 0 and height > 0)
  ),
  constraint media_variant_paths_object check (jsonb_typeof(variant_paths) = 'object'),
  unique (storage_bucket, storage_path)
);

create index if not exists media_source_module_idx on public.media (source_module);
create index if not exists media_active_public_idx on public.media (is_public, uploaded_at desc)
  where deleted_at is null;

create table if not exists public.houses (
  id uuid primary key default gen_random_uuid(),
  house_number text not null unique,
  status text not null default 'vacant',
  participates_waste_fee boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint houses_number_format check (house_number ~ '^D[1-9][0-9]*$'),
  constraint houses_status_valid check (status in ('occupied', 'vacant', 'rented', 'inactive'))
);

create table if not exists public.resident_households (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.houses(id) on delete restrict,
  head_name text not null,
  whatsapp text,
  emergency_contact text,
  spouse_count integer not null default 0,
  spouse_data jsonb not null default '[]'::jsonb,
  children_count integer not null default 0,
  family_data jsonb not null default '{}'::jsonb,
  active_from date not null default current_date,
  active_until date,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint resident_head_name_not_blank check (btrim(head_name) <> ''),
  constraint resident_counts_nonnegative check (spouse_count >= 0 and children_count >= 0),
  constraint resident_spouse_data_array check (jsonb_typeof(spouse_data) = 'array'),
  constraint resident_family_data_object check (jsonb_typeof(family_data) = 'object'),
  constraint resident_active_period_valid check (
    active_until is null or active_until >= active_from
  ),
  constraint resident_active_has_no_end check (not is_active or active_until is null)
);

create unique index if not exists resident_one_active_household_per_house_idx
  on public.resident_households (house_id)
  where is_active and deleted_at is null;

create index if not exists resident_households_house_history_idx
  on public.resident_households (house_id, active_from desc);

create table if not exists public.dues_categories (
  id uuid primary key default gen_random_uuid(),
  type text not null unique,
  name text not null,
  default_amount numeric(14,2) not null,
  active_from date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint dues_categories_type_valid check (type in ('monthly_cash', 'waste')),
  constraint dues_categories_amount_valid check (default_amount >= 0),
  constraint dues_categories_name_not_blank check (btrim(name) <> '')
);

create table if not exists public.dues_period_rates (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.dues_categories(id) on delete restrict,
  period date not null,
  amount numeric(14,2) not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint dues_period_rates_month_start check (period = date_trunc('month', period)::date),
  constraint dues_period_rates_amount_valid check (amount >= 0)
);

create unique index if not exists dues_period_rates_active_unique_idx
  on public.dues_period_rates (category_id, period)
  where deleted_at is null;

create table if not exists public.dues_payments (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.houses(id) on delete restrict,
  category_id uuid not null references public.dues_categories(id) on delete restrict,
  period date not null,
  amount numeric(14,2) not null,
  paid_at timestamptz not null default now(),
  payment_method text not null,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  note text,
  batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint dues_payments_month_start check (period = date_trunc('month', period)::date),
  constraint dues_payments_amount_valid check (amount > 0),
  constraint dues_payments_method_valid check (payment_method in ('cash', 'transfer'))
);

create unique index if not exists dues_payments_active_unique_idx
  on public.dues_payments (house_id, category_id, period)
  where deleted_at is null;
create index if not exists dues_payments_period_idx
  on public.dues_payments (period desc, category_id) where deleted_at is null;

create table if not exists public.fund_activities (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text not null default '',
  target_amount numeric(14,2),
  deadline date,
  payment_config_override jsonb,
  is_public boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint fund_activities_title_not_blank check (btrim(title) <> ''),
  constraint fund_activities_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint fund_activities_target_valid check (target_amount is null or target_amount > 0),
  constraint fund_activities_payment_override_object check (
    payment_config_override is null or jsonb_typeof(payment_config_override) = 'object'
  )
);

create index if not exists fund_activities_public_latest_idx
  on public.fund_activities (created_at desc) where is_public and deleted_at is null;

create table if not exists public.fund_transactions (
  id uuid primary key default gen_random_uuid(),
  fund_activity_id uuid not null references public.fund_activities(id) on delete restrict,
  direction text not null,
  amount numeric(14,2) not null,
  description text not null,
  public_source_category text,
  receipt_media_id uuid references public.media(id) on delete set null,
  is_receipt_public boolean not null default false,
  internal_note text,
  transaction_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint fund_transactions_direction_valid check (direction in ('income', 'expense')),
  constraint fund_transactions_amount_valid check (amount > 0),
  constraint fund_transactions_description_not_blank check (btrim(description) <> '')
);

create index if not exists fund_transactions_activity_feed_idx
  on public.fund_transactions (fund_activity_id, transaction_at desc)
  where deleted_at is null;

create table if not exists public.agendas (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  title text not null,
  slug text not null unique,
  description text not null default '',
  location text not null,
  person_in_charge text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  recurrence_config jsonb,
  is_public boolean not null default true,
  qr_token_hash text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint agendas_reference_code_format check (
    reference_code ~ '^NRBD-[A-Z0-9]+-[0-9]{2}-[0-9]{2}-[0-9]{4}$'
  ),
  constraint agendas_title_not_blank check (btrim(title) <> ''),
  constraint agendas_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint agendas_location_not_blank check (btrim(location) <> ''),
  constraint agendas_person_in_charge_not_blank check (btrim(person_in_charge) <> ''),
  constraint agendas_time_valid check (end_at >= start_at),
  constraint agendas_recurrence_object check (
    recurrence_config is null or jsonb_typeof(recurrence_config) = 'object'
  )
);

create unique index if not exists agendas_qr_token_hash_unique_idx
  on public.agendas (qr_token_hash) where qr_token_hash is not null;
create index if not exists agendas_public_time_idx
  on public.agendas (start_at, end_at) where is_public and deleted_at is null;

create table if not exists public.agenda_minutes (
  id uuid primary key default gen_random_uuid(),
  agenda_id uuid not null unique references public.agendas(id) on delete restrict,
  content text not null default '',
  draft_content text not null default '',
  is_public boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null
);

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  agenda_id uuid not null references public.agendas(id) on delete restrict,
  house_id uuid not null references public.houses(id) on delete restrict,
  status text not null default 'absent',
  checked_at timestamptz,
  checked_by uuid references auth.users(id) on delete set null,
  source text not null default 'manual',
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint attendance_status_valid check (status in ('present', 'excused', 'absent')),
  constraint attendance_source_valid check (source in ('manual', 'qr'))
);

create unique index if not exists attendance_agenda_house_active_unique_idx
  on public.attendance_records (agenda_id, house_id) where deleted_at is null;

create table if not exists public.aspirations (
  id uuid primary key default gen_random_uuid(),
  content text not null,
  attachment_media_id uuid references public.media(id) on delete set null,
  status text not null default 'new',
  is_public boolean not null default true,
  official_response text,
  responded_by uuid references auth.users(id) on delete set null,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint aspirations_content_length check (char_length(btrim(content)) between 10 and 5000),
  constraint aspirations_status_valid check (status in ('new', 'completed', 'closed')),
  constraint aspirations_response_metadata check (
    (official_response is null and responded_by is null and responded_at is null)
    or (official_response is not null and responded_at is not null)
  )
);

create index if not exists aspirations_public_latest_idx
  on public.aspirations (created_at desc) where is_public and deleted_at is null;

create table if not exists public.aspiration_votes (
  id uuid primary key default gen_random_uuid(),
  aspiration_id uuid not null references public.aspirations(id) on delete cascade,
  anonymous_token_hash text not null,
  vote smallint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aspiration_votes_value_valid check (vote in (-1, 1)),
  unique (aspiration_id, anonymous_token_hash)
);

create index if not exists aspiration_votes_aspiration_idx
  on public.aspiration_votes (aspiration_id);

create table if not exists public.aspiration_submission_guards (
  id bigint generated always as identity primary key,
  anonymous_token_hash text not null,
  submitted_on date not null,
  aspiration_id uuid not null references public.aspirations(id) on delete cascade,
  submitted_at timestamptz not null default now(),
  unique (anonymous_token_hash, submitted_on)
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  content text not null,
  attachment_media_id uuid references public.media(id) on delete set null,
  is_pinned boolean not null default false,
  is_published boolean not null default false,
  publish_from timestamptz,
  publish_until timestamptz,
  published_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint announcements_title_not_blank check (btrim(title) <> ''),
  constraint announcements_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint announcements_content_not_blank check (btrim(content) <> ''),
  constraint announcements_publish_window_valid check (
    publish_until is null or publish_from is null or publish_until >= publish_from
  ),
  constraint announcements_published_at_required check (not is_published or published_at is not null)
);

create index if not exists announcements_public_feed_idx
  on public.announcements (is_pinned desc, published_at desc)
  where is_published and deleted_at is null;

create table if not exists public.gallery_albums (
  id uuid primary key default gen_random_uuid(),
  agenda_id uuid references public.agendas(id) on delete set null,
  title text not null,
  slug text not null unique,
  description text not null default '',
  cover_media_id uuid references public.media(id) on delete set null,
  visibility text not null default 'draft',
  max_photos integer,
  published_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint gallery_albums_title_not_blank check (btrim(title) <> ''),
  constraint gallery_albums_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint gallery_albums_visibility_valid check (visibility in ('draft', 'public')),
  constraint gallery_albums_max_photos_valid check (max_photos is null or max_photos > 0),
  constraint gallery_albums_published_at_required check (
    visibility <> 'public' or published_at is not null
  )
);

create index if not exists gallery_albums_public_latest_idx
  on public.gallery_albums (published_at desc) where visibility = 'public' and deleted_at is null;

create table if not exists public.gallery_album_items (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.gallery_albums(id) on delete restrict,
  media_id uuid not null references public.media(id) on delete restrict,
  caption text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint gallery_album_items_sort_nonnegative check (sort_order >= 0)
);

create unique index if not exists gallery_album_items_active_media_unique_idx
  on public.gallery_album_items (album_id, media_id) where deleted_at is null;
create index if not exists gallery_album_items_sort_idx
  on public.gallery_album_items (album_id, sort_order) where deleted_at is null;

create table if not exists public.history_timeline (
  id uuid primary key default gen_random_uuid(),
  month smallint not null,
  year smallint not null,
  title text not null,
  description text not null,
  media_id uuid references public.media(id) on delete set null,
  sort_order integer not null default 0,
  is_public boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  constraint history_month_valid check (month between 1 and 12),
  constraint history_year_valid check (year between 1900 and 2200),
  constraint history_title_not_blank check (btrim(title) <> ''),
  constraint history_description_not_blank check (btrim(description) <> ''),
  constraint history_sort_nonnegative check (sort_order >= 0)
);

create index if not exists history_timeline_public_sort_idx
  on public.history_timeline (sort_order, year, month) where is_public and deleted_at is null;

create table if not exists public.community_profile (
  singleton boolean primary key default true,
  vision text not null,
  missions jsonb not null default '[]'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint community_profile_singleton check (singleton),
  constraint community_profile_vision_not_blank check (btrim(vision) <> ''),
  constraint community_profile_missions_array check (jsonb_typeof(missions) = 'array')
);

create table if not exists public.homepage_settings (
  singleton boolean primary key default true,
  hero_content jsonb not null,
  section_order text[] not null,
  section_visibility jsonb not null,
  draft_hero_content jsonb,
  draft_section_order text[],
  draft_section_visibility jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  published_by uuid references auth.users(id) on delete set null,
  published_at timestamptz not null default now(),
  constraint homepage_settings_singleton check (singleton),
  constraint homepage_settings_hero_object check (
    jsonb_typeof(hero_content) = 'object'
    and hero_content ?& array['heading', 'tagline', 'description', 'platform_description']
  ),
  constraint homepage_settings_visibility_object check (
    jsonb_typeof(section_visibility) = 'object'
    and section_visibility ?& array['funds', 'agenda', 'aspirations', 'announcements', 'statistics', 'vision_mission', 'history', 'gallery', 'maps']
    and (
      section_visibility
      - array['funds', 'agenda', 'aspirations', 'announcements', 'statistics', 'vision_mission', 'history', 'gallery', 'maps']::text[]
    ) = '{}'::jsonb
  ),
  constraint homepage_settings_draft_hero_object check (
    draft_hero_content is null
    or (
      jsonb_typeof(draft_hero_content) = 'object'
      and draft_hero_content ?& array['heading', 'tagline', 'description', 'platform_description']
    )
  ),
  constraint homepage_settings_draft_visibility_object check (
    draft_section_visibility is null
    or (
      jsonb_typeof(draft_section_visibility) = 'object'
      and draft_section_visibility ?& array['funds', 'agenda', 'aspirations', 'announcements', 'statistics', 'vision_mission', 'history', 'gallery', 'maps']
      and (
        draft_section_visibility
        - array['funds', 'agenda', 'aspirations', 'announcements', 'statistics', 'vision_mission', 'history', 'gallery', 'maps']::text[]
      ) = '{}'::jsonb
    )
  ),
  constraint homepage_settings_section_order_valid check (
    cardinality(section_order) = 9
    and section_order <@ array['funds', 'agenda', 'aspirations', 'announcements', 'statistics', 'vision_mission', 'history', 'gallery', 'maps']::text[]
    and array['funds', 'agenda', 'aspirations', 'announcements', 'statistics', 'vision_mission', 'history', 'gallery', 'maps']::text[] <@ section_order
  ),
  constraint homepage_settings_draft_section_order_valid check (
    draft_section_order is null
    or (
      cardinality(draft_section_order) = 9
      and draft_section_order <@ array['funds', 'agenda', 'aspirations', 'announcements', 'statistics', 'vision_mission', 'history', 'gallery', 'maps']::text[]
      and array['funds', 'agenda', 'aspirations', 'announcements', 'statistics', 'vision_mission', 'history', 'gallery', 'maps']::text[] <@ draft_section_order
    )
  )
);

create table if not exists public.system_settings (
  singleton boolean primary key default true,
  system_name text not null,
  tagline text not null,
  logo_media_id uuid references public.media(id) on delete set null,
  address text not null default '',
  map_config jsonb not null default '{}'::jsonb,
  default_qris_media_id uuid references public.media(id) on delete set null,
  default_dana jsonb not null default '{}'::jsonb,
  default_bank_va jsonb not null default '{}'::jsonb,
  default_monthly_cash numeric(14,2) not null default 30000,
  default_waste_fee numeric(14,2) not null default 25000,
  footer_text text not null default '',
  social_links jsonb not null default '[]'::jsonb,
  maintenance_mode boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint system_settings_singleton check (singleton),
  constraint system_settings_name_not_blank check (btrim(system_name) <> ''),
  constraint system_settings_tagline_not_blank check (btrim(tagline) <> ''),
  constraint system_settings_map_object check (jsonb_typeof(map_config) = 'object'),
  constraint system_settings_dana_object check (jsonb_typeof(default_dana) = 'object'),
  constraint system_settings_bank_object check (jsonb_typeof(default_bank_va) = 'object'),
  constraint system_settings_social_array check (jsonb_typeof(social_links) = 'array'),
  constraint system_settings_dues_nonnegative check (
    default_monthly_cash >= 0 and default_waste_fee >= 0
  )
);

create table if not exists public.system_information (
  singleton boolean primary key default true,
  system_name text not null,
  version text not null,
  last_update date not null,
  note text not null default '',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint system_information_singleton check (singleton),
  constraint system_information_name_not_blank check (btrim(system_name) <> ''),
  constraint system_information_version_format check (version ~ '^v[0-9]+\.[0-9]+\.[0-9]+$')
);

create table if not exists public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  document_type text not null unique,
  title text not null,
  content text not null,
  is_published boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint legal_documents_type_valid check (document_type in ('privacy_policy', 'terms_of_use')),
  constraint legal_documents_title_not_blank check (btrim(title) <> ''),
  constraint legal_documents_content_not_blank check (btrim(content) <> '')
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  module text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_module_entity_idx
  on public.audit_logs (module, entity_id, created_at desc);

create table if not exists public.public_change_events (
  id bigint generated always as identity primary key,
  module text not null,
  entity_id uuid,
  action text not null,
  occurred_at timestamptz not null default now()
);

create index if not exists public_change_events_occurred_at_idx
  on public.public_change_events (occurred_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.set_created_by()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null then
    new.created_by = auth.uid();
  end if;
  return new;
end;
$$;

create or replace function public.protect_created_by()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and session_user not in ('postgres', 'supabase_admin') then
    new.created_by = old.created_by;
  end if;
  return new;
end;
$$;

create or replace function public.set_uploaded_by()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.uploaded_by = auth.uid();
  elsif tg_op = 'UPDATE'
        and coalesce(auth.role(), '') <> 'service_role'
        and session_user not in ('postgres', 'supabase_admin') then
    new.uploaded_by = old.uploaded_by;
  end if;
  return new;
end;
$$;

create or replace function public.set_recorded_by()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.recorded_by = auth.uid();
  elsif tg_op = 'UPDATE'
        and coalesce(auth.role(), '') <> 'service_role'
        and session_user not in ('postgres', 'supabase_admin') then
    new.recorded_by = old.recorded_by;
  end if;
  return new;
end;
$$;

create or replace function public.set_assigned_by()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null then
    new.assigned_by = auth.uid();
  end if;
  return new;
end;
$$;

create or replace function public.set_content_updated_by()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null then
    new.updated_by = auth.uid();
  end if;
  return new;
end;
$$;

create or replace function public.set_aspiration_response_metadata()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' or new.official_response is distinct from old.official_response then
    if new.official_response is null then
      new.responded_by = null;
      new.responded_at = null;
    else
      new.responded_by = auth.uid();
      new.responded_at = now();
    end if;
  elsif coalesce(auth.role(), '') <> 'service_role'
        and session_user not in ('postgres', 'supabase_admin') then
    new.responded_by = old.responded_by;
    new.responded_at = old.responded_at;
  end if;
  return new;
end;
$$;

create or replace function public.set_publish_metadata()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not old.is_published or new.published_at is null) then
    new.published_at = coalesce(new.published_at, now());
  elsif tg_op = 'UPDATE'
        and new.is_published = old.is_published
        and coalesce(auth.role(), '') <> 'service_role'
        and session_user not in ('postgres', 'supabase_admin') then
    new.published_at = old.published_at;
  end if;
  return new;
end;
$$;

create or replace function public.set_gallery_publish_metadata()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.visibility = 'public'
     and (tg_op = 'INSERT' or old.visibility <> 'public' or new.published_at is null) then
    new.published_at = coalesce(new.published_at, now());
  elsif tg_op = 'UPDATE'
        and new.visibility = old.visibility
        and coalesce(auth.role(), '') <> 'service_role'
        and session_user not in ('postgres', 'supabase_admin') then
    new.published_at = old.published_at;
  end if;
  return new;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, new.id::text || '@invalid.local'),
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(new.email, 'Pengurus'), '@', 1))
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = excluded.display_name,
        updated_at = now();
  return new;
end;
$$;

create or replace function public.sync_auth_user_email()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
      set email = coalesce(new.email, new.id::text || '@invalid.local')
      where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.sync_auth_user_email();

create or replace function public.is_active_account()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.is_active
  );
$$;

create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    join public.roles r on r.id = ur.role_id
    where p.id = auth.uid()
      and p.is_active
      and r.key = 'superadmin'
  );
$$;

create or replace function public.has_permission(permission_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select public.is_superadmin()
    or exists (
      select 1
      from public.profiles p
      join public.user_roles ur on ur.user_id = p.id
      join public.role_permissions rp on rp.role_id = ur.role_id
      join public.permissions perm on perm.id = rp.permission_id
      where p.id = auth.uid()
        and p.is_active
        and perm.key = permission_key
    );
$$;

create or replace function public.enforce_soft_delete_permissions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  update_permission text := tg_argv[0];
  delete_permission text := coalesce(tg_argv[1], tg_argv[0]);
  special_field text := nullif(tg_argv[2], '');
  special_permission text := nullif(tg_argv[3], '');
  old_data jsonb := to_jsonb(old);
  new_data jsonb := to_jsonb(new);
  old_deleted_at timestamptz := nullif(old_data ->> 'deleted_at', '')::timestamptz;
  new_deleted_at timestamptz := nullif(new_data ->> 'deleted_at', '')::timestamptz;
  content_changed boolean;
  special_changed boolean := false;
begin
  if coalesce(auth.role(), '') = 'service_role'
     or session_user in ('postgres', 'supabase_admin')
     or public.is_superadmin() then
    if old_deleted_at is distinct from new_deleted_at then
      new.deleted_by = case when new_deleted_at is null then null else auth.uid() end;
    end if;
    return new;
  end if;

  if special_field is not null then
    special_changed := (old_data -> special_field) is distinct from (new_data -> special_field);
    content_changed :=
      (old_data - array['updated_at', 'deleted_at', 'deleted_by', special_field])
        is distinct from
      (new_data - array['updated_at', 'deleted_at', 'deleted_by', special_field]);
  else
    content_changed :=
      (old_data - array['updated_at', 'deleted_at', 'deleted_by'])
        is distinct from
      (new_data - array['updated_at', 'deleted_at', 'deleted_by']);
  end if;

  if old_deleted_at is distinct from new_deleted_at then
    if new_deleted_at is null then
      if not public.has_permission('trash.manage') then
        raise exception 'Hak akses restore data tidak tersedia.' using errcode = '42501';
      end if;
      new.deleted_by = null;
    else
      if not public.has_permission(delete_permission) then
        raise exception 'Hak akses hapus data tidak tersedia.' using errcode = '42501';
      end if;
      new.deleted_at = now();
      new.deleted_by = auth.uid();
    end if;
  elsif (old_data -> 'deleted_by') is distinct from (new_data -> 'deleted_by') then
    raise exception 'Metadata penghapus dikelola oleh sistem.' using errcode = '42501';
  end if;

  if content_changed and not public.has_permission(update_permission) then
    raise exception 'Hak akses ubah data tidak tersedia.' using errcode = '42501';
  end if;

  if special_changed
     and not public.has_permission(update_permission)
     and not public.has_permission(special_permission) then
    raise exception 'Hak akses perubahan khusus tidak tersedia.' using errcode = '42501';
  end if;

  return new;
end;
$$;

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  old_data jsonb;
  new_data jsonb;
  record_data jsonb;
  record_id uuid;
  audit_action text;
begin
  old_data := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  new_data := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
  record_data := coalesce(new_data, old_data);

  begin
    record_id := nullif(record_data ->> 'id', '')::uuid;
  exception when invalid_text_representation then
    record_id := null;
  end;

  audit_action := lower(tg_op);
  if tg_op = 'UPDATE' and (old_data ->> 'deleted_at') is distinct from (new_data ->> 'deleted_at') then
    audit_action := case when new_data ->> 'deleted_at' is null then 'restore' else 'soft_delete' end;
  end if;

  insert into public.audit_logs (
    actor_user_id,
    action,
    module,
    entity_id,
    before_data,
    after_data
  ) values (
    auth.uid(),
    audit_action,
    tg_argv[0],
    record_id,
    old_data,
    new_data
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.emit_public_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  row_data jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  old_data jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else '{}'::jsonb end;
  module_name text := tg_argv[0];
  strategy text := tg_argv[1];
  is_visible boolean := false;
  record_id uuid;
  parent_id uuid;
begin
  begin
    record_id := nullif(row_data ->> 'id', '')::uuid;
  exception when invalid_text_representation then
    record_id := null;
  end;

  if strategy = 'always' then
    is_visible := true;
  elsif strategy like 'boolean:%' then
    is_visible := coalesce((row_data ->> split_part(strategy, ':', 2))::boolean, false)
      or coalesce((old_data ->> split_part(strategy, ':', 2))::boolean, false);
  elsif strategy like 'value:%:%' then
    is_visible := (row_data ->> split_part(strategy, ':', 2)) = split_part(strategy, ':', 3)
      or (old_data ->> split_part(strategy, ':', 2)) = split_part(strategy, ':', 3);
  elsif strategy = 'parent_fund' then
    parent_id := nullif(row_data ->> 'fund_activity_id', '')::uuid;
    select exists (
      select 1 from public.fund_activities f
      where f.id = parent_id and f.is_public and f.deleted_at is null
    ) into is_visible;
  elsif strategy = 'parent_agenda' then
    parent_id := nullif(row_data ->> 'agenda_id', '')::uuid;
    select exists (
      select 1 from public.agendas a
      where a.id = parent_id and a.is_public and a.deleted_at is null
    ) into is_visible;
  elsif strategy = 'parent_aspiration' then
    parent_id := nullif(row_data ->> 'aspiration_id', '')::uuid;
    select exists (
      select 1 from public.aspirations a
      where a.id = parent_id and a.is_public and a.deleted_at is null
    ) into is_visible;
  elsif strategy = 'parent_album' then
    parent_id := nullif(row_data ->> 'album_id', '')::uuid;
    select exists (
      select 1 from public.gallery_albums ga
      where ga.id = parent_id and ga.visibility = 'public' and ga.deleted_at is null
    ) into is_visible;
  end if;

  if is_visible then
    insert into public.public_change_events (module, entity_id, action)
    values (module_name, record_id, lower(tg_op));
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles', 'roles', 'media', 'houses', 'resident_households',
    'dues_categories', 'dues_period_rates', 'dues_payments',
    'fund_activities', 'fund_transactions', 'agendas', 'agenda_minutes',
    'attendance_records', 'aspirations', 'aspiration_votes', 'announcements',
    'gallery_albums', 'gallery_album_items', 'history_timeline',
    'community_profile', 'homepage_settings', 'system_settings',
    'system_information', 'legal_documents'
  ] loop
    execute format('drop trigger if exists %I on public.%I', '00_set_updated_at', table_name);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      '00_set_updated_at', table_name
    );
  end loop;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'houses', 'resident_households', 'dues_period_rates', 'fund_activities',
    'fund_transactions', 'agendas', 'announcements', 'gallery_albums',
    'history_timeline'
  ] loop
    execute format('drop trigger if exists %I on public.%I', '02_set_created_by', table_name);
    execute format(
      'create trigger %I before insert on public.%I for each row execute function public.set_created_by()',
      '02_set_created_by', table_name
    );
    execute format('drop trigger if exists %I on public.%I', '03_protect_created_by', table_name);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.protect_created_by()',
      '03_protect_created_by', table_name
    );
  end loop;
end;
$$;

drop trigger if exists set_media_uploader on public.media;
create trigger set_media_uploader
  before insert or update on public.media
  for each row execute function public.set_uploaded_by();

drop trigger if exists set_dues_recorder on public.dues_payments;
create trigger set_dues_recorder
  before insert or update on public.dues_payments
  for each row execute function public.set_recorded_by();

drop trigger if exists set_role_assigner on public.user_roles;
create trigger set_role_assigner
  before insert on public.user_roles
  for each row execute function public.set_assigned_by();

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'agenda_minutes', 'community_profile', 'homepage_settings',
    'system_settings', 'system_information', 'legal_documents'
  ] loop
    execute format('drop trigger if exists %I on public.%I', '05_set_content_updated_by', table_name);
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.set_content_updated_by()',
      '05_set_content_updated_by', table_name
    );
  end loop;
end;
$$;

drop trigger if exists set_aspiration_response_metadata on public.aspirations;
create trigger set_aspiration_response_metadata
  before insert or update on public.aspirations
  for each row execute function public.set_aspiration_response_metadata();

drop trigger if exists set_announcement_publish_metadata on public.announcements;
create trigger set_announcement_publish_metadata
  before insert or update on public.announcements
  for each row execute function public.set_publish_metadata();

drop trigger if exists set_gallery_publish_metadata on public.gallery_albums;
create trigger set_gallery_publish_metadata
  before insert or update on public.gallery_albums
  for each row execute function public.set_gallery_publish_metadata();

do $$
declare
  item record;
begin
  for item in
    select * from (values
      ('media', 'media.manage', 'media.manage'),
      ('houses', 'residents.update', 'residents.delete'),
      ('resident_households', 'residents.update', 'residents.delete'),
      ('dues_categories', 'dues.manage', 'dues.manage'),
      ('dues_period_rates', 'dues.manage', 'dues.manage'),
      ('dues_payments', 'dues.manage', 'dues.manage'),
      ('fund_activities', 'funds.update', 'funds.delete'),
      ('fund_transactions', 'funds.update', 'funds.delete'),
      ('agendas', 'agenda.update', 'agenda.delete'),
      ('agenda_minutes', 'minutes.manage', 'minutes.manage'),
      ('attendance_records', 'attendance.manage', 'attendance.manage'),
      ('aspirations', 'aspiration.manage', 'aspiration.delete'),
      ('announcements', 'announcements.manage', 'announcements.manage'),
      ('gallery_albums', 'gallery.manage', 'gallery.manage'),
      ('gallery_album_items', 'gallery.manage', 'gallery.manage'),
      ('history_timeline', 'history.manage', 'history.manage')
    ) as permissions(table_name, update_key, delete_key)
  loop
    execute format('drop trigger if exists %I on public.%I', '10_enforce_soft_delete', item.table_name);
    if item.table_name = 'aspirations' then
      execute format(
        'create trigger %I before update on public.%I for each row execute function public.enforce_soft_delete_permissions(%L, %L, %L, %L)',
        '10_enforce_soft_delete', item.table_name, item.update_key, item.delete_key,
        'is_public', 'aspiration.hide'
      );
    else
      execute format(
        'create trigger %I before update on public.%I for each row execute function public.enforce_soft_delete_permissions(%L, %L)',
        '10_enforce_soft_delete', item.table_name, item.update_key, item.delete_key
      );
    end if;
  end loop;
end;
$$;

do $$
declare
  item record;
begin
  for item in
    select * from (values
      ('profiles', 'users'),
      ('roles', 'roles'),
      ('permissions', 'permissions'),
      ('role_permissions', 'role_permissions'),
      ('user_roles', 'user_roles'),
      ('media', 'media'),
      ('houses', 'residents'),
      ('resident_households', 'residents'),
      ('dues_categories', 'dues'),
      ('dues_period_rates', 'dues'),
      ('dues_payments', 'dues'),
      ('fund_activities', 'funds'),
      ('fund_transactions', 'funds'),
      ('agendas', 'agenda'),
      ('agenda_minutes', 'minutes'),
      ('attendance_records', 'attendance'),
      ('aspirations', 'aspiration'),
      ('announcements', 'announcements'),
      ('gallery_albums', 'gallery'),
      ('gallery_album_items', 'gallery'),
      ('history_timeline', 'history'),
      ('community_profile', 'homepage'),
      ('homepage_settings', 'homepage'),
      ('system_settings', 'settings'),
      ('system_information', 'system_info'),
      ('legal_documents', 'legal')
    ) as audited(table_name, module_name)
  loop
    execute format('drop trigger if exists %I on public.%I', '90_write_audit_log', item.table_name);
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log(%L)',
      '90_write_audit_log', item.table_name, item.module_name
    );
  end loop;
end;
$$;

drop trigger if exists emit_public_fund_activities on public.fund_activities;
create trigger emit_public_fund_activities
  after insert or update or delete on public.fund_activities
  for each row execute function public.emit_public_change('funds', 'boolean:is_public');

drop trigger if exists emit_public_fund_transactions on public.fund_transactions;
create trigger emit_public_fund_transactions
  after insert or update or delete on public.fund_transactions
  for each row execute function public.emit_public_change('funds', 'parent_fund');

drop trigger if exists emit_public_agendas on public.agendas;
create trigger emit_public_agendas
  after insert or update or delete on public.agendas
  for each row execute function public.emit_public_change('agenda', 'boolean:is_public');

drop trigger if exists emit_public_agenda_minutes on public.agenda_minutes;
create trigger emit_public_agenda_minutes
  after insert or update or delete on public.agenda_minutes
  for each row execute function public.emit_public_change('agenda', 'boolean:is_public');

drop trigger if exists emit_public_attendance on public.attendance_records;
create trigger emit_public_attendance
  after insert or update or delete on public.attendance_records
  for each row execute function public.emit_public_change('attendance', 'parent_agenda');

drop trigger if exists emit_public_aspirations on public.aspirations;
create trigger emit_public_aspirations
  after insert or update or delete on public.aspirations
  for each row execute function public.emit_public_change('aspirations', 'boolean:is_public');

drop trigger if exists emit_public_aspiration_votes on public.aspiration_votes;
create trigger emit_public_aspiration_votes
  after insert or update or delete on public.aspiration_votes
  for each row execute function public.emit_public_change('aspirations', 'parent_aspiration');

drop trigger if exists emit_public_announcements on public.announcements;
create trigger emit_public_announcements
  after insert or update or delete on public.announcements
  for each row execute function public.emit_public_change('announcements', 'boolean:is_published');

drop trigger if exists emit_public_gallery_albums on public.gallery_albums;
create trigger emit_public_gallery_albums
  after insert or update or delete on public.gallery_albums
  for each row execute function public.emit_public_change('gallery', 'value:visibility:public');

drop trigger if exists emit_public_gallery_items on public.gallery_album_items;
create trigger emit_public_gallery_items
  after insert or update or delete on public.gallery_album_items
  for each row execute function public.emit_public_change('gallery', 'parent_album');

drop trigger if exists emit_public_history on public.history_timeline;
create trigger emit_public_history
  after insert or update or delete on public.history_timeline
  for each row execute function public.emit_public_change('history', 'boolean:is_public');

drop trigger if exists emit_public_homepage_settings on public.homepage_settings;
create trigger emit_public_homepage_settings
  after update on public.homepage_settings
  for each row execute function public.emit_public_change('homepage', 'always');

drop trigger if exists emit_public_system_settings on public.system_settings;
create trigger emit_public_system_settings
  after update on public.system_settings
  for each row execute function public.emit_public_change('settings', 'always');

drop trigger if exists emit_public_system_information on public.system_information;
create trigger emit_public_system_information
  after update on public.system_information
  for each row execute function public.emit_public_change('system_info', 'always');

drop trigger if exists emit_public_community_profile on public.community_profile;
create trigger emit_public_community_profile
  after update on public.community_profile
  for each row execute function public.emit_public_change('community_profile', 'always');

drop trigger if exists emit_public_legal_documents on public.legal_documents;
create trigger emit_public_legal_documents
  after insert or update or delete on public.legal_documents
  for each row execute function public.emit_public_change('legal', 'boolean:is_published');

insert into public.permissions (key, description)
values
  ('residents.view', 'Melihat data warga privat'),
  ('residents.create', 'Menambah data rumah dan warga'),
  ('residents.update', 'Mengubah data rumah dan warga'),
  ('residents.delete', 'Melakukan soft delete data rumah dan warga'),
  ('dues.view', 'Melihat iuran warga privat'),
  ('dues.manage', 'Mencatat dan mengoreksi iuran warga'),
  ('dues.export', 'Mengekspor laporan iuran'),
  ('funds.view', 'Melihat administrasi dana kegiatan'),
  ('funds.create', 'Membuat dana kegiatan'),
  ('funds.update', 'Mengubah dana kegiatan dan transaksinya'),
  ('funds.delete', 'Melakukan soft delete dana kegiatan dan transaksi'),
  ('agenda.view', 'Melihat administrasi agenda'),
  ('agenda.create', 'Membuat agenda'),
  ('agenda.update', 'Mengubah agenda'),
  ('agenda.delete', 'Melakukan soft delete agenda'),
  ('attendance.manage', 'Mengelola absensi agenda'),
  ('minutes.view', 'Melihat notulen'),
  ('minutes.manage', 'Mengelola notulen dan draft'),
  ('aspiration.view', 'Melihat semua aspirasi termasuk yang disembunyikan'),
  ('aspiration.manage', 'Menanggapi dan mengubah status aspirasi'),
  ('aspiration.hide', 'Menyembunyikan atau menampilkan aspirasi'),
  ('aspiration.delete', 'Melakukan soft delete aspirasi'),
  ('announcements.view', 'Melihat administrasi pengumuman'),
  ('announcements.manage', 'Mengelola pengumuman'),
  ('gallery.view', 'Melihat administrasi galeri'),
  ('gallery.manage', 'Mengelola album dan foto galeri'),
  ('history.manage', 'Mengelola sejarah Blok D'),
  ('media.view', 'Melihat Media Library'),
  ('media.manage', 'Mengelola dan mengunggah media'),
  ('users.manage', 'Mengelola akun pengurus'),
  ('roles.manage', 'Mengelola role'),
  ('permissions.manage', 'Mengelola permission role'),
  ('homepage.manage', 'Mengelola homepage dan visi misi'),
  ('settings.manage', 'Mengelola system settings'),
  ('system_info.manage', 'Mengelola system information'),
  ('audit.view', 'Melihat audit log'),
  ('trash.manage', 'Melihat dan memulihkan Trash')
on conflict (key) do update set description = excluded.description;

insert into public.roles (key, name, description, is_system)
values
  ('superadmin', 'Superadmin', 'Akses penuh dan bypass seluruh permission.', true),
  ('bendahara', 'Bendahara', 'Template awal pengelola dana kegiatan.', true),
  ('korling', 'Korling', 'Template awal pengelola warga, iuran, absensi, dan aspirasi.', true),
  ('sekretaris', 'Sekretaris', 'Template awal pengelola agenda, notulen, pengumuman, galeri, dan sejarah.', true)
on conflict (key) do update
  set name = excluded.name,
      description = excluded.description,
      is_system = excluded.is_system,
      updated_at = now();

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on (
  (r.key = 'bendahara' and p.key in ('funds.view', 'funds.create', 'funds.update', 'funds.delete', 'media.view', 'media.manage'))
  or
  (r.key = 'korling' and p.key in (
    'residents.view', 'residents.create', 'residents.update', 'residents.delete',
    'dues.view', 'dues.manage', 'dues.export', 'attendance.manage',
    'aspiration.view', 'aspiration.manage', 'aspiration.hide', 'aspiration.delete'
  ))
  or
  (r.key = 'sekretaris' and p.key in (
    'agenda.view', 'agenda.create', 'agenda.update', 'agenda.delete',
    'minutes.view', 'minutes.manage', 'announcements.view', 'announcements.manage',
    'gallery.view', 'gallery.manage', 'history.manage', 'media.view', 'media.manage'
  ))
)
on conflict do nothing;

insert into public.dues_categories (type, name, default_amount, active_from)
values
  ('monthly_cash', 'Kas Bulanan', 30000, date '2026-08-01'),
  ('waste', 'Iuran Sampah', 25000, date '2026-08-01')
on conflict (type) do update
  set name = excluded.name,
      default_amount = excluded.default_amount,
      updated_at = now();

insert into public.dues_period_rates (category_id, period, amount)
select id, date '2026-08-01', default_amount
from public.dues_categories
on conflict (category_id, period) where deleted_at is null do nothing;

insert into public.community_profile (singleton, vision, missions)
values (
  true,
  'Mewujudkan lingkungan Blok D yang aman, harmonis, transparan, aktif, dan terhubung melalui pemanfaatan teknologi.',
  '["Meningkatkan keterbukaan informasi warga", "Memperkuat kebersamaan dan partisipasi", "Mendukung administrasi lingkungan yang rapi"]'::jsonb
)
on conflict (singleton) do nothing;

insert into public.homepage_settings (
  singleton,
  hero_content,
  section_order,
  section_visibility
)
values (
  true,
  jsonb_build_object(
    'heading', 'Selamat Datang di D-Connect',
    'tagline', 'Digital Community Platform for Blok D',
    'description', 'Tempat di mana seluruh warga Blok D dapat beraspirasi, berdiskusi, memperoleh informasi, dan bersama-sama membangun lingkungan yang lebih baik melalui satu platform digital.',
    'platform_description', 'Portal digital resmi Blok D Perumahan Nirwana Residence yang menghadirkan transparansi kas/dana kegiatan, agenda kegiatan warga, pengumuman, administrasi lingkungan, serta berbagai layanan digital dalam satu platform.'
  ),
  array['funds', 'agenda', 'aspirations', 'announcements', 'statistics', 'vision_mission', 'history', 'gallery', 'maps'],
  '{"funds":true,"agenda":true,"aspirations":true,"announcements":true,"statistics":true,"vision_mission":true,"history":true,"gallery":true,"maps":true}'::jsonb
)
on conflict (singleton) do nothing;

insert into public.system_settings (
  singleton,
  system_name,
  tagline,
  footer_text
)
values (
  true,
  'D-Connect',
  'Digital Community Platform for Blok D',
  'Nirwana Residence Blok D'
)
on conflict (singleton) do nothing;

insert into public.system_information (
  singleton,
  system_name,
  version,
  last_update,
  note
)
values (true, 'D-Connect', 'v1.0.0', date '2026-08-09', 'Built With Love')
on conflict (singleton) do nothing;

insert into public.legal_documents (document_type, title, content, is_published)
values
  ('privacy_policy', 'Kebijakan Privasi', 'Konten Kebijakan Privasi akan dilengkapi sebelum produksi.', false),
  ('terms_of_use', 'Ketentuan Penggunaan', 'Konten Ketentuan Penggunaan akan dilengkapi sebelum produksi.', false)
on conflict (document_type) do nothing;

-- Initial seed operations are infrastructure setup, not user activity.
truncate table public.audit_logs restart identity;

commit;
