import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import {
  downloadResidentImportTemplate,
  parseResidentImportFile,
  type ResidentImportPayloadRow,
  type ResidentImportResult,
} from '../residentImport'

type ResidentImportDialogProps = {
  saving: boolean
  onCancel: () => void
  onConfirm: (rows: ResidentImportPayloadRow[]) => Promise<void>
}

export function ResidentImportDialog({ saving, onCancel, onConfirm }: ResidentImportDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [result, setResult] = useState<ResidentImportResult | null>(null)
  const [parsing, setParsing] = useState(false)
  const [confirmation, setConfirmation] = useState(false)
  const invalidRows = result ? result.rows.length - result.validRows : 0
  const canContinue = Boolean(
    result
    && result.totalRows > 0
    && result.validRows === result.totalRows
    && result.errors.length === 0,
  )
  const closeDialog = () => confirmation ? setConfirmation(false) : onCancel()
  const dialogRef = useModalAccessibility<HTMLElement>({
    onClose: closeDialog,
    closeDisabled: saving || parsing,
  })

  const selectFile = async (file: File | undefined) => {
    if (!file) return
    setConfirmation(false)
    setParsing(true)
    setResult(null)
    try {
      setResult(await parseResidentImportFile(file))
    } finally {
      setParsing(false)
    }
  }

  const confirmImport = async () => {
    if (!result || !canContinue) return
    await onConfirm(result.payload)
  }

  return (
    <div className="residents-dialog-layer" data-modal-root role="presentation">
      <button className="residents-dialog-backdrop" aria-label="Tutup dialog" onClick={saving || parsing ? undefined : onCancel} />
      <section
        className="residents-dialog residents-dialog--import"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resident-import-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        <header className="residents-dialog__header">
          <div>
            <span>{confirmation ? 'Konfirmasi import' : 'Import massal Data Warga'}</span>
            <h2 id="resident-import-title">{confirmation ? 'Pastikan data sudah benar' : 'Import Data Warga'}</h2>
          </div>
          <button
            type="button"
            aria-label={confirmation ? 'Kembali ke preview' : 'Tutup dialog'}
            onClick={() => confirmation ? setConfirmation(false) : onCancel()}
            disabled={saving || parsing}
          >
            {confirmation ? <ArrowLeft size={19} /> : <X size={19} />}
          </button>
        </header>

        {confirmation && result ? (
          <div className="residents-import-confirmation">
            <span><ShieldCheck size={30} /></span>
            <h3>{result.totalRows} rumah siap diimpor</h3>
            <p>
              Semua baris akan diproses sebagai satu transaksi database. Jika satu baris ditolak,
              seluruh import dibatalkan dan tidak ada data setengah tersimpan.
            </p>
            <dl>
              <div><dt>File</dt><dd>{result.fileName}</dd></div>
              <div><dt>Baris valid</dt><dd>{result.validRows}</dd></div>
              <div><dt>Akses</dt><dd>Khusus Superadmin</dd></div>
            </dl>
            <div className="residents-inline-warning">
              <AlertCircle size={18} />
              <span>Nomor rumah yang sudah ada di database akan membatalkan seluruh proses.</span>
            </div>
          </div>
        ) : (
          <div className="residents-import-body">
            <div className="residents-import-guidance">
              <div>
                <FileSpreadsheet size={22} />
                <span><strong>CSV atau Excel (.xlsx)</strong><small>Maksimal 1.000 rumah dan ukuran file 5 MB.</small></span>
              </div>
              <button type="button" className="residents-button residents-button--ghost" onClick={downloadResidentImportTemplate}>
                <Download size={16} /> Unduh template CSV
              </button>
            </div>

            <input
              ref={inputRef}
              className="sr-only"
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => void selectFile(event.target.files?.[0])}
            />
            <button
              type="button"
              className="residents-import-picker"
              onClick={() => inputRef.current?.click()}
              disabled={parsing || saving}
            >
              {parsing ? <span className="inline-spinner" aria-hidden="true" /> : <Upload size={24} />}
              <span><strong>{parsing ? 'Membaca dan memvalidasi file...' : result ? 'Pilih file lain' : 'Pilih file untuk divalidasi'}</strong><small>File tidak dikirim sebelum Anda meninjau dan mengonfirmasi.</small></span>
            </button>

            {result && (
              <div className="residents-import-preview" aria-live="polite">
                <div className="residents-import-summary">
                  <span><strong>{result.totalRows}</strong><small>Total baris</small></span>
                  <span className="is-valid"><strong>{result.validRows}</strong><small>Valid</small></span>
                  <span className={invalidRows ? 'is-invalid' : ''}><strong>{invalidRows}</strong><small>Perlu diperbaiki</small></span>
                </div>

                {result.errors.length > 0 && (
                  <div className="residents-import-global-errors" role="alert">
                    <AlertCircle size={18} />
                    <div>{result.errors.map((error) => <p key={error}>{error}</p>)}</div>
                  </div>
                )}

                {result.rows.length > 0 && (
                  <div className="residents-import-table-wrap">
                    <table className="residents-import-table">
                      <thead><tr><th>Baris</th><th>Rumah</th><th>Status</th><th>Kepala keluarga</th><th>Sampah</th><th>Validasi</th></tr></thead>
                      <tbody>
                        {result.rows.map((row) => (
                          <tr className={row.errors.length ? 'is-invalid' : ''} key={row.rowNumber}>
                            <td>{row.rowNumber}</td>
                            <td><strong>{row.houseNumber}</strong></td>
                            <td>{row.statusLabel}</td>
                            <td>{row.headName || '-'}</td>
                            <td>{row.participatesWasteFee === null ? '-' : row.participatesWasteFee ? 'Ya' : 'Tidak'}</td>
                            <td>
                              {row.errors.length
                                ? <ul>{row.errors.map((error) => <li key={error}>{error}</li>)}</ul>
                                : <span className="residents-import-valid"><CheckCircle2 size={15} /> Siap</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <footer className="residents-dialog__actions">
          <button
            type="button"
            className="residents-button residents-button--ghost"
            onClick={() => confirmation ? setConfirmation(false) : onCancel()}
            disabled={saving || parsing}
          >
            {confirmation ? 'Kembali' : 'Batal'}
          </button>
          {confirmation ? (
            <button type="button" className="residents-button residents-button--primary" onClick={() => void confirmImport()} disabled={saving}>
              {saving && <span className="inline-spinner inline-spinner--light" aria-hidden="true" />}
              {saving ? 'Mengimpor...' : `Import ${result?.totalRows ?? 0} rumah`}
            </button>
          ) : (
            <button type="button" className="residents-button residents-button--primary" onClick={() => setConfirmation(true)} disabled={!canContinue || parsing}>
              Tinjau import
            </button>
          )}
        </footer>
      </section>
    </div>
  )
}
