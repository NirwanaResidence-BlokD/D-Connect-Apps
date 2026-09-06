import { useCallback, useEffect, useState } from 'react'
import {
  homepageSettingsService,
  publicSiteService,
  systemInformationService,
  systemSettingsService,
} from './settingsService'
import type {
  HomepageEditorValue,
  HomepageSettingsDataService,
  HomepageSettingsSnapshot,
  PublicSiteDataService,
  SystemInformation,
  SystemInformationDataService,
  SystemSettingsDataService,
  SystemSettingsSnapshot,
  SystemSettingsValue,
} from './types'
import { useSharedPublicSiteConfiguration } from './publicSiteConfigurationStore'

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

export function useHomepageSettings(service: HomepageSettingsDataService = homepageSettingsService) {
  const [snapshot, setSnapshot] = useState<HomepageSettingsSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const value = await service.load()
      setSnapshot(value)
      return value
    } catch (loadError) {
      setError(errorMessage(loadError, 'Homepage Settings gagal dimuat.'))
      return null
    } finally {
      setLoading(false)
    }
  }, [service])

  useEffect(() => {
    let active = true
    service.load()
      .then((value) => { if (active) setSnapshot(value) })
      .catch((loadError: unknown) => { if (active) setError(errorMessage(loadError, 'Homepage Settings gagal dimuat.')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [service])

  const mutate = useCallback(async (operation: () => Promise<void>, success: string) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await operation()
      const value = await load()
      if (!value) return false
      setNotice(success)
      return true
    } catch (mutationError) {
      setError(errorMessage(mutationError, 'Perubahan homepage gagal diproses.'))
      return false
    } finally {
      setSaving(false)
    }
  }, [load])

  return {
    snapshot,
    loading,
    saving,
    error,
    notice,
    reload: load,
    clearNotice: () => setNotice(null),
    saveDraft: (value: HomepageEditorValue) => mutate(() => service.saveDraft(value), 'Draf beranda tersimpan. Perubahan belum tampil publik.'),
    publishDraft: () => mutate(() => service.publishDraft(), 'Homepage berhasil diterapkan ke website publik.'),
    discardDraft: () => mutate(() => service.discardDraft(), 'Draf beranda berhasil dibuang.'),
  }
}

export function useSystemSettings(service: SystemSettingsDataService = systemSettingsService) {
  const [snapshot, setSnapshot] = useState<SystemSettingsSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const value = await service.load()
      setSnapshot(value)
      return value
    } catch (loadError) {
      setError(errorMessage(loadError, 'Pengaturan sistem gagal dimuat.'))
      return null
    } finally {
      setLoading(false)
    }
  }, [service])

  useEffect(() => {
    let active = true
    service.load()
      .then((value) => { if (active) setSnapshot(value) })
      .catch((loadError: unknown) => { if (active) setError(errorMessage(loadError, 'Pengaturan sistem gagal dimuat.')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [service])

  const save = useCallback(async (value: SystemSettingsValue) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await service.save(value)
      if (!await load()) return false
      setNotice('Pengaturan sistem berhasil disimpan.')
      return true
    } catch (saveError) {
      setError(errorMessage(saveError, 'Pengaturan sistem gagal disimpan.'))
      return false
    } finally {
      setSaving(false)
    }
  }, [load, service])

  return { snapshot, loading, saving, error, notice, reload: load, save, clearNotice: () => setNotice(null) }
}

export function useSystemInformation(service: SystemInformationDataService = systemInformationService) {
  const [information, setInformation] = useState<SystemInformation | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const value = await service.load()
      setInformation(value)
      return true
    } catch (loadError) {
      setError(errorMessage(loadError, 'Informasi sistem gagal dimuat.'))
      return false
    } finally {
      setLoading(false)
    }
  }, [service])

  useEffect(() => {
    let active = true
    service.load()
      .then((value) => { if (active) setInformation(value) })
      .catch((loadError: unknown) => { if (active) setError(errorMessage(loadError, 'Informasi sistem gagal dimuat.')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [service])

  const mutate = useCallback(async (operation: () => Promise<void>, success: string) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await operation()
      if (!await load()) return false
      setNotice(success)
      return true
    } catch (mutationError) {
      setError(errorMessage(mutationError, 'Informasi sistem gagal diproses.'))
      return false
    } finally {
      setSaving(false)
    }
  }, [load])

  return {
    information,
    loading,
    saving,
    error,
    notice,
    reload: load,
    clearNotice: () => setNotice(null),
    save: (value: SystemInformation) => mutate(() => service.save(value), 'Informasi sistem berhasil disimpan.'),
    remove: () => mutate(() => service.remove(), 'Informasi sistem berhasil dihapus.'),
  }
}

export function usePublicSiteConfiguration(service: PublicSiteDataService = publicSiteService) {
  return useSharedPublicSiteConfiguration(service)
}
