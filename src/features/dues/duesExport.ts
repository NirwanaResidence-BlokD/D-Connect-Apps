import type { DuesCategory, DuesHouseRow, DuesResidentContact } from './types'
import { rowAmount, formatCurrency, formatPaidAt, formatPeriod } from './duesDomain'
import { formatWibDateTime } from '../../lib/utils'

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function spreadsheetCell(value: string | number, type: 'String' | 'Number' = 'String') {
  return `<Cell><Data ss:Type="${type}">${escapeXml(String(value))}</Data></Cell>`
}

export function buildDuesSpreadsheetXml(rows: DuesHouseRow[], category: DuesCategory, period: string) {
  const headers = ['Rumah', 'Status', 'Periode', 'Nominal', 'Status Pembayaran', 'Tanggal Bayar', 'Metode']
  if (category.type === 'monthly_cash') headers.push('Tunggakan Bulan', 'Tunggakan Nominal')
  const dataRows = rows.map((row) => {
    const payment = row.payment
    const cells = [
      spreadsheetCell(row.house.houseNumber),
      spreadsheetCell(row.house.status),
      spreadsheetCell(formatPeriod(period)),
      spreadsheetCell(rowAmount(row), 'Number'),
      spreadsheetCell(row.restriction ? (payment ? 'Pembayaran di muka' : row.restriction) : payment ? 'Lunas' : category.type === 'monthly_cash' ? 'Belum Bayar' : 'Belum Tercatat'),
      spreadsheetCell(payment ? formatPaidAt(payment.paidAt) : ''),
      spreadsheetCell(payment?.paymentMethod === 'cash' ? 'Cash' : payment?.paymentMethod === 'transfer' ? 'Transfer' : ''),
    ]
    if (category.type === 'monthly_cash') {
      cells.push(
        spreadsheetCell(row.arrearsMonths, 'Number'),
        spreadsheetCell(row.arrearsAmount, 'Number'),
      )
    }
    return `<Row>${cells.join('')}</Row>`
  }).join('')

  return `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Iuran"><Table>
<Row>${headers.map((header) => spreadsheetCell(header)).join('')}</Row>
${dataRows}
</Table></Worksheet></Workbook>`
}

function download(content: string, mimeType: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export function exportDuesExcel(rows: DuesHouseRow[], category: DuesCategory, period: string) {
  download(
    buildDuesSpreadsheetXml(rows, category, period),
    'application/vnd.ms-excel;charset=utf-8',
    `iuran-${category.type}-${period.slice(0, 7)}.xls`,
  )
}

export function buildPrintableDuesHtml(
  rows: DuesHouseRow[],
  category: DuesCategory,
  period: string,
  printedBy: string,
) {
  const reportRows = rows.map((row) => `<tr>
    <td>${escapeXml(row.house.houseNumber)}</td>
    <td>${escapeXml(formatCurrency(rowAmount(row)))}</td>
    <td>${row.restriction ? (row.payment ? 'Pembayaran di muka' : escapeXml(row.restriction)) : row.payment ? 'Lunas' : category.type === 'monthly_cash' ? 'Belum Bayar' : 'Belum Tercatat'}</td>
    <td>${row.payment ? escapeXml(formatPaidAt(row.payment.paidAt)) : '-'}</td>
    ${category.type === 'monthly_cash' ? `<td>${row.arrearsMonths} bulan<br><small>${escapeXml(formatCurrency(row.arrearsAmount))}</small></td>` : ''}
  </tr>`).join('')
  const logo = new URL('/brand/d-connect-icon.png', window.location.origin).href

  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan ${escapeXml(category.name)}</title>
  <style>body{font-family:Arial,sans-serif;color:#17332b;margin:32px}header{display:flex;align-items:center;gap:14px;border-bottom:3px solid #075b3a;padding-bottom:16px}img{width:54px;height:54px}h1{font-size:20px;margin:0 0 4px}p{margin:3px 0;color:#63756f;font-size:12px}table{width:100%;border-collapse:collapse;margin-top:24px;font-size:11px}th,td{border:1px solid #dce7df;padding:8px;text-align:left}th{background:#e4f4df;color:#075b3a}footer{margin-top:20px;font-size:10px;color:#63756f}@page{size:A4;margin:16mm}</style></head><body>
  <header><img src="${logo}" alt="D-Connect"><div><h1>Laporan ${escapeXml(category.name)}</h1><p>Nirwana Residence Blok D · ${escapeXml(formatPeriod(period))}</p></div></header>
  <table><thead><tr><th>Rumah</th><th>Nominal</th><th>Status</th><th>Tanggal Bayar</th>${category.type === 'monthly_cash' ? '<th>Tunggakan</th>' : ''}</tr></thead><tbody>${reportRows}</tbody></table>
  <footer>Dicetak ${escapeXml(formatWibDateTime(new Date()))} oleh ${escapeXml(printedBy)} melalui D-Connect.</footer></body></html>`
}

export function printDuesReport(rows: DuesHouseRow[], category: DuesCategory, period: string, printedBy: string) {
  const popup = window.open('', '_blank')
  if (!popup) throw new Error('Pop-up cetak diblokir browser. Izinkan pop-up lalu coba lagi.')
  popup.opener = null
  popup.addEventListener('load', () => {
    popup.focus()
    popup.print()
  }, { once: true })
  popup.document.write(buildPrintableDuesHtml(rows, category, period, printedBy))
  popup.document.close()
}

export function normalizeWhatsappNumber(value: string) {
  const digits = value.replace(/\D/g, '')
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  if (digits.startsWith('8')) return `62${digits}`
  return digits
}

export function buildWhatsappReminder(contact: DuesResidentContact, period: string) {
  if (!contact.whatsapp) return null
  const phone = normalizeWhatsappNumber(contact.whatsapp)
  if (!phone) return null
  const message = `Selamat malam Bapak/Ibu. Izin mengingatkan bahwa iuran Kas Blok D untuk periode ${formatPeriod(period)} masih tercatat belum lunas. Apabila pembayaran sudah dilakukan, mohon dapat menginformasikan kepada Korling untuk dilakukan pengecekan. Terima kasih atas perhatian dan kerja samanya.`
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}
