import { useCallback, useEffect, useState } from 'react'
import { auditTrashService } from './auditTrashService'
import type { AuditTrashService, TrashItem } from './types'

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Trash gagal diproses.'
}

export function useTrash(service: AuditTrashService = auditTrashService) {
  const [items, setItems] = useState<TrashItem[]>([])
  const [module, setModule] = useState('')
  const [loading, setLoading] = useState(true)
  const [restoring, setRestoring] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await service.listTrash(module))
    } catch (loadError) {
      setError(message(loadError))
    } finally {
      setLoading(false)
    }
  }, [module, service])

  useEffect(() => {
    let active = true
    const beginLoad = async () => {
      await Promise.resolve()
      if (active) void load()
    }
    void beginLoad()
    return () => { active = false }
  }, [load])

  const restore = useCallback(async (item: TrashItem) => {
    setRestoring(true)
    setError(null)
    setNotice(null)
    try {
      await service.restoreTrash(item.tableName, item.entityId)
      await load()
      setNotice(`"${item.label}" berhasil dipulihkan.`)
      return true
    } catch (restoreError) {
      setError(message(restoreError))
      return false
    } finally {
      setRestoring(false)
    }
  }, [load, service])

  const permanentlyDelete = useCallback(async (item: TrashItem, confirmation: string) => {
    setDeleting(true)
    setError(null)
    setNotice(null)
    try {
      await service.permanentlyDeleteTrash(item.tableName, item.entityId, confirmation)
      await load()
      setNotice(`"${item.label}" telah dihapus permanen.`)
      return true
    } catch (deleteError) {
      setError(message(deleteError))
      return false
    } finally {
      setDeleting(false)
    }
  }, [load, service])

  return {
    items,
    module,
    loading,
    restoring,
    deleting,
    error,
    notice,
    setModule,
    reload: load,
    restore,
    permanentlyDelete,
    clearNotice: () => setNotice(null),
  }
}
