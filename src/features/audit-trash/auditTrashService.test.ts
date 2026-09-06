import { describe, expect, it, vi } from 'vitest'
import { createAuditTrashService } from './auditTrashService'

describe('auditTrashService permanent media deletion', () => {
  it('removes Storage objects between prepare and finalize', async () => {
    const events: string[] = []
    const remove = vi.fn(async (paths: string[]) => {
      events.push(`remove:${paths.join(',')}`)
      return { data: [], error: null }
    })
    const rpc = vi.fn(async (name: string) => {
      events.push(`rpc:${name}`)
      if (name === 'prepare_permanent_delete_media') {
        return {
          data: {
            cleanup_token: 'cleanup-token',
            storage_bucket: 'dconnect-public',
            storage_paths: ['asset/thumbnail.webp', 'asset/large.webp'],
          },
          error: null,
        }
      }
      return { data: {}, error: null }
    })
    const service = createAuditTrashService({
      rpc,
      storage: { from: vi.fn(() => ({ remove })) },
    })

    await service.permanentlyDeleteTrash('media', 'media-1', 'HAPUS PERMANEN')

    expect(events).toEqual([
      'rpc:prepare_permanent_delete_media',
      'remove:asset/thumbnail.webp,asset/large.webp',
      'rpc:finalize_permanent_delete_media',
    ])
    expect(rpc).toHaveBeenLastCalledWith('finalize_permanent_delete_media', {
      p_entity_id: 'media-1',
      p_cleanup_token: 'cleanup-token',
      p_confirmation: 'HAPUS PERMANEN',
    })
  })

  it('never finalizes the database delete when Storage cleanup fails', async () => {
    const remove = vi.fn(async () => ({ data: null, error: { message: 'storage unavailable' } }))
    const rpc = vi.fn(async (name: string) => {
      if (name === 'prepare_permanent_delete_media') {
        return {
          data: {
            cleanup_token: 'cleanup-token',
            storage_bucket: 'dconnect-public',
            storage_paths: ['asset/large.webp'],
          },
          error: null,
        }
      }
      return { data: {}, error: null }
    })
    const service = createAuditTrashService({
      rpc,
      storage: { from: vi.fn(() => ({ remove })) },
    })

    await expect(
      service.permanentlyDeleteTrash('media', 'media-1', 'HAPUS PERMANEN'),
    ).rejects.toThrow('storage unavailable')

    expect(rpc).not.toHaveBeenCalledWith('finalize_permanent_delete_media', expect.anything())
  })

  it('retries finalize when Storage metadata is still settling', async () => {
    let finalizeAttempts = 0
    const remove = vi.fn(async () => ({ data: [], error: null }))
    const rpc = vi.fn(async (name: string) => {
      if (name === 'prepare_permanent_delete_media') {
        return {
          data: {
            cleanup_token: 'cleanup-token',
            storage_bucket: 'dconnect-public',
            storage_paths: ['asset/large.webp'],
          },
          error: null,
        }
      }
      if (name === 'finalize_permanent_delete_media' && finalizeAttempts++ === 0) {
        return { data: null, error: { message: 'Pembersihan file Storage belum selesai. Row media tidak dihapus.' } }
      }
      return { data: {}, error: null }
    })
    const service = createAuditTrashService({
      rpc,
      storage: { from: vi.fn(() => ({ remove })) },
    })

    await service.permanentlyDeleteTrash('media', 'media-1', 'HAPUS PERMANEN')

    expect(finalizeAttempts).toBe(2)
    expect(rpc).toHaveBeenCalledTimes(3)
  })

  it('keeps non-media records on the guarded single-RPC path', async () => {
    const remove = vi.fn()
    const rpc = vi.fn(async () => ({ data: {}, error: null }))
    const service = createAuditTrashService({
      rpc,
      storage: { from: vi.fn(() => ({ remove })) },
    })

    await service.permanentlyDeleteTrash('announcements', 'announcement-1', 'HAPUS PERMANEN')

    expect(rpc).toHaveBeenCalledWith('permanently_delete_trash_item', {
      p_table_name: 'announcements',
      p_entity_id: 'announcement-1',
      p_confirmation: 'HAPUS PERMANEN',
    })
    expect(remove).not.toHaveBeenCalled()
  })
})
