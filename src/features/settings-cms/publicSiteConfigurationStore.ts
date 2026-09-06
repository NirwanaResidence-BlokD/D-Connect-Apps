import { useSyncExternalStore } from 'react'
import { supabase } from '../../lib/supabase'
import { publicSiteService } from './settingsService'
import type { PublicSiteConfiguration, PublicSiteDataService } from './types'

type PublicSiteConfigurationSnapshot = {
  configuration: PublicSiteConfiguration | null
  loading: boolean
  error: string | null
}

type PublicSiteConfigurationStore = {
  service: PublicSiteDataService
  snapshot: PublicSiteConfigurationSnapshot
  listeners: Set<() => void>
  inFlight: Promise<PublicSiteConfiguration> | null
  loadedAt: number
  stopRefresh: (() => void) | null
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => PublicSiteConfigurationSnapshot
}

const cacheLifetimeMs = 30_000
const stores = new WeakMap<PublicSiteDataService, PublicSiteConfigurationStore>()

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Konfigurasi publik gagal dimuat.'
}

function notify(store: PublicSiteConfigurationStore) {
  store.listeners.forEach((listener) => listener())
}

function setSnapshot(store: PublicSiteConfigurationStore, value: Partial<PublicSiteConfigurationSnapshot>) {
  store.snapshot = { ...store.snapshot, ...value }
  notify(store)
}

function isFresh(store: PublicSiteConfigurationStore) {
  return Boolean(store.snapshot.configuration) && Date.now() - store.loadedAt < cacheLifetimeMs
}

function loadStore(store: PublicSiteConfigurationStore, force = false, silent = false) {
  if (store.inFlight) return store.inFlight
  if (!force && isFresh(store)) return Promise.resolve(store.snapshot.configuration!)

  setSnapshot(store, {
    error: null,
    loading: silent ? store.snapshot.loading : true,
  })

  const request = store.service.load()
    .then((configuration) => {
      store.loadedAt = Date.now()
      setSnapshot(store, { configuration, loading: false, error: null })
      return configuration
    })
    .catch((error: unknown) => {
      setSnapshot(store, { loading: false, error: errorMessage(error) })
      throw error
    })
    .finally(() => {
      store.inFlight = null
    })

  store.inFlight = request
  return request
}

function startSharedRefresh(store: PublicSiteConfigurationStore) {
  if (!supabase || store.service !== publicSiteService || typeof window === 'undefined') return null

  const database = supabase
  const refresh = () => { void loadStore(store, true, true).catch(() => undefined) }
  const channelSuffix = globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)
  const channel = database.channel(`public-site-configuration-${channelSuffix}`)
  ;['homepage', 'community_profile', 'settings', 'system_info'].forEach((module) => {
    channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'public_change_events', filter: `module=eq.${module}` },
      refresh,
    )
  })
  channel.subscribe()

  const handleVisible = () => { if (document.visibilityState === 'visible') refresh() }
  const interval = window.setInterval(refresh, 60_000)
  window.addEventListener('focus', refresh)
  document.addEventListener('visibilitychange', handleVisible)

  return () => {
    window.clearInterval(interval)
    window.removeEventListener('focus', refresh)
    document.removeEventListener('visibilitychange', handleVisible)
    void database.removeChannel(channel)
  }
}

function getStore(service: PublicSiteDataService) {
  const existing = stores.get(service)
  if (existing) return existing

  const store: PublicSiteConfigurationStore = {
    service,
    snapshot: { configuration: null, loading: true, error: null },
    listeners: new Set(),
    inFlight: null,
    loadedAt: 0,
    stopRefresh: null,
    subscribe(listener) {
      const wasDormant = store.listeners.size === 0
      store.listeners.add(listener)
      if (wasDormant) {
        store.stopRefresh = startSharedRefresh(store)
        void loadStore(store, !isFresh(store)).catch(() => undefined)
      }
      return () => {
        store.listeners.delete(listener)
        if (store.listeners.size === 0) {
          store.stopRefresh?.()
          store.stopRefresh = null
        }
      }
    },
    getSnapshot: () => store.snapshot,
  }
  stores.set(service, store)
  return store
}

export function loadPublicSiteConfiguration(service: PublicSiteDataService = publicSiteService) {
  return loadStore(getStore(service))
}

export function useSharedPublicSiteConfiguration(service: PublicSiteDataService = publicSiteService) {
  const store = getStore(service)
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
  return {
    ...snapshot,
    reload: () => loadStore(store, true).then(() => undefined).catch(() => undefined),
  }
}
