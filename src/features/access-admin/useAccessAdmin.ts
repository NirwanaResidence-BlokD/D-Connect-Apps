import { useCallback, useEffect, useState } from 'react'
import type { AccessAdminService, AccessAdminSnapshot } from './types'

const emptySnapshot: AccessAdminSnapshot = {
  profiles: [],
  roles: [],
  permissions: [],
  activeSuperadminCount: 0,
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak diketahui.'
}

export function useAccessAdmin(service: AccessAdminService) {
  const [snapshot, setSnapshot] = useState(emptySnapshot)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try { setSnapshot(await service.loadSnapshot()) }
    catch (loadError) { setError(errorText(loadError)) }
    finally { setLoading(false) }
  }, [service])

  useEffect(() => {
    let active = true
    service.loadSnapshot()
      .then((data) => { if (active) setSnapshot(data) })
      .catch((loadError: unknown) => { if (active) setError(errorText(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [service])

  const mutate = useCallback(async (operation: () => Promise<void>, success: string) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await operation()
      setSnapshot(await service.loadSnapshot())
      setNotice(success)
      return true
    } catch (mutationError) {
      setError(errorText(mutationError))
      return false
    } finally {
      setSaving(false)
    }
  }, [service])

  return {
    snapshot,
    loading,
    saving,
    error,
    notice,
    reload,
    mutate,
    clearNotice: () => setNotice(null),
  }
}
