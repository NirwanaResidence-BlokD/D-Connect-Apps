import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { publicHistoryService } from './historyService'
import type { PublicCommunityStory, PublicHistoryService } from './types'

export function usePublicHistory(service: PublicHistoryService = publicHistoryService) {
  const [story, setStory] = useState<PublicCommunityStory | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)
  const load = useCallback(async (quiet = false) => {
    const current = ++requestId.current
    if (!quiet) setStatus('loading')
    setError(null)
    try {
      const next = await service.load()
      if (current !== requestId.current) return
      setStory(next)
      setStatus('ready')
    } catch (loadError) {
      if (current !== requestId.current) return
      setError(loadError instanceof Error ? loadError.message : 'Sejarah Blok D gagal dimuat.')
      if (!quiet) setStatus('error')
    }
  }, [service])
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => { window.clearTimeout(timer); requestId.current += 1 }
  }, [load])
  useEffect(() => {
    if (!supabase || service !== publicHistoryService) return
    const database = supabase
    const refetch = () => void load(true)
    const channel = database.channel(`public-history-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'public_change_events', filter: 'module=eq.history' }, refetch)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'public_change_events', filter: 'module=eq.community_profile' }, refetch)
      .subscribe()
    window.addEventListener('focus', refetch)
    window.addEventListener('online', refetch)
    return () => { window.removeEventListener('focus', refetch); window.removeEventListener('online', refetch); void database.removeChannel(channel) }
  }, [load, service])
  return { story, status, error, reload: () => void load() }
}
