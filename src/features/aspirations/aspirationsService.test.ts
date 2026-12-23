import { expect, it, vi } from 'vitest'
import { publicAspirationsService } from './aspirationsService'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { functions: { invoke } } }))

it('reports the daily limit instead of treating an earlier submission as a new one', async () => {
  invoke.mockResolvedValueOnce({
    data: null,
    error: { context: Response.json({ code: 'DAILY_LIMIT' }, { status: 409 }) },
  })
  await expect(publicAspirationsService.submit({
    content: 'Usulan warga hari ini',
    houseNumber: 'D26',
    honeypot: '',
    anonymousToken: 'test-device-only',
  })).rejects.toThrow('Aspirasi baru belum terkirim')
})
