import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PublicDuesStatus } from './publicDuesService'
import { usePublicDues } from './usePublicDues'

vi.mock('../../lib/supabase', () => ({ supabase: null }))

const rows: PublicDuesStatus[] = [{
  houseNumber: 'D1',
  period: '2026-09-01',
  wasteEligible: true,
  cashPaid: true,
  wastePaid: false,
  cashTotal: 30000,
  wasteTotal: 25000,
}]

describe('usePublicDues', () => {
  beforeEach(() => vi.useFakeTimers())

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('fetches once when opened and does not poll or refetch on focus', async () => {
    const service = { list: vi.fn().mockResolvedValue(rows) }
    const { result } = renderHook(() => usePublicDues(service))

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
      await Promise.resolve()
    })

    expect(service.list).toHaveBeenCalledTimes(1)
    expect(result.current).toMatchObject({ rows, status: 'ready', error: null })

    act(() => window.dispatchEvent(new Event('focus')))
    await act(async () => vi.advanceTimersByTimeAsync(120_000))
    expect(service.list).toHaveBeenCalledTimes(1)
  })

  it('reloads only after the visitor explicitly requests it', async () => {
    const service = { list: vi.fn().mockResolvedValue(rows) }
    const { result } = renderHook(() => usePublicDues(service))

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
      await Promise.resolve()
    })
    act(() => result.current.reload())
    await act(async () => Promise.resolve())

    expect(service.list).toHaveBeenCalledTimes(2)
    expect(result.current.status).toBe('ready')
  })
})
