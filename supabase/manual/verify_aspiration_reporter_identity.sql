-- Read-only check for the aspiration reporter identity migration.
select check_name, status, detail
from (
  values
    (
      'aspirations reporter columns',
      case when (
        select count(*)
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'aspirations'
          and column_name in ('reporter_house_id', 'reporter_house_number', 'reporter_name')
      ) = 3 then 'PASS' else 'FAIL' end,
      'reporter_house_id, reporter_house_number, reporter_name'
    ),
    (
      'new finalizer exists',
      case when to_regprocedure('public.finalize_aspiration_upload_with_reporter(uuid,text,text,text,uuid,text)') is not null then 'PASS' else 'FAIL' end,
      'finalize_aspiration_upload_with_reporter'
    ),
    (
      'public view exposes house number only',
      case when (
        select exists (
          select 1 from information_schema.columns
          where table_schema = 'public'
            and table_name = 'public_aspirations'
            and column_name = 'reporter_house_number'
        )
        and not exists (
          select 1 from information_schema.columns
          where table_schema = 'public'
            and table_name = 'public_aspirations'
            and column_name = 'reporter_name'
        )
      ) then 'PASS' else 'FAIL' end,
      'reporter_name tidak boleh ada di view publik'
    ),
    (
      'admin RPC exposes reporter identity',
      case when pg_get_function_result(to_regprocedure('public.list_aspirations_admin()')) like '%reporter_house_number%' then 'PASS' else 'FAIL' end,
      'list_aspirations_admin()'
    )
) as checks(check_name, status, detail)
order by status desc, check_name;
