import type { Row as SpreadsheetRow } from 'read-excel-file/browser'
import type { HouseStatus } from './types'

const MAX_IMPORT_ROWS = 1_000
const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024

type ImportColumn =
  | 'houseNumber'
  | 'status'
  | 'participatesWasteFee'
  | 'headName'
  | 'whatsapp'
  | 'emergencyContact'
  | 'spouseCount'
  | 'spouseName'
  | 'childrenCount'
  | 'familyNotes'
  | 'activeFrom'

export type ResidentImportPayloadRow = {
  house_number: string
  status: HouseStatus
  participates_waste_fee: boolean
  head_name: string | null
  whatsapp: string | null
  emergency_contact: string | null
  spouse_count: number
  spouse_data: Array<{ name: string }>
  children_count: number
  family_data: { notes?: string }
  active_from: string
}

export type ResidentImportPreviewRow = {
  rowNumber: number
  houseNumber: string
  status: HouseStatus | null
  statusLabel: string
  headName: string
  participatesWasteFee: boolean | null
  errors: string[]
  payload: ResidentImportPayloadRow | null
}

export type ResidentImportResult = {
  fileName: string
  totalRows: number
  validRows: number
  rows: ResidentImportPreviewRow[]
  payload: ResidentImportPayloadRow[]
  errors: string[]
}

const columns: Array<{ key: ImportColumn; label: string; aliases: string[] }> = [
  { key: 'houseNumber', label: 'nomor_rumah', aliases: ['nomor rumah', 'house number', 'house_number'] },
  { key: 'status', label: 'status', aliases: ['status rumah', 'house status', 'house_status'] },
  {
    key: 'participatesWasteFee',
    label: 'ikut_iuran_sampah',
    aliases: ['ikut iuran sampah', 'iuran sampah', 'participates waste fee', 'participates_waste_fee'],
  },
  {
    key: 'headName',
    label: 'nama_kepala_keluarga',
    aliases: ['nama kepala keluarga', 'kepala keluarga', 'head name', 'head_name'],
  },
  { key: 'whatsapp', label: 'whatsapp', aliases: ['wa', 'nomor whatsapp', 'nomor wa'] },
  {
    key: 'emergencyContact',
    label: 'kontak_darurat',
    aliases: ['kontak darurat', 'nomor darurat', 'emergency contact', 'emergency_contact'],
  },
  {
    key: 'spouseCount',
    label: 'jumlah_pasangan',
    aliases: ['jumlah pasangan', 'spouse count', 'spouse_count'],
  },
  { key: 'spouseName', label: 'nama_pasangan', aliases: ['nama pasangan', 'spouse name', 'spouse_name'] },
  {
    key: 'childrenCount',
    label: 'jumlah_anak_anggota',
    aliases: ['jumlah anak anggota', 'jumlah anak', 'jumlah anggota', 'children count', 'children_count'],
  },
  {
    key: 'familyNotes',
    label: 'catatan_keluarga',
    aliases: ['catatan keluarga', 'catatan', 'family notes', 'family_notes'],
  },
  { key: 'activeFrom', label: 'aktif_sejak', aliases: ['aktif sejak', 'active from', 'active_from'] },
]

const statusAliases = new Map<string, HouseStatus>([
  ['occupied', 'occupied'],
  ['dihuni', 'occupied'],
  ['huni', 'occupied'],
  ['vacant', 'vacant'],
  ['kosong', 'vacant'],
  ['rented', 'rented'],
  ['disewakan', 'rented'],
  ['sewa', 'rented'],
  ['inactive', 'inactive'],
  ['nonaktif', 'inactive'],
  ['non aktif', 'inactive'],
])

const statusLabels: Record<HouseStatus, string> = {
  occupied: 'Dihuni',
  vacant: 'Kosong',
  rented: 'Disewakan',
  inactive: 'Nonaktif',
}

