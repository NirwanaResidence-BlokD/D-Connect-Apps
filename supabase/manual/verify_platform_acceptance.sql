-- D-Connect platform acceptance verifier
-- Read-only: this query inspects catalog metadata and function definitions.
with optimized_media_sizes as (
  select
    media.id,
    count(distinct variant.key) as resolved_variant_count,
    count(distinct variant.value) as resolved_object_count,
    sum(object_size.file_size) as total_file_size
  from public.media media
  cross join lateral jsonb_each_text(media.variant_paths) variant
  join storage.objects object
    on object.bucket_id = media.storage_bucket
   and object.name = variant.value
  cross join lateral (
    select case
      when object.metadata ->> 'size' ~ '^[0-9]{1,8}$'
        then (object.metadata ->> 'size')::bigint
      else null
    end as file_size
  ) object_size
  where variant.key in ('thumbnail', 'medium', 'large')
    and object_size.file_size between 1 and 10485760
  group by media.id
), complete_media_sizes as (
  select id, total_file_size
  from optimized_media_sizes
  where resolved_variant_count = 3
    and resolved_object_count = 3
    and total_file_size between 1 and 31457280
), media_file_size_check as (
  select
    'optimized media file size matches Storage metadata'::text as check_name,
    count(*) = 0 as passed,
    format('%s mismatched media row(s)', count(*)) as detail
  from complete_media_sizes measured
  join public.media media on media.id = measured.id
  where media.file_size is distinct from measured.total_file_size
), required_views(name) as (
  values
    ('public_agenda_minutes'),
    ('public_agendas'),
    ('public_announcements'),
    ('public_aspirations'),
    ('public_attendance_summary'),
    ('public_community_profile'),
    ('public_fund_activities'),
    ('public_fund_transactions'),
    ('public_dues_status'),
    ('public_gallery_album_items'),
    ('public_gallery_albums'),
    ('public_history_timeline'),
    ('public_homepage_settings'),
    ('public_legal_documents'),
    ('public_media'),
    ('public_statistics'),
    ('public_system_information'),
    ('public_system_settings')
), view_checks as (
  select
    'public view invoker: ' || required.name as check_name,
    public_view.oid is not null
      and coalesce((
        select option_value::boolean
        from pg_catalog.pg_options_to_table(public_view.reloptions)
        where option_name = 'security_invoker'
      ), false)
      and coalesce((
        select option_value::boolean
        from pg_catalog.pg_options_to_table(public_view.reloptions)
        where option_name = 'security_barrier'
      ), false)
      and pg_catalog.has_table_privilege('anon', public_view.oid, 'select')
      and pg_catalog.has_table_privilege('authenticated', public_view.oid, 'select')
      and pg_catalog.has_table_privilege('service_role', public_view.oid, 'select') as passed,
    coalesce(array_to_string(public_view.reloptions, ', '), 'missing') as detail
  from required_views required
  left join pg_catalog.pg_namespace public_schema
    on public_schema.nspname = 'public'
  left join pg_catalog.pg_class public_view
    on public_view.relnamespace = public_schema.oid
   and public_view.relname = required.name
   and public_view.relkind = 'v'
), projection_checks as (
  select
    'private projection: ' || required.name as check_name,
    projection.oid is not null
      and not coalesce((
        select option_value::boolean
        from pg_catalog.pg_options_to_table(projection.reloptions)
        where option_name = 'security_invoker'
      ), false)
      and coalesce((
        select option_value::boolean
        from pg_catalog.pg_options_to_table(projection.reloptions)
        where option_name = 'security_barrier'
      ), false)
      and pg_catalog.has_table_privilege('anon', projection.oid, 'select')
      and pg_catalog.has_table_privilege('authenticated', projection.oid, 'select')
      and pg_catalog.has_table_privilege('service_role', projection.oid, 'select') as passed,
    coalesce(array_to_string(projection.reloptions, ', '), 'missing') as detail
  from required_views required
  left join pg_catalog.pg_namespace projection_schema
    on projection_schema.nspname = 'dconnect_public_projection'
  left join pg_catalog.pg_class projection
    on projection.relnamespace = projection_schema.oid
   and projection.relname = required.name
   and projection.relkind = 'v'
), wrapper_dependency_checks as (
  select
    'public wrapper dependency: ' || required.name as check_name,
    public_view.oid is not null
      and projection.oid is not null
      and exists (
        select 1
        from pg_catalog.pg_rewrite rewrite_rule
        join pg_catalog.pg_depend dependency
         on dependency.classid = 'pg_rewrite'::regclass
         and dependency.objid = rewrite_rule.oid
         and dependency.refclassid = 'pg_class'::regclass
         and dependency.deptype = 'n'
        where rewrite_rule.ev_class = public_view.oid
          and dependency.refobjid = projection.oid
      ) as passed,
    'public view must select its same-name private projection'::text as detail
  from required_views required
  left join pg_catalog.pg_namespace public_schema
    on public_schema.nspname = 'public'
  left join pg_catalog.pg_class public_view
    on public_view.relnamespace = public_schema.oid
   and public_view.relname = required.name
   and public_view.relkind = 'v'
  left join pg_catalog.pg_namespace projection_schema
    on projection_schema.nspname = 'dconnect_public_projection'
  left join pg_catalog.pg_class projection
    on projection.relnamespace = projection_schema.oid
   and projection.relname = required.name
   and projection.relkind = 'v'
), signature_checks as (
  select
    'view signature: ' || required.name as check_name,
    public_view.oid is not null
      and projection.oid is not null
      and (
        select coalesce(jsonb_agg(
          jsonb_build_array(attribute.attname, attribute.atttypid::text, attribute.atttypmod)
          order by attribute.attnum
        ), '[]'::jsonb)
        from pg_catalog.pg_attribute attribute
        where attribute.attrelid = public_view.oid
          and attribute.attnum > 0
          and not attribute.attisdropped
      ) = (
        select coalesce(jsonb_agg(
          jsonb_build_array(attribute.attname, attribute.atttypid::text, attribute.atttypmod)
          order by attribute.attnum
        ), '[]'::jsonb)
        from pg_catalog.pg_attribute attribute
        where attribute.attrelid = projection.oid
          and attribute.attnum > 0
          and not attribute.attisdropped
      ) as passed,
    'public and private columns must match'::text as detail
  from required_views required
  left join pg_catalog.pg_namespace public_schema
    on public_schema.nspname = 'public'
  left join pg_catalog.pg_class public_view
    on public_view.relnamespace = public_schema.oid
   and public_view.relname = required.name
   and public_view.relkind = 'v'
  left join pg_catalog.pg_namespace projection_schema
    on projection_schema.nspname = 'dconnect_public_projection'
  left join pg_catalog.pg_class projection
    on projection.relnamespace = projection_schema.oid
   and projection.relname = required.name
   and projection.relkind = 'v'
), expected_anon_rpc(signature) as (
  values
    ('can_read_media_object(text, text)'),
    ('cast_aspiration_vote(uuid, text, smallint)'),
    ('public_homepage_statistics()'),
    ('submit_agenda_checkin_request(text, text, text, text)')
), actual_anon_rpc as (
  select format('%s(%s)', function_metadata.proname, pg_catalog.oidvectortypes(function_metadata.proargtypes)) as signature
  from pg_catalog.pg_proc function_metadata
  join pg_catalog.pg_namespace namespace
    on namespace.oid = function_metadata.pronamespace
  where namespace.nspname = 'public'
    and function_metadata.prokind = 'f'
    and pg_catalog.has_function_privilege('anon', function_metadata.oid, 'execute')
), anon_rpc_check as (
  select
    'anonymous RPC allowlist'::text as check_name,
    not exists (
      select signature from expected_anon_rpc
      except
      select signature from actual_anon_rpc
    ) and not exists (
      select signature from actual_anon_rpc
      except
      select signature from expected_anon_rpc
    ) as passed,
    format(
      'actual: %s',
      coalesce((select string_agg(signature, ', ' order by signature) from actual_anon_rpc), 'none')
    ) as detail
), public_execute_check as (
  select
    'PUBLIC has no function EXECUTE'::text as check_name,
    count(*) = 0 as passed,
    format('%s function(s)', count(*)) as detail
  from pg_catalog.pg_proc function_metadata
  join pg_catalog.pg_namespace namespace
    on namespace.oid = function_metadata.pronamespace
  cross join lateral pg_catalog.aclexplode(
    coalesce(
      function_metadata.proacl,
      pg_catalog.acldefault('f', function_metadata.proowner)
    )
  ) privilege
  where namespace.nspname = 'public'
    and privilege.grantee = 0
    and privilege.privilege_type = 'EXECUTE'
), postgres_role as (
  select oid
  from pg_catalog.pg_roles
  where rolname = 'postgres'
), effective_default_function_acl as (
  select privilege.grantee, privilege.privilege_type
  from postgres_role owner_role
  cross join lateral pg_catalog.aclexplode(
    coalesce(
      (
        select defaults.defaclacl
        from pg_catalog.pg_default_acl defaults
        where defaults.defaclrole = owner_role.oid
          and defaults.defaclnamespace = 0
          and defaults.defaclobjtype = 'f'
      ),
      pg_catalog.acldefault('f', owner_role.oid)
    )
  ) privilege
  union all
  select privilege.grantee, privilege.privilege_type
  from postgres_role owner_role
  join pg_catalog.pg_namespace namespace
    on namespace.nspname = 'public'
  join pg_catalog.pg_default_acl defaults
    on defaults.defaclrole = owner_role.oid
   and defaults.defaclnamespace = namespace.oid
   and defaults.defaclobjtype = 'f'
  cross join lateral pg_catalog.aclexplode(defaults.defaclacl) privilege
), default_acl_check as (
  select
    'postgres default function ACL is private'::text as check_name,
    (select count(*) = 1 from postgres_role)
      and not exists (
      select 1
      from effective_default_function_acl privilege
      left join pg_catalog.pg_roles grantee_role
        on grantee_role.oid = privilege.grantee
      where privilege.privilege_type = 'EXECUTE'
        and (privilege.grantee = 0 or grantee_role.rolname in ('anon', 'authenticated'))
    ) as passed,
    'future functions require explicit grants'::text as detail
), schema_boundary_check as (
  select
    'private projection schema is not directly usable'::text as check_name,
    projection_schema.oid is not null
      and not pg_catalog.has_schema_privilege('anon', projection_schema.oid, 'usage')
      and not pg_catalog.has_schema_privilege('authenticated', projection_schema.oid, 'usage') as passed,
    'anon/authenticated USAGE must be false'::text as detail
  from (
    select pg_catalog.to_regnamespace('dconnect_public_projection') as oid
  ) projection_schema
), expected_projection_helpers(signature) as (
  values
    ('dconnect_public_projection.is_media_publicly_referenced(uuid)'),
    ('dconnect_public_projection.safe_public_media_id(text, uuid)'),
    ('dconnect_public_projection.safe_public_dana(jsonb)'),
    ('dconnect_public_projection.safe_public_bank(jsonb)')
), projection_helper_check as (
  select
    'private projection helpers are callable only through stored dependencies'::text as check_name,
    count(helper.oid) = 4
      and bool_and(helper.prosecdef)
      and bool_and(pg_catalog.has_function_privilege('anon', helper.oid, 'execute'))
      and bool_and(pg_catalog.has_function_privilege('authenticated', helper.oid, 'execute'))
      and bool_and(pg_catalog.has_function_privilege('service_role', helper.oid, 'execute'))
      and not exists (
        select 1
        from expected_projection_helpers expected_public_acl
        join pg_catalog.pg_proc helper_public_acl
          on helper_public_acl.oid = pg_catalog.to_regprocedure(expected_public_acl.signature)
        cross join lateral pg_catalog.aclexplode(
          coalesce(
            helper_public_acl.proacl,
            pg_catalog.acldefault('f', helper_public_acl.proowner)
          )
        ) privilege
        where privilege.grantee = 0
          and privilege.privilege_type = 'EXECUTE'
      ) as passed,
    'four SECURITY DEFINER helpers, API roles have EXECUTE, no PUBLIC EXECUTE'::text as detail
  from expected_projection_helpers expected
  left join pg_catalog.pg_proc helper
    on helper.oid = pg_catalog.to_regprocedure(expected.signature)
), projection_dependency_check as (
  select
    'private projections do not call hidden public helpers'::text as check_name,
    not exists (
      select 1
      from pg_catalog.pg_class projection
      join pg_catalog.pg_namespace projection_schema
        on projection_schema.oid = projection.relnamespace
      join pg_catalog.pg_rewrite rewrite_rule
        on rewrite_rule.ev_class = projection.oid
      join pg_catalog.pg_depend dependency
        on dependency.classid = 'pg_rewrite'::regclass
       and dependency.objid = rewrite_rule.oid
       and dependency.refclassid = 'pg_proc'::regclass
      join pg_catalog.pg_proc helper
        on helper.oid = dependency.refobjid
      join pg_catalog.pg_namespace helper_schema
        on helper_schema.oid = helper.pronamespace
      where projection_schema.nspname = 'dconnect_public_projection'
        and projection.relkind = 'v'
        and helper_schema.nspname = 'public'
        and helper.proname in (
          'is_media_publicly_referenced',
          'safe_public_media_id',
          'safe_public_dana',
          'safe_public_bank'
        )
    ) as passed,
    'view dependencies must point to dconnect_public_projection helpers'::text as detail
), projection_self_dependency_check as (
  select
    'private projections do not reference themselves'::text as check_name,
    not exists (
      select 1
      from pg_catalog.pg_class projection
      join pg_catalog.pg_namespace projection_schema
        on projection_schema.oid = projection.relnamespace
      join pg_catalog.pg_rewrite rewrite_rule
        on rewrite_rule.ev_class = projection.oid
      join pg_catalog.pg_depend dependency
        on dependency.classid = 'pg_rewrite'::regclass
       and dependency.objid = rewrite_rule.oid
       and dependency.refclassid = 'pg_class'::regclass
       and dependency.deptype = 'n'
       and dependency.refobjid = projection.oid
      where projection_schema.nspname = 'dconnect_public_projection'
        and projection.relkind = 'v'
    ) as passed,
    'projection query trees must not depend on their own relation'::text as detail
), function_body_checks as (
  select
    'dashboard permission and category fixes'::text as check_name,
    dashboard.definition like '%category.type = ''monthly_cash''%'
      and dashboard.definition like '%has_permission(''minutes.view'')%'
      and dashboard.definition like '%when ''aspiration'' then%' as passed,
    'monthly cash, minutes-only agenda, singular aspiration'::text as detail
  from (
    select pg_catalog.pg_get_functiondef(
      pg_catalog.to_regprocedure('public.dashboard_overview()')
    ) as definition
  ) dashboard
  union all
  select
    'homepage CTA rejects protocol-relative and credentialed URLs'::text,
    validator.definition like '%left(cta_link, 2) <> ''//''%'
      and validator.definition like '%strpos(substr(cta_link, 2), ''#'') = 0%'
      and validator.definition like '%^https://[^/?#]*@%'::text,
    'internal paths use one slash; HTTPS authority has no credentials'::text
  from (
    select pg_catalog.pg_get_functiondef(
      pg_catalog.to_regprocedure('public.assert_valid_homepage_payload(jsonb,text[],jsonb,text,jsonb)')
    ) as definition
  ) validator
  union all
  select
    'media aggregate registration and session cleanup guards'::text,
    registration.definition like '%p_file_size > 31457280%'
      and registration.definition like '%variant.key%'
      and cleanup.definition like '%uploaded_by is distinct from auth.uid()%'
      and cleanup.definition like '%interval ''24 hours''%'
      and cleanup.definition like '%reference_count > 0%',
    '30 MiB aggregate; uploader, age, permission, and reference guards'::text
  from (
    select pg_catalog.pg_get_functiondef(
      pg_catalog.to_regprocedure('public.register_media_asset(text,jsonb,integer,integer,bigint,bigint,text,text,text,text,boolean)')
    ) as definition
  ) registration
  cross join (
    select pg_catalog.pg_get_functiondef(
      pg_catalog.to_regprocedure('public.soft_delete_media_asset(uuid)')
    ) as definition
  ) cleanup
  union all
  select
    'trash Storage lifecycle functions'::text,
    pg_catalog.to_regprocedure('public.prepare_permanent_delete_media(uuid,text)') is not null
      and pg_catalog.to_regprocedure('public.finalize_permanent_delete_media(uuid,text,text)') is not null
      and pg_catalog.to_regprocedure('public.permanently_delete_trash_item(text,uuid,text)') is not null,
    'prepare, Storage cleanup, finalize'::text
  union all
  select
    'obsolete dashboard helper absent'::text,
    pg_catalog.to_regprocedure('public.dashboard_overview_before_platform_acceptance()') is null,
    'must not be an RPC'::text
), structural_checks as (
  select
    'aspiration submission guard preserves history'::text as check_name,
    coalesce((
      select not attribute.attnotnull and constraint_metadata.confdeltype = 'n'
      from pg_catalog.pg_attribute attribute
      join pg_catalog.pg_class relation
        on relation.oid = attribute.attrelid
      join pg_catalog.pg_namespace namespace
        on namespace.oid = relation.relnamespace
      join pg_catalog.pg_constraint constraint_metadata
        on constraint_metadata.conrelid = relation.oid
       and constraint_metadata.conname = 'aspiration_submission_guards_aspiration_id_fkey'
      where namespace.nspname = 'public'
        and relation.relname = 'aspiration_submission_guards'
        and attribute.attname = 'aspiration_id'
      limit 1
    ), false) as passed,
    'aspiration_id nullable with ON DELETE SET NULL'::text as detail
  union all
  select
    'agenda hard delete dependencies are restrictive'::text,
    count(*) = 2 and bool_and(constraint_metadata.confdeltype = 'r'),
    'recurrence and gallery album FKs use RESTRICT'::text
  from pg_catalog.pg_constraint constraint_metadata
  where constraint_metadata.conname in (
    'agendas_recurrence_parent_id_fkey',
    'gallery_albums_agenda_id_fkey'
  )
)
select
  checks.check_name,
  case when checks.passed then 'PASS' else 'FAIL' end as status,
  checks.detail
from (
  select * from media_file_size_check
  union all select * from view_checks
  union all select * from projection_checks
  union all select * from wrapper_dependency_checks
  union all select * from signature_checks
  union all select * from anon_rpc_check
  union all select * from public_execute_check
  union all select * from default_acl_check
  union all select * from schema_boundary_check
  union all select * from projection_helper_check
  union all select * from projection_dependency_check
  union all select * from projection_self_dependency_check
  union all select * from function_body_checks
  union all select * from structural_checks
) checks
order by checks.passed asc, checks.check_name;
