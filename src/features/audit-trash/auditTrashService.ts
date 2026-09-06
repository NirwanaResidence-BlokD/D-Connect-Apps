import { supabase } from '../../lib/supabase'
import type { Json } from '../../lib/database.types'
import { friendlyDatabaseError } from '../../lib/utils'
import type { AuditEntry, AuditFilters, AuditTrashService, TrashItem } from './types'

type RpcResult = { data: unknown; error: { message: string } | null }
type TrashClient = {
  rpc: (name: string, args?: Record<string, unknown>) => Promise<RpcResult>
  storage: {
    from: (bucket: string) => {
      remove: (paths: string[]) => Promise<RpcResult>
    }
  }
}

const mediaFinalizeRetryDelays = [0, 150, 450]

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds))
}

function isStorageCleanupPending(error: unknown) {
  return error instanceof Error && /Pembersihan file Storage belum selesai/i.test(error.message)
}

function requireClient(client: TrashClient | null) {
  if (!client) throw new Error('Supabase belum dikonfigurasi untuk Audit Log dan Trash.')
  return client
}

function dataOrThrow(result: RpcResult, fallback: string) {
  if (result.error) throw new Error(friendlyDatabaseError(result.error.message, fallback))
  return result.data
}

function mapAudit(row: {
  id: number
  actor_user_id: string | null
  actor_display_name: string | null
  actor_email: string | null
  action: string
  module: string
  entity_id: string | null
  before_data: Json | null
  after_data: Json | null
  created_at: string
}): AuditEntry {
  return {
    id: Number(row.id),
    actorUserId: row.actor_user_id,
    actorDisplayName: row.actor_display_name,
    actorEmail: row.actor_email,
    action: row.action,
    module: row.module,
    entityId: row.entity_id,
    beforeData: row.before_data,
    afterData: row.after_data,
    createdAt: row.created_at,
  }
}

function mapTrash(row: {
  table_name: string
  module: string
  entity_id: string
  label: string
  deleted_at: string
  deleted_by: string | null
  deleted_by_name: string | null
  deleted_by_email: string | null
}): TrashItem {
  return {
    tableName: row.table_name,
    module: row.module,
    entityId: row.entity_id,
    label: row.label,
    deletedAt: row.deleted_at,
    deletedBy: row.deleted_by,
    deletedByName: row.deleted_by_name,
    deletedByEmail: row.deleted_by_email,
  }
}

function preparedMediaDeletion(value: unknown) {
  const candidate = (Array.isArray(value) ? value[0] : value) as Record<string, unknown> | null
  const bucket = candidate?.storage_bucket
  const token = candidate?.cleanup_token
  const paths = candidate?.storage_paths
  if (
    typeof bucket !== 'string'
    || !bucket
    || typeof token !== 'string'
    || !token
    || !Array.isArray(paths)
    || paths.length === 0
    || paths.some((path) => typeof path !== 'string' || !path)
  ) {
    throw new Error('Respons persiapan pembersihan media tidak valid. Row media tetap berada di Trash.')
  }
  return { bucket, token, paths: [...new Set(paths as string[])] }
}

export function createAuditTrashService(
  configuredClient: TrashClient | null = supabase as unknown as TrashClient | null,
): AuditTrashService {
  return {
    async listAudit(filters: AuditFilters) {
      const data = dataOrThrow(await requireClient(configuredClient).rpc('list_audit_logs_admin', {
        p_module: filters.module || null,
        p_action: filters.action || null,
        p_search: filters.search || null,
        p_limit: filters.limit,
        p_offset: filters.offset,
      }), 'Audit Log gagal dimuat.')
      return ((data ?? []) as Parameters<typeof mapAudit>[0][]).map(mapAudit)
    },

    async listTrash(module: string) {
      const data = dataOrThrow(await requireClient(configuredClient).rpc('list_trash_items_admin', {
        p_module: module || null,
        p_limit: 500,
        p_offset: 0,
      }), 'Trash gagal dimuat.')
      return ((data ?? []) as Parameters<typeof mapTrash>[0][]).map(mapTrash)
    },

    async restoreTrash(tableName: string, entityId: string) {
      dataOrThrow(await requireClient(configuredClient).rpc('restore_trash_item', {
        p_table_name: tableName,
        p_entity_id: entityId,
      }), 'Data gagal dipulihkan dari Trash.')
    },

    async permanentlyDeleteTrash(tableName: string, entityId: string, confirmation: string) {
      const database = requireClient(configuredClient)
      if (tableName !== 'media') {
        dataOrThrow(await database.rpc('permanently_delete_trash_item', {
          p_table_name: tableName,
          p_entity_id: entityId,
          p_confirmation: confirmation,
        }), 'Data gagal dihapus permanen dari Trash.')
        return
      }

      const prepared = preparedMediaDeletion(dataOrThrow(await database.rpc('prepare_permanent_delete_media', {
        p_entity_id: entityId,
        p_confirmation: confirmation,
      }), 'Media gagal disiapkan untuk pembersihan Storage.'))

      dataOrThrow(
        await database.storage.from(prepared.bucket).remove(prepared.paths),
        'File media gagal dibersihkan dari Storage. Row media tetap berada di Trash.',
      )

      let finalized = false
      for (const [attempt, delay] of mediaFinalizeRetryDelays.entries()) {
        if (delay > 0) await wait(delay)
        try {
          dataOrThrow(await database.rpc('finalize_permanent_delete_media', {
            p_entity_id: entityId,
            p_cleanup_token: prepared.token,
            p_confirmation: confirmation,
          }), 'Pembersihan Storage selesai, tetapi row media belum dapat dihapus. Coba ulangi hapus permanen.')
          finalized = true
          break
        } catch (error) {
          if (!isStorageCleanupPending(error) || attempt === mediaFinalizeRetryDelays.length - 1) throw error
        }
      }
      if (!finalized) throw new Error('Pembersihan Storage selesai, tetapi row media belum dapat dihapus. Coba ulangi hapus permanen.')
    },
  }
}

export const auditTrashService = createAuditTrashService()
