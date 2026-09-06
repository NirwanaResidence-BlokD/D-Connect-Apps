import { describe, expect, it } from 'vitest'
import { buildCsv, filenameSlug } from './csv'

describe('CSV utilities', () => {
  it('quotes delimiters and neutralizes spreadsheet formulas', () => {
    expect(buildCsv([
      ['Nama', 'Catatan'],
      ['Azriel, Akbar', '=HYPERLINK("https://example.com")'],
    ])).toBe('\uFEFFNama,Catatan\r\n"Azriel, Akbar","\'=HYPERLINK(""https://example.com"")"\r\n')
  })

  it('creates a portable filename slug', () => {
    expect(filenameSlug('Kas Agustus 2026')).toBe('kas-agustus-2026')
  })
})
