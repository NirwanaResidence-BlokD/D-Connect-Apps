import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { getAnonymousDeviceToken, getStoredVotes, storeVote } from './aspirationUtils'
import { publicAspirationsService } from './aspirationsService'
import type {
  Aspiration,
  PublicAspirationFilter,
  PublicAspirationsService,
  PublicAspirationSort,
} from './types'

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Permintaan aspirasi gagal diproses.'
}

export function usePublicAspirations(service: PublicAspirationsService = publicAspirationsService) {
  const [items, setItems] = useState<Aspiration[]>([])
  const [sort, setSort] = useState<PublicAspirationSort>('latest')
  const [filter, setFilter] = useState<PublicAspirationFilter>('all')
  const [loading, setLoading] = useState(true)
  const [workingId, setWorkingId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [votes, setVotes] = useState<Record<string, -1 | 1>>(() => getStoredVotes())
  const mounted = useRef(true)

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true)
    setError(null)
    try {
      const data = await service.list(sort, filter)
      if (mounted.current) setItems(data)
    } catch (loadError) {
      if (mounted.current) setError(message(loadError))
    } finally {
      if (mounted.current && !quiet) setLoading(false)
    }
  }, [filter, service, sort])

  useEffect(() => {
    mounted.current = true
    let active = true
    const beginLoad = async () => {
      await Promise.resolve()
      if (active) void load()
    }
    void beginLoad()
    return () => {
      active = false
      mounted.current = false
    }
  }, [load])

  useEffect(() => {
    if (!supabase) return
    const database = supabase
    let fallback: number | null = null
    const refetch = () => void load(true)
    const channel = database
      .channel(`public-aspirations-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'public_change_events',
        filter: 'module=eq.aspirations',
      }, refetch)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && fallback !== null) {
          window.clearInterval(fallback)
          fallback = null
          refetch()
        }
        if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && fallback === null) {
          fallback = window.setInterval(refetch, 30_000)
        }
      })

    window.addEventListener('online', refetch)
    window.addEventListener('focus', refetch)
    return () => {
      if (fallback !== null) window.clearInterval(fallback)
      window.removeEventListener('online', refetch)
      window.removeEventListener('focus', refetch)
      void database.removeChannel(channel)
    }
  }, [load])

  const submit = useCallback(async (houseNumber: string, content: string, honeypot: string, attachmentFile?: File | null) => {
    setSubmitting(true)
    setError(null)
    try {
      await service.submit({ houseNumber, content, honeypot, attachmentFile, anonymousToken: getAnonymousDeviceToken() })
      if (filter === 'all' && sort === 'latest') {
        await load(true)
      } else {
        setFilter('all')
        setSort('latest')
      }
      return true
    } catch (submitError) {
      setError(message(submitError))
      return false
    } finally {
      setSubmitting(false)
    }
  }, [filter, load, service, sort])

  const vote = useCallback(async (aspirationId: string, value: -1 | 1) => {
    setWorkingId(aspirationId)
    setError(null)
    try {
      const score = await service.vote({ aspirationId, anonymousToken: getAnonymousDeviceToken(), vote: value })
      storeVote(aspirationId, value)
      setVotes((current) => ({ ...current, [aspirationId]: value }))
      setItems((current) => current.map((item) => item.id === aspirationId ? { ...item, voteScore: score } : item))
      return true
    } catch (voteError) {
      setError(message(voteError))
      return false
    } finally {
      setWorkingId(null)
    }
  }, [service])

  return {
    items,
    sort,
    filter,
    loading,
    error,
    votes,
    workingId,
    submitting,
    setSort,
    setFilter,
    submit,
    vote,
    reload: () => void load(),
  }
}
