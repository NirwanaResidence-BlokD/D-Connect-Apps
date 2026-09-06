import { useCallback, useEffect, useState } from 'react'
import { auditTrashService } from './auditTrashService'
import type { AuditEntry, AuditTrashService } from './types'

const PAGE_SIZE = 50

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Audit Log gagal dimuat.'
}

export function useAuditLog(service: AuditTrashService = auditTrashService) {
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [module, setModule] = useState('')
  const [action, setAction] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [hasNext, setHasNext] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await service.listAudit({ module, action, search, limit: PAGE_SIZE, offset: page * PAGE_SIZE })
      setEntries(data)
      setHasNext(data.length === PAGE_SIZE)
    } catch (loadError) {
      setError(message(loadError))
    } finally {
      setLoading(false)
    }
  }, [action, module, page, search, service])

  useEffect(() => {
    let active = true
    const beginLoad = async () => {
      await Promise.resolve()
      if (active) void load()
    }
    void beginLoad()
    return () => { active = false }
  }, [load])

  return {
    entries,
    module,
    action,
    search,
    page,
    loading,
    error,
    hasNext,
    setModule: (value: string) => { setModule(value); setPage(0) },
    setAction: (value: string) => { setAction(value); setPage(0) },
    setSearch: (value: string) => { setSearch(value); setPage(0) },
    previous: () => setPage((value) => Math.max(0, value - 1)),
    next: () => setPage((value) => value + 1),
    reload: load,
  }
}
