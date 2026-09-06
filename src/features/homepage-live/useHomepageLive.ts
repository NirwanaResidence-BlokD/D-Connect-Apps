import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { nextPublicAnnouncementExpiryDelay } from '../announcements/publicAnnouncementTiming'
import { homepageLiveService } from './homepageLiveService'
import type { HomepageLiveService, HomepageLiveSnapshot } from './types'

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Homepage belum dapat dimuat.'
}

export function useHomepageLive(service: HomepageLiveService = homepageLiveService) {
  const [snapshot, setSnapshot] = useState<HomepageLiveSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)

  const load = useCallback(async (quiet = false) => {
    const currentRequest = ++requestId.current
    if (!quiet) setLoading(true)
    setError(null)
    try {
      const next = await service.load()
      if (currentRequest === requestId.current) setSnapshot(next)
    } catch (loadError) {
      if (currentRequest === requestId.current) setError(errorMessage(loadError))
    } finally {
      if (!quiet && currentRequest === requestId.current) setLoading(false)
    }
  }, [service])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active) return load()
    })
    return () => {
      active = false
      requestId.current += 1
    }
  }, [load])

  useEffect(() => {
    const delay = nextPublicAnnouncementExpiryDelay(snapshot?.announcements ?? [])
    if (delay === null) return
    const timer = window.setTimeout(() => void load(true), delay)
    return () => window.clearTimeout(timer)
  }, [load, snapshot])

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let fallbackTimer: number | null = null
    let debounceTimer: number | null = null
    const refresh = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer)
      debounceTimer = window.setTimeout(() => void load(true), 250)
    }
    const channel = client
      .channel(`homepage-live-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'public_change_events' }, refresh)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && fallbackTimer !== null) {
          window.clearInterval(fallbackTimer)
          fallbackTimer = null
          refresh()
        }
        if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && fallbackTimer === null) {
          fallbackTimer = window.setInterval(refresh, 30_000)
        }
      })
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => {
      if (fallbackTimer !== null) window.clearInterval(fallbackTimer)
      if (debounceTimer !== null) window.clearTimeout(debounceTimer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      void client.removeChannel(channel)
    }
  }, [load])

  return { snapshot, loading, error, reload: () => void load() }
}
