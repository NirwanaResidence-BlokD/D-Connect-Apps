import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import {
  publicAgendaService,
  type PublicAgenda,
  type PublicAgendaMinutes,
  type PublicAttendanceSummary,
  type RelatedPublicGallery,
} from './publicAgendaService'

export type PublicAgendaLoadStatus = 'loading' | 'ready' | 'error'
export type PublicCheckinStatus = 'idle' | 'submitting' | 'success' | 'error'

export function usePublicAgenda(slug?: string) {
  const [agendas, setAgendas] = useState<PublicAgenda[]>([])
  const [agenda, setAgenda] = useState<PublicAgenda | null>(null)
  const [minutes, setMinutes] = useState<PublicAgendaMinutes | null>(null)
  const [attendance, setAttendance] = useState<PublicAttendanceSummary | null>(null)
  const [gallery, setGallery] = useState<RelatedPublicGallery | null>(null)
  const [status, setStatus] = useState<PublicAgendaLoadStatus>('loading')
  const [error, setError] = useState<string | null>(null)
  const [loadedQuery, setLoadedQuery] = useState('')
  const [checkinFeedback, setCheckinFeedback] = useState<{
    queryKey: string
    status: PublicCheckinStatus
    message: string | null
  }>({ queryKey: '', status: 'idle', message: null })
  const requestId = useRef(0)
  const hasLoaded = useRef(false)
  const queryKey = slug ? `detail:${slug}` : 'list'

  const load = useCallback(async (quiet = false) => {
    const currentRequest = ++requestId.current
    if (!quiet || !hasLoaded.current) setStatus('loading')
    setError(null)

    try {
      if (slug) {
        const detail = await publicAgendaService.getBySlug(slug)
        if (currentRequest !== requestId.current) return
        setAgenda(detail?.agenda ?? null)
        setMinutes(detail?.minutes ?? null)
        setAttendance(detail?.attendance ?? null)
        setGallery(detail?.gallery ?? null)
        setAgendas([])
      } else {
        const nextAgendas = await publicAgendaService.list()
        if (currentRequest !== requestId.current) return
        setAgendas(nextAgendas)
        setAgenda(null)
        setMinutes(null)
        setAttendance(null)
        setGallery(null)
      }
      hasLoaded.current = true
      setLoadedQuery(queryKey)
      setStatus('ready')
    } catch (loadError) {
      if (currentRequest !== requestId.current) return
      setError(loadError instanceof Error ? loadError.message : 'Agenda publik gagal dimuat.')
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

    let channel = database
      .channel(`public-agenda-${slug ?? 'list'}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'public_change_events', filter: 'module=eq.agenda' },
        refetch,
      )

    if (slug) {
      channel = channel
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'public_change_events', filter: 'module=eq.attendance' },
          refetch,
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'public_change_events', filter: 'module=eq.gallery' },
          refetch,
        )
    }

    const subscribedChannel = channel.subscribe((realtimeStatus) => {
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
      void database.removeChannel(subscribedChannel)
    }
  }, [load, slug])

  const reload = useCallback(() => {
    void load()
  }, [load])

  const submitCheckin = useCallback(async ({
    qrToken,
    houseNumber,
    honeypot,
  }: {
    qrToken: string
    houseNumber: string
    honeypot: string
  }) => {
    if (!slug) return false
    setCheckinFeedback({ queryKey, status: 'submitting', message: null })
    try {
      await publicAgendaService.submitCheckinRequest({ slug, qrToken, houseNumber, honeypot })
      setCheckinFeedback({
        queryKey,
        status: 'success',
        message: 'Permintaan check-in berhasil dikirim dan menunggu verifikasi pengurus.',
      })
      return true
    } catch {
      setCheckinFeedback({
        queryKey,
        status: 'error',
        message: 'Permintaan check-in tidak dapat diproses. Periksa kembali tautan dan nomor rumah.',
      })
      return false
    }
  }, [queryKey, slug])

  const isCurrentQuery = loadedQuery === queryKey
  const currentCheckin = checkinFeedback.queryKey === queryKey
    ? checkinFeedback
    : { status: 'idle' as const, message: null }
  return {
    agendas: isCurrentQuery ? agendas : [],
    agenda: isCurrentQuery ? agenda : null,
    minutes: isCurrentQuery ? minutes : null,
    attendance: isCurrentQuery ? attendance : null,
    gallery: isCurrentQuery ? gallery : null,
    status: isCurrentQuery ? status : 'loading',
    error: isCurrentQuery ? error : null,
    reload,
    checkinStatus: currentCheckin.status,
    checkinMessage: currentCheckin.message,
    submitCheckin,
  }
}
