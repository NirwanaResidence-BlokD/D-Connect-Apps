import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import {
  publicFundsService,
  type PublicFundActivity,
  type PublicFundTransaction,
} from './publicFundsService'

export type PublicFundsStatus = 'loading' | 'ready' | 'error'

export function usePublicFunds(slug?: string) {
  const [funds, setFunds] = useState<PublicFundActivity[]>([])
  const [fund, setFund] = useState<PublicFundActivity | null>(null)
  const [transactions, setTransactions] = useState<PublicFundTransaction[]>([])
  const [status, setStatus] = useState<PublicFundsStatus>('loading')
  const [error, setError] = useState<string | null>(null)
  const [loadedQuery, setLoadedQuery] = useState('')
  const requestId = useRef(0)
  const hasLoaded = useRef(false)
  const queryKey = slug ? `detail:${slug}` : 'list'

  const load = useCallback(async (quiet = false) => {
    const currentRequest = ++requestId.current
    if (!quiet || !hasLoaded.current) setStatus('loading')
    setError(null)

    try {
      if (slug) {
        const detail = await publicFundsService.getBySlug(slug)
        if (currentRequest !== requestId.current) return
        setFund(detail?.activity ?? null)
        setTransactions(detail?.transactions ?? [])
        setFunds([])
      } else {
        const activities = await publicFundsService.list()
        if (currentRequest !== requestId.current) return
        setFunds(activities)
        setFund(null)
        setTransactions([])
      }
      hasLoaded.current = true
      setLoadedQuery(queryKey)
      setStatus('ready')
    } catch (loadError) {
      if (currentRequest !== requestId.current) return
      setError(loadError instanceof Error ? loadError.message : 'Dana kegiatan gagal dimuat.')
      if (!quiet || !hasLoaded.current) {
        setLoadedQuery(queryKey)
        setStatus('error')
      }
    }
  }, [queryKey, slug])

  useEffect(() => {
    let active = true
    hasLoaded.current = false
    const beginLoad = async () => {
      await Promise.resolve()
      if (active) void load()
    }
    void beginLoad()

    return () => {
      active = false
      requestId.current += 1
    }
  }, [load])

  useEffect(() => {
    if (!supabase) return

    let disposed = false
    let hadConnectionIssue = false
    let reconnectTimer: number | null = null
    let fallbackInterval: number | null = null
    const database = supabase
    const refetch = () => {
      if (!disposed) void load(true)
    }
    const stopFallback = () => {
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer)
      if (fallbackInterval !== null) window.clearInterval(fallbackInterval)
      reconnectTimer = null
      fallbackInterval = null
    }
    const startFallback = () => {
      if (fallbackInterval === null) fallbackInterval = window.setInterval(refetch, 30_000)
      if (reconnectTimer === null) {
        reconnectTimer = window.setTimeout(() => {
          reconnectTimer = null
          if (disposed) return
          database.realtime.connect()
          refetch()
        }, 3_000)
      }
    }

    const channelName = `public-funds-${slug ?? 'list'}-${Math.random().toString(36).slice(2)}`
    const channel = database
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'public_change_events',
          filter: 'module=eq.funds',
        },
        refetch,
      )
      .subscribe((realtimeStatus) => {
        if (disposed) return
        if (realtimeStatus === 'SUBSCRIBED') {
          stopFallback()
          if (hadConnectionIssue) refetch()
          hadConnectionIssue = false
          return
        }
        if (
          realtimeStatus === 'CHANNEL_ERROR'
          || realtimeStatus === 'TIMED_OUT'
          || realtimeStatus === 'CLOSED'
        ) {
          hadConnectionIssue = true
          startFallback()
        }
      })

    const handleOnline = () => {
      database.realtime.connect()
      refetch()
    }
    const handleVisible = () => {
      if (document.visibilityState === 'visible') refetch()
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('focus', refetch)
    document.addEventListener('visibilitychange', handleVisible)

    return () => {
      disposed = true
      stopFallback()
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('focus', refetch)
      document.removeEventListener('visibilitychange', handleVisible)
      void database.removeChannel(channel)
    }
  }, [load, slug])

  const reload = useCallback(() => {
    void load()
  }, [load])

  const isCurrentQuery = loadedQuery === queryKey
  return {
    funds: isCurrentQuery ? funds : [],
    fund: isCurrentQuery ? fund : null,
    transactions: isCurrentQuery ? transactions : [],
    status: isCurrentQuery ? status : 'loading',
    error: isCurrentQuery ? error : null,
    reload,
  }
}