function normalizeHeader(value: unknown) {
  return String(value ?? '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLocaleLowerCase('id-ID')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
}

function textValue(value: unknown) {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return formatDate(value)
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak'
  return String(value).trim()
}

function formatDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatUtcDate(date: Date) {
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function todayInJakarta() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function parseBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value === 1 ? true : value === 0 ? false : null
  const normalized = textValue(value).toLocaleLowerCase('id-ID')
  if (!normalized) return false
  if (['ya', 'y', 'yes', 'true', '1', 'ikut'].includes(normalized)) return true
  if (['tidak', 't', 'no', 'false', '0', 'tidak ikut'].includes(normalized)) return false
  return null
}

function parseInteger(value: unknown, label: string, maximum: number, errors: string[]) {
  if (value === null || value === undefined || textValue(value) === '') return 0
  const parsed = typeof value === 'number' ? value : Number(textValue(value))
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > maximum) {
    errors.push(`${label} harus berupa angka bulat 0-${maximum}.`)
    return 0
  }
  return parsed
}

function parseDate(value: unknown, errors: string[]) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return formatDate(value)
  const raw = textValue(value)
  if (!raw) return todayInJakarta()

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  const localMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(raw)
  const normalized = isoMatch
    ? raw
    : localMatch
      ? `${localMatch[3]}-${localMatch[2].padStart(2, '0')}-${localMatch[1].padStart(2, '0')}`
      : ''
  if (!normalized) {
    errors.push('Aktif sejak harus berupa tanggal YYYY-MM-DD atau DD/MM/YYYY.')
    return todayInJakarta()
  }

  const date = new Date(`${normalized}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || formatUtcDate(date) !== normalized) {
    errors.push('Aktif sejak bukan tanggal yang valid.')
    return todayInJakarta()
  }
  return normalized
}

function validPhone(value: string) {
  return /^(?:\+?62|0)[0-9\s-]{7,18}$/.test(value)
}

function formulaLike(value: string) {
  return /^[=+\-@]/.test(value.trimStart())
}

function buildColumnMap(header: SpreadsheetRow) {
  const aliases = new Map<string, ImportColumn>()
  for (const column of columns) {
    aliases.set(normalizeHeader(column.label), column.key)
    for (const alias of column.aliases) aliases.set(normalizeHeader(alias), column.key)
  }

  const result = new Map<ImportColumn, number>()
  header.forEach((value, index) => {
    const key = aliases.get(normalizeHeader(value))
    if (key && !result.has(key)) result.set(key, index)
  })
  return result
}

function parseRow(row: SpreadsheetRow, rowNumber: number, columnMap: Map<ImportColumn, number>): ResidentImportPreviewRow {
  const value = (key: ImportColumn) => {
    const index = columnMap.get(key)
    return index === undefined ? null : row[index]
  }
  const errors: string[] = []
  const houseNumber = textValue(value('houseNumber')).toUpperCase().replace(/\s+/g, '')
  const rawStatus = normalizeHeader(value('status'))
  const status = statusAliases.get(rawStatus) ?? null
  const headName = textValue(value('headName'))
  const whatsapp = textValue(value('whatsapp'))
  const emergencyContact = textValue(value('emergencyContact'))
  const spouseName = textValue(value('spouseName'))
  const familyNotes = textValue(value('familyNotes'))
  const participatesWasteFee = parseBoolean(value('participatesWasteFee'))
  const spouseCount = parseInteger(value('spouseCount'), 'Jumlah pasangan', 20, errors)
  const childrenCount = parseInteger(value('childrenCount'), 'Jumlah anak/anggota', 30, errors)
  const activeFrom = parseDate(value('activeFrom'), errors)

  if (!/^D[1-9][0-9]*$/.test(houseNumber)) {
    errors.push('Nomor rumah wajib memakai format D1, D2, D3, dan seterusnya.')
  }
  if (!status) errors.push('Status harus Dihuni, Kosong, Disewakan, atau Nonaktif.')
  if (status === 'occupied' || status === 'rented') {
    if (!headName) errors.push('Nama kepala keluarga wajib untuk rumah dihuni atau disewakan.')
  }
  if ((status === 'vacant' || status === 'inactive') && (
    headName || whatsapp || emergencyContact || spouseCount > 0 || spouseName || childrenCount > 0 || familyNotes
  )) {
    errors.push('Kosongkan data keluarga untuk rumah Kosong atau Nonaktif agar tidak terabaikan saat import.')
  }
  if (headName.length > 120) errors.push('Nama kepala keluarga maksimal 120 karakter.')
  if (spouseName.length > 120) errors.push('Nama pasangan maksimal 120 karakter.')
  if (familyNotes.length > 500) errors.push('Catatan keluarga maksimal 500 karakter.')
  if (spouseName && spouseCount === 0) errors.push('Jumlah pasangan wajib diisi jika nama pasangan dicatat.')
  if (whatsapp && !validPhone(whatsapp)) errors.push('Nomor WhatsApp tidak valid.')
  if (emergencyContact && !validPhone(emergencyContact)) errors.push('Kontak darurat tidak valid.')
  if ([headName, spouseName, familyNotes].some(formulaLike)) {
    errors.push('Kolom teks tidak boleh diawali tanda =, +, -, atau @.')
  }
  if (participatesWasteFee === null) errors.push('Iuran sampah harus diisi Ya atau Tidak.')

  const payload = errors.length === 0 && status && participatesWasteFee !== null
    ? {
        house_number: houseNumber,
        status,
        participates_waste_fee: participatesWasteFee,
        head_name: headName || null,
        whatsapp: whatsapp || null,
        emergency_contact: emergencyContact || null,
        spouse_count: spouseCount,
        spouse_data: spouseName ? [{ name: spouseName }] : [],
        children_count: childrenCount,
        family_data: familyNotes ? { notes: familyNotes } : {},
        active_from: activeFrom,
      }
    : null

  return {
    rowNumber,
    houseNumber: houseNumber || '-',
    status,
    statusLabel: status ? statusLabels[status] : textValue(value('status')) || '-',
    headName,
    participatesWasteFee,
    errors,
    payload,
  }
}

function findHeaderIndex(rows: SpreadsheetRow[]) {
  return rows.findIndex((row) => row.some((value) => normalizeHeader(value) === 'nomor rumah' || normalizeHeader(value) === 'house number'))
}

export function parseResidentImportMatrix(rows: SpreadsheetRow[], fileName: string): ResidentImportResult {
  const nonEmptyRows = rows
    .map((row, index) => ({ row, rowNumber: index + 1 }))
    .filter(({ row }) => row.some((value) => textValue(value) !== ''))
  if (nonEmptyRows.length === 0) {
    return { fileName, totalRows: 0, validRows: 0, rows: [], payload: [], errors: ['File tidak berisi data.'] }
  }

  const headerIndex = findHeaderIndex(nonEmptyRows.map(({ row }) => row))
  if (headerIndex < 0) {
    return {
      fileName,
      totalRows: 0,
      validRows: 0,
      rows: [],
      payload: [],
      errors: ['Header nomor_rumah tidak ditemukan. Gunakan template CSV yang tersedia.'],
    }
  }

  const columnMap = buildColumnMap(nonEmptyRows[headerIndex].row)
  const errors: string[] = []
  if (!columnMap.has('status')) errors.push('Header status tidak ditemukan.')
  const dataRows = nonEmptyRows.slice(headerIndex + 1)
  if (dataRows.length === 0) errors.push('File hanya berisi header tanpa data rumah.')
  if (dataRows.length > MAX_IMPORT_ROWS) errors.push(`Maksimal ${MAX_IMPORT_ROWS} rumah dapat diimpor sekaligus.`)

  const previewRows = dataRows.slice(0, MAX_IMPORT_ROWS).map(({ row, rowNumber }) => (
    parseRow(row, rowNumber, columnMap)
  ))
  const duplicateRows = new Map<string, number[]>()
  for (const row of previewRows) {
    if (row.houseNumber === '-') continue
    duplicateRows.set(row.houseNumber, [...(duplicateRows.get(row.houseNumber) ?? []), row.rowNumber])
  }
  for (const [houseNumber, rowNumbers] of duplicateRows) {
    if (rowNumbers.length < 2) continue
    for (const row of previewRows) {
      if (row.houseNumber !== houseNumber) continue
      row.errors.push(`Nomor rumah duplikat pada baris ${rowNumbers.join(', ')}.`)
      row.payload = null
    }
  }

  const payload = previewRows.flatMap((row) => row.payload ? [row.payload] : [])
  return {
    fileName,
    totalRows: dataRows.length,
    validRows: payload.length,
    rows: previewRows,
    payload,
    errors,
  }
}

function detectDelimiter(text: string) {
  const firstRecord = text.split(/\r?\n/, 1)[0]
  const counts = { ',': 0, ';': 0, '\t': 0 }
  let quoted = false
  for (let index = 0; index < firstRecord.length; index += 1) {
    const character = firstRecord[index]
    if (character === '"') quoted = !quoted
    else if (!quoted && character in counts) counts[character as keyof typeof counts] += 1
  }
  return (Object.entries(counts).sort((left, right) => right[1] - left[1])[0]?.[0] ?? ',') as ',' | ';' | '\t'
}

export function parseDelimitedText(text: string): string[][] {
  const delimiter = detectDelimiter(text.replace(/^\uFEFF/, ''))
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  const source = text.replace(/^\uFEFF/, '')
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    if (character === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"'
        index += 1
      } else {
        quoted = !quoted
      }
    } else if (character === delimiter && !quoted) {
      row.push(cell)
      cell = ''
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && source[index + 1] === '\n') index += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += character
    }
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

export async function parseResidentImportFile(file: File): Promise<ResidentImportResult> {
  const fileName = file.name || 'file-import'
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return {
      fileName,
      totalRows: 0,
      validRows: 0,
      rows: [],
      payload: [],
      errors: ['Ukuran file maksimal 5 MB.'],
    }
  }

  const extension = fileName.split('.').pop()?.toLocaleLowerCase('id-ID')
  if (extension === 'csv') {
    return parseResidentImportMatrix(parseDelimitedText(await file.text()), fileName)
  }
  if (extension === 'xlsx') {
    try {
      const { readSheet } = await import('read-excel-file/browser')
      return parseResidentImportMatrix(await readSheet(file), fileName)
    } catch {
      return {
        fileName,
        totalRows: 0,
        validRows: 0,
        rows: [],
        payload: [],
        errors: ['File Excel tidak dapat dibaca. Pastikan formatnya .xlsx dan file tidak rusak.'],
      }
    }
  }
  return {
    fileName,
    totalRows: 0,
    validRows: 0,
    rows: [],
    payload: [],
    errors: ['Format file harus CSV atau Excel (.xlsx).'],
  }
}

const templateRows = [
  columns.map((column) => column.label),
  ['D1', 'Dihuni', 'Ya', 'Bapak Ahmad', '081234567890', '081298765432', '1', 'Ibu Sari', '2', 'Catatan internal opsional', '2026-08-10'],
  ['D2', 'Kosong', 'Tidak', '', '', '', '0', '', '0', '', '2026-08-10'],
]

function escapeCsvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

export function residentImportTemplateCsv() {
  return `\uFEFF${templateRows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')}\r\n`
}

export function downloadResidentImportTemplate() {
  const blob = new Blob([residentImportTemplateCsv()], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'template-import-data-warga.csv'
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
