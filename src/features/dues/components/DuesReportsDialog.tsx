import { CustomSelect } from '../../../components/form/CustomSelect'
import { Download, FileText, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { buildDuesReport, buildDuesReportHtml, buildDuesReportSpreadsheet, type DuesReportType } from '../duesReports'
import type { DuesSnapshot } from '../types'

type DuesReportsDialogProps = {
  snapshot: DuesSnapshot
  period: string
  printedBy: string
  onClose: () => void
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

export function DuesReportsDialog({ snapshot, period, printedBy, onClose }: DuesReportsDialogProps) {
  const [reportType, setReportType] = useState<DuesReportType>('cash_monthly')
  const [houseId, setHouseId] = useState(snapshot.houses[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose })
  const report = useMemo(() => {
    try {
      return buildDuesReport(snapshot, { type: reportType, period, houseId })
    } catch {
      return null
    }
  }, [houseId, period, reportType, snapshot])

  function exportExcel() {
    setError(null)
    try {
      const value = buildDuesReport(snapshot, { type: reportType, period, houseId })
      download(buildDuesReportSpreadsheet(value), 'application/vnd.ms-excel;charset=utf-8', `${value.filename}.xls`)
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Laporan gagal dibuat.')
    }
  }

  function printReport() {
    setError(null)
    try {
      const value = buildDuesReport(snapshot, { type: reportType, period, houseId })
      const popup = window.open('', '_blank')
      if (!popup) throw new Error('Pop-up cetak diblokir browser. Izinkan pop-up lalu coba lagi.')
      popup.opener = null
      popup.addEventListener('load', () => {
        popup.focus()
        popup.print()
      }, { once: true })
      popup.document.write(buildDuesReportHtml(value, printedBy, window.location.origin))
      popup.document.close()
    } catch (printError) {
      setError(printError instanceof Error ? printError.message : 'Laporan gagal dibuka.')
    }
  }

  return (
    <div className="dues-dialog-backdrop" data-modal-root role="presentation">
      <section aria-labelledby="dues-reports-title" aria-modal="true" className="dues-dialog dues-reports-dialog" ref={dialogRef} role="dialog" tabIndex={-1}>
        <header className="dues-dialog__header">
          <div><span>Export privat</span><h2 id="dues-reports-title">Laporan Iuran</h2><p>Pilih rekap yang dibutuhkan, lalu unduh Excel atau cetak sebagai PDF.</p></div>
          <button aria-label="Tutup laporan" className="dues-icon-button" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <div className="dues-form-grid">
          <label className="dues-field"><span>Jenis laporan</span><CustomSelect className="dues-control" onChange={(event) => setReportType(event.target.value as DuesReportType)} value={reportType}><option value="cash_monthly">Rekap Kas per bulan</option><option value="cash_unpaid">Daftar belum bayar Kas</option><option value="house_history">Riwayat satu rumah</option>{period < '2027-01-01' && <option value="waste_monthly">Rekap Sampah</option>}<option value="all_periods">Rekap seluruh periode</option></CustomSelect></label>
          {reportType === 'house_history' ? <label className="dues-field"><span>Rumah</span><CustomSelect className="dues-control" onChange={(event) => setHouseId(event.target.value)} value={houseId}>{snapshot.houses.map((house) => <option key={house.id} value={house.id}>{house.houseNumber}</option>)}</CustomSelect></label> : <div className="dues-report-period"><span>Periode acuan</span><strong>{period.slice(0, 7)}</strong></div>}
        </div>
        <div className="dues-report-preview"><span>{report?.title ?? 'Laporan belum tersedia'}</span><strong>{report?.rows.length ?? 0} baris data</strong><small>{report?.subtitle}</small></div>
        {error ? <p className="dues-report-error" role="alert">{error}</p> : null}
        <footer className="dues-dialog__actions"><button className="dues-button dues-button--secondary" disabled={!report} onClick={exportExcel} type="button"><Download size={16} /> Unduh Excel</button><button className="dues-button dues-button--primary" disabled={!report} onClick={printReport} type="button"><FileText size={16} /> Cetak / PDF</button></footer>
      </section>
    </div>
  )
}
