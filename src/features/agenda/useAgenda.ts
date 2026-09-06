import { useCallback, useEffect, useState } from 'react'
import { agendaService } from './agendaService'
import type { AgendaDataService, AgendaInput, AgendaSnapshot } from './types'

const emptySnapshot: AgendaSnapshot = { agendas: [], minutes: [] }

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Agenda gagal diproses.'
}

export function useAgenda(service: AgendaDataService = agendaService) {
  const [snapshot, setSnapshot] = useState(emptySnapshot)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setSnapshot(await service.loadSnapshot())
    } catch (loadError) {
      setError(message(loadError))
    } finally {
      setLoading(false)
    }
  }, [service])

  useEffect(() => {
    let active = true
    service.loadSnapshot().then((data) => { if (active) setSnapshot(data) }).catch((loadError: unknown) => { if (active) setError(message(loadError)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [service])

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
    snapshot,
    loading,
    saving,
    error,
    notice,
    reload: load,
    clearNotice: () => setNotice(null),
    saveAgenda: (agendaId: string | null, input: AgendaInput) => mutate(() => service.saveAgenda(agendaId, input), agendaId ? 'Agenda berhasil diperbarui.' : 'Agenda berhasil dibuat.'),
    deleteAgenda: (agendaId: string) => mutate(() => service.softDeleteAgenda(agendaId), 'Agenda dipindahkan ke Trash.'),
  }
}
