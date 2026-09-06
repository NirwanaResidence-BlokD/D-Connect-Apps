import { describe, expect, it } from 'vitest'
import migrationSql from '../../../supabase/migrations/20260815000300_trash_integrity_hardening.sql?raw'
import databaseTypes from '../../lib/database.types.ts?raw'

describe('trash integrity hardening migration', () => {
  it('preserves aspiration abuse guards while keeping vote cascade semantics', () => {
    expect(migrationSql).toContain('aspiration_submission_guards_aspiration_id_fkey')
    expect(migrationSql).toContain('references public.aspirations(id) on delete set null')
    expect(migrationSql).toContain('aspiration_upload_guards_aspiration_id_fkey')
    expect(migrationSql).toContain('Votes remain true children and are intentionally cascaded')
  })

  it('prevents agenda hard deletion from silently nulling recurrence and gallery links', () => {
    expect(migrationSql).toContain('agendas_recurrence_parent_id_fkey')
    expect(migrationSql).toContain('gallery_albums_agenda_id_fkey')
    expect(migrationSql).toContain('references public.agendas(id) on delete restrict')
    expect(migrationSql).toContain('Agenda masih direferensikan agenda berulang atau album galeri')
  })

  it('canonicalizes QRIS UUIDs and counts active fund activity references', () => {
    expect(migrationSql).toContain("'{qris_media_id}'")
    expect(migrationSql).toContain('to_jsonb(qris_id::text)')
    expect(migrationSql).toContain("public.try_uuid(activity.payment_config_override ->> 'qris_media_id') = p_media_id")
    expect(migrationSql).toContain("activity.deleted_at is null")
    expect(migrationSql).toContain('Pulihkan media QRIS sebelum memulihkan dana kegiatan.')
    expect(migrationSql).toContain('for share;')
  })

  it('locks active parents while restoring dependent Trash records', () => {
    expect(migrationSql).toContain('create or replace function public.lock_active_trash_parent')
    expect(migrationSql).toContain('for share')
    expect(migrationSql).toContain('for update')
    expect(migrationSql).toContain('Pulihkan agenda seri induk sebelum memulihkan agenda ini.')
    expect(migrationSql).toContain('for share;')
    expect(migrationSql).toContain('settings.maintenance_mode')
    expect(migrationSql).toContain("pg_advisory_xact_lock(hashtextextended('trash-house:'")
    expect(migrationSql).toContain("pg_advisory_xact_lock(hashtextextended('trash-album:'")
  })

  it('serializes every relational media reference against media soft deletion', () => {
    expect(migrationSql).toContain('create or replace function public.lock_active_media_reference_before_write')
    expect(migrationSql).toContain('before insert or update of receipt_media_id, deleted_at on public.fund_transactions')
    expect(migrationSql).toContain('before insert or update of attachment_media_id, deleted_at on public.aspirations')
    expect(migrationSql).toContain('before insert or update of cover_media_id, deleted_at on public.gallery_albums')
    expect(migrationSql).toContain('before insert or update of media_id, deleted_at on public.gallery_album_items')
    expect(migrationSql).toContain('before insert or update of logo_media_id, default_qris_media_id on public.system_settings')
    expect(migrationSql).toContain('before insert or update of payment_config_override, deleted_at on public.fund_activities')
  })

  it('soft-deletes gallery albums in parent-before-child lock order', () => {
    expect(migrationSql).toContain('create or replace function public.soft_delete_gallery_album')
    expect(migrationSql).toContain('from public.gallery_albums album')
    expect(migrationSql).toContain('deleted_timestamp timestamptz := now()')
    expect(migrationSql).toContain('update public.gallery_album_items item')
  })

  it('requires Storage cleanup before a media row can be finalized', () => {
    expect(migrationSql).toContain('create or replace function public.prepare_permanent_delete_media')
    expect(migrationSql).toContain('create or replace function public.finalize_permanent_delete_media')
    expect(migrationSql).toContain('public.can_delete_media_storage_object(bucket_id, name, owner_id, created_at)')
    expect(migrationSql).toContain('from storage.objects object')
    expect(migrationSql).toContain('Pembersihan file Storage belum selesai. Row media tidak dihapus.')
    expect(migrationSql).toContain('Hapus permanen media wajib melalui prepare, pembersihan Storage, lalu finalize.')
    expect(migrationSql).toContain('Media sedang dalam proses pembersihan Storage dan belum dapat dipulihkan.')
  })

  it('preserves resident and gallery invariants during cascade restore', () => {
    expect(migrationSql).toContain('effective_active_households <> 1')
    expect(migrationSql).toContain('tepat satu household aktif saat dipulihkan')
    expect(migrationSql).toContain('effective_active_households <> 0')
    expect(migrationSql).toContain('Rumah kosong atau nonaktif tidak boleh memiliki household aktif')
    expect(migrationSql).toContain('Household aktif hanya dapat dipulihkan ke rumah dihuni atau disewakan.')
    expect(migrationSql).toContain('effective_album_items = 0')
    expect(migrationSql).toContain("effective_album_items > (target_row ->> 'max_photos')::integer")
    expect(migrationSql).toContain('order by media_reference.media_id')
    expect(migrationSql).toContain('Cover album harus menjadi bagian dari foto aktif yang dipulihkan.')
    expect(migrationSql).toContain('active_album_items + 1 > album_max_photos')
    expect(migrationSql).toContain('melebihi batas foto album')
  })

  it('does not reopen anonymous execution for internal media helpers', () => {
    expect(migrationSql).not.toContain('grant execute on function public.is_media_publicly_referenced(uuid) to anon')
    expect(migrationSql).not.toContain('grant execute on function public.try_uuid(text) to anon')
  })

  it('keeps generated client contracts aligned with the new nullable field and RPCs', () => {
    expect(databaseTypes).toContain('aspiration_id: string | null')
    expect(databaseTypes).toContain('permanent_delete_prepared_at: string | null')
    expect(databaseTypes).toContain('finalize_permanent_delete_media: {')
    expect(databaseTypes).toContain('permanently_delete_trash_item: {')
    expect(databaseTypes).toContain('prepare_permanent_delete_media: {')
  })
})
