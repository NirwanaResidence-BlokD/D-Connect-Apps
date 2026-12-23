import type { DuesSnapshot } from './types'
import { rowAmount, buildDuesRows, formatPaidAt, formatPeriod } from './duesDomain'
import { formatWibDateTime } from '../../lib/utils'

export type DuesReportType =
  | 'cash_monthly'
  | 'cash_unpaid'
  | 'house_history'
  | 'waste_monthly'
  | 'all_periods'

export type DuesReport = {
  title: string
  subtitle: string
  filename: string
  headers: string[]
  rows: Array<Array<string | number>>
}

type BuildReportOptions = {
  type: DuesReportType
  period: string
  houseId?: string
}

function paymentMethod(value: string) {
  return value === 'cash' ? 'Cash' : value === 'transfer' ? 'Transfer' : ''
}

function monthlyReport(snapshot: DuesSnapshot, categoryType: 'monthly_cash' | 'waste', period: string, unpaidOnly = false): DuesReport {
  const category = snapshot.categories.find((item) => item.type === categoryType)
  if (!category) throw new Error('Kategori laporan belum tersedia.')
  const rows = buildDuesRows(snapshot, category, period)
    .filter((row) => !unpaidOnly || (!row.payment && !row.restriction))
    .map((row) => [
      row.house.houseNumber,
      formatPeriod(period),
      rowAmount(row),
      row.restriction ? (row.payment ? 'Pembayaran di muka' : row.restriction) : row.payment ? 'Lunas' : categoryType === 'monthly_cash' ? 'Belum Bayar' : 'Belum Tercatat',
      row.payment ? formatPaidAt(row.payment.paidAt) : '',
      row.payment ? paymentMethod(row.payment.paymentMethod) : '',
      ...(categoryType === 'monthly_cash' ? [row.arrearsMonths, row.arrearsAmount] : []),
    ])

  const suffix = unpaidOnly ? 'belum-bayar' : categoryType === 'waste' ? 'sampah' : 'kas'
  return {
    title: unpaidOnly ? 'Daftar Belum Bayar Kas' : `Rekap ${category.name}`,
    subtitle: formatPeriod(period),
    filename: `${suffix}-${period.slice(0, 7)}`,
    headers: [
      'Rumah',
      'Periode',
      'Nominal',
      'Status',
      'Tanggal Bayar',
      'Metode',
      ...(categoryType === 'monthly_cash' ? ['Tunggakan Bulan', 'Tunggakan Nominal'] : []),
    ],
    rows,
  }
}

function houseHistoryReport(snapshot: DuesSnapshot, houseId?: string): DuesReport {
  const house = snapshot.houses.find((item) => item.id === houseId)
  if (!house) throw new Error('Pilih rumah untuk membuat laporan histori.')
  const categories = new Map(snapshot.categories.map((item) => [item.id, item.name]))
  const rows = snapshot.payments
    .filter((payment) => payment.houseId === house.id)
    .sort((left, right) => right.period.localeCompare(left.period) || right.paidAt.localeCompare(left.paidAt))
    .map((payment) => [
      house.houseNumber,
      categories.get(payment.categoryId) ?? 'Iuran',
      formatPeriod(payment.period),
      payment.amount,
      formatPaidAt(payment.paidAt),
      paymentMethod(payment.paymentMethod),
      payment.note ?? '',
    ])

  return {
    title: `Riwayat Iuran ${house.houseNumber}`,
    subtitle: 'Seluruh pembayaran aktif yang tercatat',
    filename: `riwayat-iuran-${house.houseNumber.toLowerCase()}`,
    headers: ['Rumah', 'Jenis Iuran', 'Periode', 'Nominal', 'Tanggal Bayar', 'Metode', 'Catatan'],
    rows,
  }
}

function allPeriodsReport(snapshot: DuesSnapshot): DuesReport {
  const houses = new Map(snapshot.houses.map((item) => [item.id, item.houseNumber]))
  const categories = new Map(snapshot.categories.map((item) => [item.id, item.name]))
  const rows = [...snapshot.payments]
    .sort((left, right) => right.period.localeCompare(left.period) || (houses.get(left.houseId) ?? '').localeCompare(houses.get(right.houseId) ?? '', 'id', { numeric: true }))
    .map((payment) => [
      houses.get(payment.houseId) ?? 'Rumah',
      categories.get(payment.categoryId) ?? 'Iuran',
      formatPeriod(payment.period),
      payment.amount,
      formatPaidAt(payment.paidAt),
      paymentMethod(payment.paymentMethod),
      payment.note ?? '',
    ])

  return {
    title: 'Rekap Iuran Seluruh Periode',
    subtitle: 'Kas Bulanan dan Iuran Sampah',
    filename: 'rekap-iuran-seluruh-periode',
    headers: ['Rumah', 'Jenis Iuran', 'Periode', 'Nominal', 'Tanggal Bayar', 'Metode', 'Catatan'],
    rows,
  }
}

export function buildDuesReport(snapshot: DuesSnapshot, options: BuildReportOptions): DuesReport {
  if (options.type === 'cash_monthly') return monthlyReport(snapshot, 'monthly_cash', options.period)
  if (options.type === 'cash_unpaid') return monthlyReport(snapshot, 'monthly_cash', options.period, true)
  if (options.type === 'waste_monthly') return monthlyReport(snapshot, 'waste', options.period)
  if (options.type === 'house_history') return houseHistoryReport(snapshot, options.houseId)
  return allPeriodsReport(snapshot)
}

function escapeXml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function cell(value: string | number) {
  const type = typeof value === 'number' ? 'Number' : 'String'
  return `<Cell><Data ss:Type="${type}">${escapeXml(String(value))}</Data></Cell>`
}

export function buildDuesReportSpreadsheet(report: DuesReport) {
  return `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Laporan Iuran"><Table>
<Row>${report.headers.map(cell).join('')}</Row>
${report.rows.map((row) => `<Row>${row.map(cell).join('')}</Row>`).join('')}
</Table></Worksheet></Workbook>`
}

export function buildDuesReportHtml(report: DuesReport, printedBy: string, origin: string) {
  const header = report.headers.map((value) => `<th>${escapeXml(value)}</th>`).join('')
  const rows = report.rows.map((row) => `<tr>${row.map((value) => `<td>${escapeXml(String(value))}</td>`).join('')}</tr>`).join('')
  const logo = new URL('/brand/d-connect-icon.png', origin).href
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeXml(report.title)}</title>
  <style>body{font-family:Arial,sans-serif;color:#17332b;margin:32px}header{display:flex;align-items:center;gap:14px;border-bottom:3px solid #075b3a;padding-bottom:16px}img{width:54px;height:54px}h1{font-size:20px;margin:0 0 4px}p{margin:3px 0;color:#63756f;font-size:12px}table{width:100%;border-collapse:collapse;margin-top:24px;font-size:10px}th,td{border:1px solid #dce7df;padding:7px;text-align:left}th{background:#e4f4df;color:#075b3a}footer{margin-top:20px;font-size:10px;color:#63756f}@page{size:A4 landscape;margin:12mm}</style></head><body>
  <header><img src="${logo}" alt="D-Connect"><div><h1>${escapeXml(report.title)}</h1><p>D-Connect &middot; Nirwana Residence Blok D</p><p>${escapeXml(report.subtitle)}</p></div></header>
  <table><thead><tr>${header}</tr></thead><tbody>${rows}</tbody></table>
  <footer>Dicetak ${escapeXml(formatWibDateTime(new Date()))} oleh ${escapeXml(printedBy)} melalui D-Connect.</footer></body></html>`
}
