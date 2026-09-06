import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { createPublicAgendaService } from './publicAgendaService'

function failingClient(error: { code: string; message: string }) {
  const query = {
    select: () => query,
    order: async () => ({ data: null, error }),
  }
  return { from: () => query } as unknown as SupabaseClient
}

describe('public agenda service errors', () => {
  it('does not expose SQL relation details to public users', async () => {
    const service = createPublicAgendaService(failingClient({
      code: '42P01',
      message: 'relation "public.public_agendas" does not exist',
    }))

    await expect(service.list()).rejects.toThrow('Agenda publik gagal dimuat.')
    await expect(service.list()).rejects.not.toThrow(/relation|public_agendas|42P01/i)
  })

  it('keeps the friendly schema synchronization guidance', async () => {
    const service = createPublicAgendaService(failingClient({
      code: 'PGRST205',
      message: 'Could not find public.public_agendas in the schema cache',
    }))

    await expect(service.list()).rejects.toThrow(
      'Agenda publik gagal dimuat. Konfigurasi layanan sedang disinkronkan.',
    )
  })

  it('does not mention implementation details when the public client is unavailable', async () => {
    await expect(createPublicAgendaService(null).list()).rejects.toThrow(
      'Agenda publik belum dapat dimuat. Silakan coba kembali beberapa saat lagi.',
    )
    await expect(createPublicAgendaService(null).list()).rejects.not.toThrow(/Supabase/i)
  })
})
