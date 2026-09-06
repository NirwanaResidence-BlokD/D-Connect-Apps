import { CalendarRange, History, UserRound, X } from 'lucide-react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { formatWibDate } from '../../../lib/utils'
import type { ResidentRecord } from '../types'

function formatDate(value: string | null) {
  if (!value) return 'Sekarang'
  return formatWibDate(`${value}T00:00:00`, { dateStyle: 'long' })
}

export function ResidentHistoryDialog({ record, onClose }: { record: ResidentRecord; onClose: () => void }) {
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose })

  return (
    <div className="residents-dialog-layer" data-modal-root role="presentation">
      <button className="residents-dialog-backdrop" aria-label="Tutup histori" onClick={onClose} />
      <section className="residents-dialog residents-dialog--compact" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="resident-history-title" tabIndex={-1}>
        <header className="residents-dialog__header">
          <div><span>Riwayat penghuni privat</span><h2 id="resident-history-title">Histori penghuni {record.houseNumber}</h2></div>
          <button type="button" aria-label="Tutup histori" onClick={onClose}><X size={19} /></button>
        </header>
        <div className="residents-history-timeline">
          {record.household && (
            <article className="is-current">
              <span><UserRound size={18} /></span>
              <div><small>Penghuni aktif</small><strong>{record.household.headName}</strong><p><CalendarRange size={15} /> {formatDate(record.household.activeFrom)} — Sekarang</p></div>
            </article>
          )}
          {record.history.map((household) => (
            <article key={household.id}>
              <span><History size={18} /></span>
              <div><small>Penghuni sebelumnya</small><strong>{household.headName}</strong><p><CalendarRange size={15} /> {formatDate(household.activeFrom)} — {formatDate(household.activeUntil)}</p></div>
            </article>
          ))}
          {!record.household && record.history.length === 0 && <p className="residents-history-empty">Belum ada histori penghuni untuk rumah ini.</p>}
        </div>
        <footer className="residents-dialog__actions"><button type="button" className="residents-button residents-button--ghost" onClick={onClose}>Tutup</button></footer>
      </section>
    </div>
  )
}
