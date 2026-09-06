import { useCallback, useEffect, useState } from 'react'
import { dashboardLiveService } from './dashboardLiveService'
import type { DashboardLiveService, DashboardOverview } from './types'

export function useDashboardOverview(service: DashboardLiveService = dashboardLiveService) {
  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setError(null)
    try { setOverview(await service.overview()) } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Ringkasan dashboard gagal dimuat.') } finally { setLoading(false) }
  }, [service])
  useEffect(() => { let active = true; const begin = async () => { await Promise.resolve(); if (active) void load() }; void begin(); return () => { active = false } }, [load])
  return { overview, loading, error, reload: load }
}
