import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { publicAnnouncementService } from './announcementService'
import { nextPublicAnnouncementExpiryDelay } from './publicAnnouncementTiming'
import type { PublicAnnouncement, PublicAnnouncementService } from './types'

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Info Warga gagal dimuat.'
}

export function usePublicAnnouncements({ archive, slug, service = publicAnnouncementService }: { archive: boolean; slug?: string; service?: PublicAnnouncementService }) {
  const [items, setItems] = useState<PublicAnnouncement[]>([])
  const [item, setItem] = useState<PublicAnnouncement | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const request = useRef(0)

  const load = useCallback(async (quiet = false) => {
    const id = ++request.current
    if (!quiet) setLoading(true)
    setError(null)
    try {
      if (slug) { const data = await service.getBySlug(slug); if (id === request.current) { setItem(data); setItems([]) } }
      else { const data = await service.list(archive); if (id === request.current) { setItems(data); setItem(null) } }
    } catch (loadError) { if (id === request.current) setError(message(loadError)) } finally { if (id === request.current && !quiet) setLoading(false) }
  }, [archive, service, slug])

  useEffect(() => {
    let active = true
    const begin = async () => { await Promise.resolve(); if (active) void load() }
    void begin()
    return () => { active = false; request.current += 1 }
  }, [load])

  useEffect(() => {
    const delay = nextPublicAnnouncementExpiryDelay(item ? [...items, item] : items)
    if (delay === null) return
    const timer = window.setTimeout(() => void load(true), delay)
    return () => window.clearTimeout(timer)
  }, [item, items, load])

  useEffect(() => {
    if (!supabase) return
    const database = supabase
    let fallback: number | null = null
    const refetch = () => void load(true)
    const channel = database.channel(`public-announcements-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'public_change_events', filter: 'module=eq.announcements' }, refetch)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && fallback !== null) { window.clearInterval(fallback); fallback = null; refetch() }
        if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && fallback === null) fallback = window.setInterval(refetch, 30_000)
      })
    window.addEventListener('online', refetch); window.addEventListener('focus', refetch)
    return () => { if (fallback !== null) window.clearInterval(fallback); window.removeEventListener('online', refetch); window.removeEventListener('focus', refetch); void database.removeChannel(channel) }
  }, [load])

  return { items, item, loading, error, reload: () => void load() }
}
