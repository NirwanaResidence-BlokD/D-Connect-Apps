import { useCallback, useEffect, useState } from 'react'
import { attendanceService } from './agendaService'
import type { AttendanceDataService, AttendanceInput, AttendanceSnapshot } from './types'

const emptySnapshot: AttendanceSnapshot = { rows: [], requests: [] }

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Absensi gagal diproses.'
}

export function useAttendance(agendaId: string, service: AttendanceDataService = attendanceService) {
  const [snapshot, setSnapshot] = useState(emptySnapshot)
  const [loading, setLoading] = useState(Boolean(agendaId))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!agendaId) { setSnapshot(emptySnapshot); setLoading(false); return }
    setError(null)
    try { setSnapshot(await service.load(agendaId)) } catch (loadError) { setError(message(loadError)) } finally { setLoading(false) }
  }, [agendaId, service])

  useEffect(() => {
    let active = true
    if (!agendaId) return () => { active = false }
    service.load(agendaId).then((data) => { if (active) setSnapshot(data) }).catch((loadError: unknown) => { if (active) setError(message(loadError)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [agendaId, service])

  const saveBulk = useCallback(async (rows: AttendanceInput[]) => {
    setSaving(true); setError(null); setNotice(null)
    try { const count = await service.saveBulk(agendaId, rows); await load(); setNotice(`${count} status rumah berhasil disimpan.`); return true } catch (saveError) { setError(message(saveError)); return false } finally { setSaving(false) }
  }, [agendaId, load, service])

  const reviewRequest = useCallback(async (requestId: string, accept: boolean) => {
    setSaving(true); setError(null); setNotice(null)
    try { await service.reviewRequest(requestId, accept); await load(); setNotice(accept ? 'Request QR diterima sebagai hadir.' : 'Request QR ditolak.'); return true } catch (saveError) { setError(message(saveError)); return false } finally { setSaving(false) }
  }, [load, service])

  return { snapshot, loading, saving, error, notice, reload: load, clearNotice: () => setNotice(null), saveBulk, reviewRequest }
}
