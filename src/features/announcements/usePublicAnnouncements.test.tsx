import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextPublicAnnouncementExpiryDelay } from './publicAnnouncementTiming'
import type { PublicAnnouncement, PublicAnnouncementService } from './types'
import { usePublicAnnouncements } from './usePublicAnnouncements'

vi.mock('../../lib/supabase', () => ({ supabase: null }))

function announcement(publishUntil: string | null): PublicAnnouncement {
  return {
    id: 'announcement-1',
    title: 'Info Warga',
    slug: 'info-warga',
    content: 'Informasi terbaru.',
    attachmentMediaId: null,
    isPinned: false,
    publishFrom: null,
    publishUntil,
    publishedAt: '2026-08-15T02:00:00.000Z',
    createdAt: '2026-08-15T02:00:00.000Z',
    updatedAt: '2026-08-15T02:00:00.000Z',
    isArchived: false,
    isActive: true,
  }
}

describe('public announcement expiry refresh', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-15T03:00:00.000Z'))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('calculates the nearest future expiry with a boundary buffer', () => {
    const now = Date.now()
    expect(nextPublicAnnouncementExpiryDelay([
      announcement('2026-08-15T03:00:10.000Z'),
      { ...announcement('2026-08-15T03:00:05.000Z'), id: 'announcement-2' },
      { ...announcement('2026-08-15T02:59:00.000Z'), id: 'announcement-3' },
    ], now)).toBe(5_100)
  })

  it('quietly reloads an active list when publish_until is reached', async () => {
    const item = announcement('2026-08-15T03:00:05.000Z')
    const service: PublicAnnouncementService = {
      list: vi.fn()
        .mockResolvedValueOnce([item])
        .mockResolvedValueOnce([]),
      getBySlug: vi.fn(async () => null),
    }
    const { result } = renderHook(() => usePublicAnnouncements({ archive: false, service }))

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
      await Promise.resolve()
    })
    expect(result.current.items).toEqual([item])
    expect(service.list).toHaveBeenCalledTimes(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_100)
      await Promise.resolve()
    })
    expect(service.list).toHaveBeenCalledTimes(2)
    expect(result.current.items).toEqual([])
    expect(result.current.loading).toBe(false)
  })
})
