import { describe, expect, it } from 'vitest'
import { cn, formatRupiah, formatWibDateTime, formatWibInputDateTime, friendlyDatabaseError, parseWibInputDateTime } from './utils'

describe('utility helpers', () => {
  it('formats Indonesian rupiah without decimal digits', () => {
    expect(formatRupiah(30_000)).toContain('30.000')
    expect(formatRupiah(30_000)).toContain('Rp')
  })

  it('formats timestamps in Jakarta time with an explicit WIB label', () => {
    expect(formatWibDateTime('2026-08-10T03:42:00Z')).toContain('10 Agu 2026')
    expect(formatWibDateTime('2026-08-10T03:42:00Z')).toContain('WIB (GMT+7)')
  })

  it('round-trips dashboard date-time inputs as Asia/Jakarta', () => {
    expect(formatWibInputDateTime('2026-09-05T05:30:00.000Z')).toBe('2026-09-05T12:30')
    expect(parseWibInputDateTime('2026-09-05T12:30')).toBe('2026-09-05T05:30:00.000Z')
  })

  it('merges Tailwind classes predictably', () => {
    expect(cn('px-2', 'px-4', undefined)).toBe('px-4')
  })

  it('hides schema-cache details behind a friendly service message', () => {
    expect(friendlyDatabaseError(
      'Could not find the function public.dashboard_overview in the schema cache',
      'Ringkasan dashboard gagal dimuat.',
    )).toBe('Ringkasan dashboard gagal dimuat. Konfigurasi layanan sedang disinkronkan.')
  })

  it('adds punctuation to schema-cache fallbacks', () => {
    expect(friendlyDatabaseError(
      'PGRST202: function is missing from the schema cache',
      'Data akun gagal dimuat',
    )).toBe('Data akun gagal dimuat. Konfigurasi layanan sedang disinkronkan.')
  })

  it.each([
    'duplicate key value violates unique constraint "residents_house_number_key"',
    'column public.residents.private_note does not exist',
    'PGRST116: JSON object requested, multiple (or no) rows returned',
    'Supabase belum dikonfigurasi untuk layanan publik.',
    'TypeError: Cannot read properties of undefined (reading house_id)',
  ])('hides technical errors from public pages: %s', (message) => {
    expect(friendlyDatabaseError(message, 'Data warga belum dapat dimuat.', { audience: 'public' }))
      .toBe('Data warga belum dapat dimuat.')
  })

  it('keeps a known friendly message for public users', () => {
    expect(friendlyDatabaseError(
      'Nomor rumah tidak ditemukan. Silakan periksa kembali.',
      'Permintaan gagal diproses.',
      { audience: 'public' },
    )).toBe('Nomor rumah tidak ditemukan. Silakan periksa kembali.')
  })

  it('keeps actionable database details available to internal dashboard callers', () => {
    expect(friendlyDatabaseError(
      'permission denied for table residents',
      'Data warga gagal dimuat.',
    )).toBe('permission denied for table residents')
  })
})
