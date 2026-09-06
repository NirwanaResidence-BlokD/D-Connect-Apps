import { readSheet } from 'read-excel-file/browser'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  parseDelimitedText,
  parseResidentImportFile,
  parseResidentImportMatrix,
  residentImportTemplateCsv,
} from './residentImport'

vi.mock('read-excel-file/browser', () => ({ readSheet: vi.fn() }))

describe('resident import', () => {
  beforeEach(() => {
    vi.mocked(readSheet).mockReset()
  })

  it('parses the downloadable CSV template into the RPC payload shape', async () => {
    const file = new File([residentImportTemplateCsv()], 'warga.csv', { type: 'text/csv' })
    const result = await parseResidentImportFile(file)

    expect(result.errors).toEqual([])
    expect(result.validRows).toBe(2)
    expect(result.payload[0]).toEqual({
      house_number: 'D1',
      status: 'occupied',
      participates_waste_fee: true,
      head_name: 'Bapak Ahmad',
      whatsapp: '081234567890',
      emergency_contact: '081298765432',
      spouse_count: 1,
      spouse_data: [{ name: 'Ibu Sari' }],
      children_count: 2,
      family_data: { notes: 'Catatan internal opsional' },
      active_from: '2026-08-10',
    })
    expect(result.payload[1]).toMatchObject({
      house_number: 'D2',
      status: 'vacant',
      head_name: null,
    })
  })

  it('supports semicolon delimiters and quoted cells', () => {
    const rows = parseDelimitedText([
      'nomor_rumah;status;ikut_iuran_sampah;nama_kepala_keluarga;catatan_keluarga',
      'D4;Dihuni;Ya;"Bapak, Hasan";"Catatan; internal"',
    ].join('\r\n'))
    const result = parseResidentImportMatrix(rows, 'warga.csv')

    expect(result.validRows).toBe(1)
    expect(result.payload[0]).toMatchObject({
      house_number: 'D4',
      head_name: 'Bapak, Hasan',
      family_data: { notes: 'Catatan; internal' },
    })
  })

  it('blocks duplicate houses and invalid rows before calling Supabase', () => {
    const result = parseResidentImportMatrix([
      ['nomor_rumah', 'status', 'ikut_iuran_sampah', 'nama_kepala_keluarga', 'whatsapp'],
      ['D7', 'Dihuni', 'Ya', 'Bapak Satu', '081234567890'],
      ['d 7', 'Disewakan', 'Tidak', 'Bapak Dua', 'bukan-nomor'],
      ['A8', 'Tidak jelas', 'Mungkin', '', ''],
    ], 'warga.xlsx')

    expect(result.validRows).toBe(0)
    expect(result.rows[0].errors[0]).toContain('duplikat')
    expect(result.rows[1].errors).toEqual(expect.arrayContaining([
      'Nomor WhatsApp tidak valid.',
      expect.stringContaining('duplikat'),
    ]))
    expect(result.rows[2].errors).toEqual(expect.arrayContaining([
      expect.stringContaining('Nomor rumah'),
      expect.stringContaining('Status harus'),
      expect.stringContaining('Iuran sampah'),
    ]))
  })

  it('does not silently discard household fields for vacant houses', () => {
    const result = parseResidentImportMatrix([
      ['nomor_rumah', 'status', 'ikut_iuran_sampah', 'nama_kepala_keluarga'],
      ['D8', 'Kosong', 'Tidak', 'Nama yang tidak boleh diabaikan'],
    ], 'warga.csv')

    expect(result.validRows).toBe(0)
    expect(result.rows[0].errors).toContain(
      'Kosongkan data keluarga untuk rumah Kosong atau Nonaktif agar tidak terabaikan saat import.',
    )
  })

  it('reads Excel matrices through the browser-safe xlsx reader', async () => {
    vi.mocked(readSheet).mockResolvedValue([
      ['nomor_rumah', 'status', 'ikut_iuran_sampah', 'nama_kepala_keluarga', 'aktif_sejak'],
      ['D9', 'Dihuni', true, 'Ibu Ratna', new Date(2026, 7, 10)],
    ] as never)
    const file = new File(['xlsx-placeholder'], 'warga.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })

    const result = await parseResidentImportFile(file)

    expect(readSheet).toHaveBeenCalledWith(file)
    expect(result.validRows).toBe(1)
    expect(result.payload[0]).toMatchObject({
      house_number: 'D9',
      participates_waste_fee: true,
      active_from: '2026-08-10',
    })
  })
})
