import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { publicGalleryService } from './galleryService'
import type { PublicGalleryAlbum, PublicGalleryService } from './types'

export function usePublicGallery(slug?: string, service: PublicGalleryService = publicGalleryService) {
  const [albums, setAlbums] = useState<PublicGalleryAlbum[]>([])
  const [album, setAlbum] = useState<PublicGalleryAlbum | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)

  const load = useCallback(async (quiet = false) => {
    const current = ++requestId.current
    if (!quiet) setStatus('loading')
    setError(null)
    try {
      if (slug) {
        const next = await service.getBySlug(slug)
        if (current !== requestId.current) return
        setAlbum(next)
        setAlbums([])
      } else {
        const next = await service.list()
        if (current !== requestId.current) return
        setAlbums(next)
        setAlbum(null)
      }
      setStatus('ready')
    } catch (loadError) {
      if (current !== requestId.current) return
      setError(loadError instanceof Error ? loadError.message : 'Galeri publik gagal dimuat.')
      if (!quiet) setStatus('error')
    }
  }, [service, slug])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => { window.clearTimeout(timer); requestId.current += 1 }
  }, [load])

  useEffect(() => {
    if (!supabase || service !== publicGalleryService) return
    const database = supabase
    let interval: number | null = null
    const refetch = () => void load(true)
    const channel = database.channel(`public-gallery-${slug ?? 'list'}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'public_change_events', filter: 'module=eq.gallery' }, refetch)
      .subscribe((nextStatus) => {
        if (nextStatus === 'SUBSCRIBED' && interval !== null) { window.clearInterval(interval); interval = null }
        if ((nextStatus === 'CHANNEL_ERROR' || nextStatus === 'TIMED_OUT') && interval === null) interval = window.setInterval(refetch, 30_000)
      })
    window.addEventListener('online', refetch)
    window.addEventListener('focus', refetch)
    return () => {
      if (interval !== null) window.clearInterval(interval)
      window.removeEventListener('online', refetch)
      window.removeEventListener('focus', refetch)
      void database.removeChannel(channel)
    }
  }, [load, service, slug])

  return { albums, album, status, error, reload: () => void load() }
}
