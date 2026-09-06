import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PublicAnnouncement } from '../announcements/types'
import { fallbackConfiguration } from './homepageLiveService'
import type { HomepageLiveService, HomepageLiveSnapshot } from './types'
import { useHomepageLive } from './useHomepageLive'

vi.mock('../../lib/supabase', () => ({ supabase: null }))

function snapshot(announcements: PublicAnnouncement[]): HomepageLiveSnapshot {
  return {
    configuration: fallbackConfiguration,
    fund: null,
    agendas: [],
    aspirations: [],
    announcements,
    gallery: null,
    story: { vision: '', missions: [], updatedAt: '2026-08-15T03:00:00.000Z', timeline: [] },
    statistics: { totalHouses: 0, occupiedHouses: 0, agendasThisYear: 0, completedActivities: 0, completedAspirations: 0 },
    warnings: [],
  }
}

const expiringAnnouncement: PublicAnnouncement = {
  id: 'announcement-1',
  title: 'Info Warga',
  slug: 'info-warga',
  content: 'Informasi terbaru.',
  attachmentMediaId: null,
  isPinned: false,
  publishFrom: null,
  publishUntil: '2026-08-15T03:00:05.000Z',
  publishedAt: '2026-08-15T02:00:00.000Z',
  createdAt: '2026-08-15T02:00:00.000Z',
  updatedAt: '2026-08-15T02:00:00.000Z',
  isArchived: false,
  isActive: true,
}

describe('homepage announcement expiry refresh', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-15T03:00:00.000Z'))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('refreshes the homepage snapshot when a visible announcement expires', async () => {
    const service: HomepageLiveService = {
      load: vi.fn()
        .mockResolvedValueOnce(snapshot([expiringAnnouncement]))
        .mockResolvedValueOnce(snapshot([])),
    }
    const { result } = renderHook(() => useHomepageLive(service))

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
      await Promise.resolve()
    })
    expect(result.current.snapshot?.announcements).toEqual([expiringAnnouncement])

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_100)
      await Promise.resolve()
    })
    expect(service.load).toHaveBeenCalledTimes(2)
    expect(result.current.snapshot?.announcements).toEqual([])
  })
})
