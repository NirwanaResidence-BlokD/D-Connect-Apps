-- Read-only migration markers for manual Supabase SQL Editor deployments.
select *
from (
  values
    ('008', 'media_gallery_history', to_regprocedure('public.is_media_publicly_referenced(uuid)') is not null),
    ('009', 'audit_trash', to_regprocedure('public.list_audit_logs_admin(text,text,text,integer,integer)') is not null),
    ('010', 'settings_cms', to_regprocedure('public.list_settings_media_choices()') is not null),
    ('011', 'dashboard_live', to_regprocedure('public.dashboard_overview()') is not null),
    ('012', 'homepage_live', to_regprocedure('public.public_homepage_statistics()') is not null),
    ('013', 'anonymous_media_hardening', to_regclass('public.aspiration_upload_guards') is not null),
    ('014', 'prd_access_statistics_consistency', to_regprocedure('public.enforce_superadmin_only_role_permission()') is not null),
    ('015', 'public_general_fund', exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'fund_activities'
        and column_name = 'fund_kind'
    )),
    ('016', 'prd_bulk_actions',
      to_regprocedure('public.record_dues_payments_bulk(uuid[],uuid,date,timestamptz,text,text)') is not null
      and to_regprocedure('public.archive_announcements_bulk(uuid[])') is not null
      and to_regprocedure('public.set_gallery_albums_visibility_bulk(uuid[],text)') is not null
    ),
    ('017', 'system_settings_asset_boundary', to_regprocedure('public.assert_system_settings_media_asset(uuid,text)') is not null),
    ('018', 'module_media_trigger_table_guard',
      to_regprocedure('public.validate_module_media_reference()') is not null
      and pg_get_functiondef('public.validate_module_media_reference()'::regprocedure)
        like '%if tg_table_name = ''fund_transactions'' then%'
      and pg_get_functiondef('public.validate_module_media_reference()'::regprocedure)
        like '%elsif tg_table_name = ''announcements'' then%'
    )
) as migration_check(version, feature, applied)
order by version;
