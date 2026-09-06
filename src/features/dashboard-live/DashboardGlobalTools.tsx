import { Bell, Clock3, LoaderCircle, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { dashboardLiveService } from './dashboardLiveService'
import { formatWibDateTime } from '../../lib/utils'
import type { DashboardLiveService, DashboardNotification, DashboardSearchResult } from './types'
import './dashboard-live.css'

const SEEN_KEY = 'dconnect:seen-notification-ids'

function moduleLabel(value: string) {
  const labels: Record<string, string> = { residents: 'Data Warga', dues: 'Iuran', funds: 'Dana Kegiatan', agenda: 'Agenda', aspirations: 'Aspirasi', announcements: 'Pengumuman' }
  return labels[value] ?? value
}

function loadSeen() {
  try { const value = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? '[]'); return Array.isArray(value) ? new Set(value.filter((item): item is string => typeof item === 'string')) : new Set<string>() } catch { return new Set<string>() }
}

export function DashboardGlobalTools({ service = dashboardLiveService }: { service?: DashboardLiveService }) {
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<DashboardSearchResult[]>([])
  const [notifications, setNotifications] = useState<DashboardNotification[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [seen, setSeen] = useState(loadSeen)

  useEffect(() => {
    let active = true
    const load = async () => {
      try { const data = await service.notifications(); if (active) setNotifications(data) } catch { if (active) setNotifications([]) }
    }
    const begin = async () => { await Promise.resolve(); if (active) void load() }
    void begin()
    const interval = window.setInterval(load, 60_000)
    return () => { active = false; window.clearInterval(interval) }
  }, [service])

  useEffect(() => {
    if (query.trim().length < 2) return
    let active = true
    const timer = window.setTimeout(async () => {
      setSearching(true); setError(null)
      try { const data = await service.search(query.trim()); if (active) setResults(data) } catch (searchError) { if (active) setError(searchError instanceof Error ? searchError.message : 'Pencarian gagal.') } finally { if (active) setSearching(false) }
    }, 250)
    return () => { active = false; window.clearTimeout(timer) }
  }, [query, service])

  useEffect(() => {
    const close = (event: MouseEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) { setSearchOpen(false); setNotificationsOpen(false) } }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setSearchOpen(false); setNotificationsOpen(false) } }
    document.addEventListener('mousedown', close); window.addEventListener('keydown', escape)
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('keydown', escape) }
  }, [])

  const unseenCount = useMemo(() => notifications.filter((item) => !seen.has(item.id)).length, [notifications, seen])
  const markVisibleSeen = () => {
    const next = new Set([...seen, ...notifications.map((item) => item.id)])
    setSeen(next); window.localStorage.setItem(SEEN_KEY, JSON.stringify([...next].slice(-100)))
  }
  const openNotification = (item: DashboardNotification) => { markVisibleSeen(); setNotificationsOpen(false); navigate(item.path) }
  const openResult = (item: DashboardSearchResult) => { setSearchOpen(false); setQuery(''); setResults([]); navigate(item.path) }

  return <div className="dashboard-global-tools" ref={rootRef}><label className="dashboard-search"><Search size={17} /><span className="sr-only">Cari data</span><input aria-label="Pencarian global dashboard" onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); setNotificationsOpen(false); if (event.target.value.trim().length < 2) setResults([]) }} onFocus={() => { setSearchOpen(true); setNotificationsOpen(false) }} placeholder="Cari D12, agenda, transaksi..." type="search" value={query} />{query ? <button aria-label="Bersihkan pencarian" onClick={() => { setQuery(''); setResults([]) }} type="button"><X size={14} /></button> : null}</label><button className="dashboard-mobile-search-trigger icon-button" onClick={() => { setSearchOpen((value) => !value); setNotificationsOpen(false) }} type="button" aria-label="Buka pencarian global"><Search size={18} /></button><button type="button" className="icon-button" aria-label="Notifikasi" onClick={() => { const next = !notificationsOpen; setNotificationsOpen(next); setSearchOpen(false); if (next) markVisibleSeen() }}><Bell size={19} />{unseenCount > 0 ? <span className="notification-dot" /> : null}</button>{searchOpen ? <section aria-label="Hasil pencarian global" className="dashboard-tool-panel dashboard-search-panel"><header><strong>Pencarian lintas modul</strong><span>Hanya data sesuai izin Anda</span></header><div className="dashboard-mobile-search-input"><Search size={16} /><input autoFocus aria-label="Pencarian global dashboard mobile" onChange={(event) => { setQuery(event.target.value); if (event.target.value.trim().length < 2) setResults([]) }} placeholder="Ketik minimal 2 karakter..." value={query} /></div>{query.trim().length < 2 ? <p className="dashboard-tool-empty">Ketik rumah, nama warga, agenda, aspirasi, atau transaksi.</p> : searching ? <p className="dashboard-tool-empty"><LoaderCircle className="is-spinning" size={18} /> Mencari...</p> : error ? <p className="dashboard-tool-error">{error}</p> : results.length === 0 ? <p className="dashboard-tool-empty">Tidak ada hasil yang sesuai akses Anda.</p> : <div className="dashboard-search-results">{results.map((item) => <button key={`${item.module}-${item.entityId}`} onClick={() => openResult(item)} type="button"><span>{moduleLabel(item.module)}</span><strong>{item.title}</strong><small>{item.subtitle}</small></button>)}</div>}</section> : null}{notificationsOpen ? <section aria-label="Pusat notifikasi" className="dashboard-tool-panel dashboard-notification-panel"><header><strong>Notifikasi</strong><span>{notifications.length} informasi operasional</span></header>{notifications.length === 0 ? <p className="dashboard-tool-empty">Belum ada notifikasi baru.</p> : <div>{notifications.map((item) => <button key={item.id} onClick={() => openNotification(item)} type="button"><span className="dashboard-notification-icon"><Bell size={15} /></span><span><strong>{item.title}</strong><small>{item.message}</small><time><Clock3 size={12} /> {formatWibDateTime(item.createdAt)}</time></span></button>)}</div>}</section> : null}</div>
}
