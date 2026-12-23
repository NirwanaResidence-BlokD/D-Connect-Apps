import { describe, expect, it } from 'vitest'
import {
  buildMigrationCatalog,
  generateCatalogAuditSql,
  loadMigrationFiles,
  splitSqlStatements,
} from './generate-supabase-catalog-audit.mjs'

describe('Supabase catalog audit generator', () => {
  it('splits top-level SQL without splitting function bodies or quoted semicolons', () => {
    const statements = splitSqlStatements(`
      -- ignored comment
      create table public.examples (id uuid, note text default ';');
      create function public.example() returns text language sql as $$
        select ';';
      $$;
    `)

    expect(statements).toHaveLength(2)
    expect(statements[1]).toContain("select ';';")
  })

  it('applies migrations in order and keeps only final-state objects', () => {
    const catalog = buildMigrationCatalog([
      {
        name: '001_base.sql',
        sql: `
          create extension if not exists pgcrypto with schema extensions;
          create table public.examples (
            id uuid primary key,
            legacy text,
            constraint examples_id_valid check (id is not null)
          );
          alter table public.examples force row level security;
          create index examples_legacy_idx on public.examples (legacy);
          create function public.lookup_example(p_id uuid) returns uuid language sql as $$ select p_id $$;
          create trigger examples_touch before update on public.examples for each row execute function public.lookup_example();
          create policy examples_old on public.examples for select using (true);
        `,
      },
      {
        name: '002_final.sql',
        sql: `
          alter table public.examples
            drop column legacy,
            add column current_name text,
            drop constraint examples_id_valid,
            add constraint examples_name_valid check (current_name <> '');
          drop policy examples_old on public.examples;
          create policy examples_read on public.examples for select using (true);
          drop function public.lookup_example(uuid);
          create view public.example_names as select current_name from public.examples;
        `,
      },
    ])

    expect([...catalog.tables.get('public.examples').columns]).toEqual(['id', 'current_name'])
    expect(catalog.constraints.has('public.examples.examples_id_valid')).toBe(false)
    expect(catalog.constraints.has('public.examples.examples_name_valid')).toBe(true)
    expect(catalog.policies.has('public.examples.examples_old')).toBe(false)
    expect(catalog.policies.has('public.examples.examples_read')).toBe(true)
    expect(catalog.functions.size).toBe(0)
    expect(catalog.views.has('public.example_names')).toBe(true)
  })

  it('discovers dynamic migration loops, storage state, and realtime publication', () => {
    const catalog = buildMigrationCatalog([{
      name: '001_dynamic.sql',
      sql: `
        do $$
        declare table_name text;
        begin
          foreach table_name in array array['first_table', 'second_table'] loop
            execute format('alter table public.%I force row level security', table_name);
            execute format(
              'create trigger %I before update on public.%I for each row execute function public.touch_row()',
              'touch_row', table_name
            );
          end loop;
        end;
        $$;
        insert into storage.buckets (id, name, public)
        values ('private-assets', 'private-assets', false);
        create policy storage_read on storage.objects for select using (true);
        do $$ begin
          alter publication supabase_realtime add table public.change_events;
        end $$;
      `,
    }])

    expect(catalog.forceRls.has('public.first_table')).toBe(true)
    expect(catalog.triggers.has('public.second_table.touch_row')).toBe(true)
    expect(catalog.buckets.get('private-assets')).toMatchObject({ isPublic: false })
    expect(catalog.policies.has('storage.objects.storage_read')).toBe(true)
    expect(catalog.publications.has('supabase_realtime:public.change_events')).toBe(true)
  })

  it('covers representative objects from the project migration set', () => {
    const catalog = buildMigrationCatalog(loadMigrationFiles())
    const sql = generateCatalogAuditSql(catalog)

    expect(catalog.migrationFiles.at(-1)).toBe('20261223000100_aspiration_public_media_check.sql')
    expect(catalog.tables.has('public.profiles')).toBe(true)
    expect(catalog.tables.get('public.system_settings').columns.has('default_qris_media_id')).toBe(true)
    expect(catalog.views.has('public.public_system_settings')).toBe(true)
    expect(catalog.views.has('public.public_dues_status')).toBe(true)
    expect(catalog.functions.has('public.save_agenda(uuid,text,text,text,text,text,text,timestamptz,timestamptz,jsonb,boolean)')).toBe(true)
    expect(catalog.functions.has('public.prepare_permanent_delete_media(uuid,text)')).toBe(true)
    expect(catalog.functions.has('public.finalize_permanent_delete_media(uuid,text,text)')).toBe(true)
    expect(catalog.triggers.has('public.profiles.00_set_updated_at')).toBe(true)
    expect(catalog.forceRls.has('public.public_change_events')).toBe(true)
    expect(catalog.buckets.size).toBe(3)
    expect(sql).toContain("when 'storage_policy' then exists")
    expect(sql).toContain("when 'publication' then exists")
  })
})
