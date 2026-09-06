import { useCallback, useEffect, useRef, useState } from 'react'
import { publicDuesService, type PublicDuesStatus } from './publicDuesService'

export type PublicDuesStatusState = 'loading' | 'ready' | 'error'

export function usePublicDues(service = publicDuesService) {
  const [rows, setRows] = useState<PublicDuesStatus[]>([])
  const [status, setStatus] = useState<PublicDuesStatusState>('loading')
  const [error, setError] = useState<string | null>(null)
  const [loadedAt, setLoadedAt] = useState<string | null>(null)
  const requestId = useRef(0)

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current
    setStatus('loading')
    setError(null)
    try {
      const nextRows = await service.list()
      if (currentRequest !== requestId.current) return
      setRows(nextRows)
      setLoadedAt(new Date().toISOString())
      setStatus('ready')
    } catch (loadError) {
      if (currentRequest !== requestId.current) return
      setError(loadError instanceof Error ? loadError.message : 'Data pembayaran warga gagal dimuat.')
      setStatus('error')
    }
  }, [service])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)

    return () => {
      window.clearTimeout(timer)
      requestId.current += 1
    }
  }, [load])

  return { rows, status, error, loadedAt, reload: () => void load() }
}
