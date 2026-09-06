import { useCallback, useEffect, useState } from 'react'
import { announcementAdminService } from './announcementService'
import type { Announcement, AnnouncementAdminService, AnnouncementInput } from './types'

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Pengumuman gagal diproses.'
}

export function useAnnouncements(service: AnnouncementAdminService = announcementAdminService) {
  const [items, setItems] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try { setItems(await service.list()) } catch (loadError) { setError(message(loadError)) } finally { setLoading(false) }
  }, [service])

  useEffect(() => {
    let active = true
    const begin = async () => { await Promise.resolve(); if (active) void load() }
    void begin()
    return () => { active = false }
  }, [load])

  const mutate = useCallback(async (operation: () => Promise<void>, success: string) => {
    setSaving(true); setError(null); setNotice(null)
    try { await operation(); await load(); setNotice(success); return true } catch (mutationError) { setError(message(mutationError)); return false } finally { setSaving(false) }
  }, [load])

  return {
    items, loading, saving, error, notice, reload: load, clearNotice: () => setNotice(null),
    save: (id: string | null, input: AnnouncementInput) => mutate(() => service.save(id, input), id ? 'Pengumuman berhasil diperbarui.' : 'Pengumuman berhasil dibuat.'),
    softDelete: (id: string) => mutate(() => service.softDelete(id), 'Pengumuman dipindahkan ke Trash.'),
    archiveBulk: (ids: string[]) => mutate(() => service.archiveBulk(ids), `${ids.length} pengumuman berhasil diarsipkan.`),
  }
}
