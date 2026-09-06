import { useCallback, useEffect, useState } from 'react'
import { aspirationsAdminService } from './aspirationsService'
import type { Aspiration, AspirationModerationInput, AspirationsAdminService } from './types'

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Perubahan aspirasi gagal diproses.'
}

export function useAspirationsAdmin(service: AspirationsAdminService = aspirationsAdminService) {
  const [items, setItems] = useState<Aspiration[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setItems(await service.list())
    } catch (loadError) {
      setError(message(loadError))
    } finally {
      setLoading(false)
    }
  }, [service])

  useEffect(() => {
    let active = true
    const beginLoad = async () => {
      await Promise.resolve()
      if (active) void load()
    }
    void beginLoad()
    return () => {
      active = false
    }
  }, [load])

  const mutate = useCallback(async (operation: () => Promise<void>, success: string) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await operation()
      await load()
      setNotice(success)
      return true
    } catch (mutationError) {
      setError(message(mutationError))
      return false
    } finally {
      setSaving(false)
    }
  }, [load])

  return {
    items,
    loading,
    saving,
    error,
    notice,
    reload: load,
    clearNotice: () => setNotice(null),
    moderate: (id: string, input: AspirationModerationInput) => mutate(
      () => service.moderate(id, input),
      'Aspirasi berhasil diperbarui dan halaman publik akan ikut diperbarui.',
    ),
    softDelete: (id: string) => mutate(
      () => service.softDelete(id),
      'Aspirasi dipindahkan ke Trash.',
    ),
  }
}
