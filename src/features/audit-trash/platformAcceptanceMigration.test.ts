import { describe, expect, it } from 'vitest'
import migrationSql from '../../../supabase/migrations/20260815000200_platform_acceptance_fixes.sql?raw'
import verifierSql from '../../../supabase/manual/verify_platform_acceptance.sql?raw'

describe('platform acceptance migration', () => {
  it('backfills the optimized media metric from all three Storage variants', () => {
    expect(migrationSql).toContain('cross join lateral jsonb_each_text(media.variant_paths) variant')
    expect(migrationSql).toContain('count(distinct variant.key) as resolved_variant_count')
    expect(migrationSql).toContain('count(distinct variant.value) as resolved_object_count')
    expect(migrationSql).toContain("object.metadata ->> 'size' ~ '^[0-9]{1,8}$'")
    expect(migrationSql).toContain('object_size.file_size between 1 and 10485760')
    expect(migrationSql).toContain('resolved_variant_count = 3')
    expect(migrationSql).toContain('resolved_object_count = 3')
    expect(migrationSql).toContain('file_size > 0 and file_size <= 31457280')
    expect(migrationSql).toContain('total_file_size between 1 and 31457280')
    expect(migrationSql).toContain('set file_size = measured.total_file_size')
    expect(migrationSql).toContain('media.file_size is distinct from measured.total_file_size')
    expect(verifierSql).toContain('optimized media file size matches Storage metadata')
    expect(verifierSql).toContain('from complete_media_sizes measured')
  })

  it('accepts the three-object aggregate and limits session cleanup to its uploader', () => {
    expect(migrationSql).toContain('p_file_size > 31457280')
    expect(migrationSql).toContain("'[0-9a-f-]{36}/' || variant.key || '\\.webp$'")
    expect(migrationSql).toContain("selected_media.uploaded_by is distinct from auth.uid()")
    expect(migrationSql).toContain("selected_media.uploaded_at < now() - interval '24 hours'")
    expect(migrationSql).toContain("not public.has_permission('media.manage')")
    expect(migrationSql).toContain('reference_count > 0')
  })

  it('maps the grouped access filter to every concrete access audit module', () => {
    expect(migrationSql).toContain("left(cta_link, 2) <> '//'")
    expect(migrationSql).toContain("cta_link !~ E'[\\\\\\\\[:space:][:cntrl:]]'")
    expect(migrationSql).toContain("cta_link !~ E'^https://[^/?#]*@'")
    expect(migrationSql).toContain("p_module = 'access'")
    expect(migrationSql).toContain("'users', 'roles', 'permissions'")
    expect(migrationSql).toContain("'role_permissions', 'user_roles'")
    expect(migrationSql).toContain("p_module = any(array['aspiration', 'aspirations']")
    expect(migrationSql).toContain("log.module = any(array['aspiration', 'aspirations']")
  })

  it('limits the dashboard dues summary to active monthly cash categories', () => {
    expect(migrationSql).toContain('join public.dues_categories category')
    expect(migrationSql).toContain("category.type = 'monthly_cash'")
    expect(migrationSql).toContain('category.deleted_at is null')
  })

  it('keeps the dashboard self-contained and available to minutes-only staff', () => {
    expect(migrationSql).not.toContain('dashboard_overview_before_platform_acceptance')
    expect(migrationSql).toContain("public.has_permission('minutes.view')")
    expect(migrationSql).toContain("public.has_permission('minutes.manage')")
    expect(migrationSql).toContain("when 'aspiration' then public.has_permission('aspiration.view')")
  })

  it('moves intentional definer projections behind invoker-safe public wrappers', () => {
    expect(migrationSql).toContain('create schema if not exists dconnect_public_projection')
    expect(migrationSql).toContain('revoke all on schema dconnect_public_projection from public, anon, authenticated')
    expect(migrationSql).toContain('create or replace function dconnect_public_projection.is_media_publicly_referenced')
    expect(migrationSql).toContain('create or replace function dconnect_public_projection.safe_public_media_id')
    expect(migrationSql).toContain('dconnect_public_projection.safe_public_dana(')
    expect(migrationSql).toContain('dconnect_public_projection.safe_public_bank(')
    expect(migrationSql).toContain("'\\1dconnect_public_projection.is_media_publicly_referenced('")
    expect(migrationSql).toContain('to anon, authenticated, service_role')
    expect(migrationSql).toContain('alter view dconnect_public_projection.%I reset (security_invoker)')
    expect(migrationSql).toContain('security_barrier = true, security_invoker = true')
    expect(migrationSql).toContain('public_signature is distinct from internal_signature')
    expect(migrationSql).toContain('dependency.refobjid = internal_view_oid')
    expect(migrationSql).toContain('from pg_options_to_table(view_class.reloptions)')
    expect(migrationSql).toContain('public_wraps_internal := false')
    expect(migrationSql.indexOf('if public_wraps_internal then')).toBeLessThan(
      migrationSql.indexOf('elsif public_is_invoker then'),
    )
    expect(migrationSql).toContain("dependency.deptype = 'n'")
    expect(migrationSql).toContain('Projection internal % mereferensikan dirinya sendiri.')
    expect(verifierSql).toContain('private projections do not reference themselves')
    expect(verifierSql).toContain("pg_catalog.has_table_privilege('service_role', public_view.oid, 'select')")
    expect(verifierSql).toContain("pg_catalog.has_table_privilege('service_role', projection.oid, 'select')")
    expect(verifierSql).toContain('bool_and(helper.prosecdef)')
    expect(verifierSql).toContain('pg_catalog.pg_options_to_table(projection.reloptions)')
  })

  it('reduces anonymous function access to the four public application operations', () => {
    expect(migrationSql).toContain('revoke execute on all functions in schema public from public, anon')
    expect(migrationSql).toMatch(
      /alter default privileges for role postgres\s+revoke execute on functions from public, anon, authenticated/,
    )
    expect(migrationSql).toMatch(
      /alter default privileges for role postgres in schema public\s+revoke execute on functions from public, anon, authenticated/,
    )
    expect(migrationSql).toContain('public.can_read_media_object(text, text) to anon, authenticated')
    expect(migrationSql).toContain('public.cast_aspiration_vote(uuid, text, smallint) to anon, authenticated')
    expect(migrationSql).toContain('public.public_homepage_statistics() to anon, authenticated')
    expect(migrationSql).toContain('public.submit_agenda_checkin_request(text, text, text, text) to anon, authenticated')
    expect(verifierSql).toContain('effective_default_function_acl as')
    expect(verifierSql).toContain('defaults.defaclnamespace = 0')
    expect(verifierSql).toContain("pg_catalog.acldefault('f', owner_role.oid)")
    expect(verifierSql).toContain("namespace.nspname = 'public'")
  })
})
