import { buildCsv, downloadTextFile } from '../../lib/csv'
import { HOUSE_STATUS_LABELS, type ResidentRecord } from './types'

export function buildResidentsCsv(records: ResidentRecord[]) {
  return buildCsv([
    ['Nomor Rumah', 'Status Rumah', 'Kepala Keluarga', 'WhatsApp', 'Kontak Darurat', 'Pasangan', 'Anak', 'Total Keluarga', 'Iuran Sampah', 'Aktif Sejak', 'Terakhir Diperbarui'],
    ...records.map((record) => {
      const household = record.household
      return [
        record.houseNumber,
        HOUSE_STATUS_LABELS[record.status],
        household?.headName,
        household?.whatsapp,
        household?.emergencyContact,
        household?.spouseCount ?? 0,
        household?.childrenCount ?? 0,
        household ? 1 + household.spouseCount + household.childrenCount : 0,
        record.participatesWasteFee ? 'Ya' : 'Tidak',
        household?.activeFrom,
        record.updatedAt,
      ]
    }),
  ])
}

export function exportResidentsCsv(records: ResidentRecord[]) {
  downloadTextFile(
    buildResidentsCsv(records),
    'text/csv;charset=utf-8',
    `data-warga-terpilih-${new Date().toISOString().slice(0, 10)}.csv`,
  )
}
