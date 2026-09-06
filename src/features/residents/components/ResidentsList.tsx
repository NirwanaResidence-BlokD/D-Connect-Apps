import { Clock3, History, MessageCircle, Pencil, ShieldAlert, Trash2, Users } from 'lucide-react'
import { formatWibDate } from '../../../lib/utils'
import { HOUSE_STATUS_LABELS, type ResidentRecord } from '../types'

type ResidentsListProps = {
  records: ResidentRecord[]
  selectedIds: string[]
  canUpdate: boolean
  canDelete: boolean
  onToggleSelect: (houseId: string) => void
  onEdit: (record: ResidentRecord) => void
  onDelete: (record: ResidentRecord) => void
  onHistory: (record: ResidentRecord) => void
}

function whatsappLink(phone: string) {
  const digits = phone.replace(/\D/g, '')
  const international = digits.startsWith('0') ? `62${digits.slice(1)}` : digits
  return `https://wa.me/${international}`
}

function HouseholdSummary({ record }: { record: ResidentRecord }) {
  if (!record.household) return <span className="residents-muted-value">Tidak ada penghuni aktif</span>
  return (
    <div className="residents-person">
      <span>{record.household.headName.slice(0, 1).toUpperCase()}</span>
      <div><strong>{record.household.headName}</strong><small>Aktif sejak {formatWibDate(`${record.household.activeFrom}T00:00:00`)}</small></div>
    </div>
  )
}

function ResidentActions({ record, canUpdate, canDelete, onEdit, onDelete }: ResidentsListProps & { record: ResidentRecord }) {
  if (!canUpdate && !canDelete) return <span className="residents-readonly"><ShieldAlert size={14} /> Hanya lihat</span>
  return (
    <div className="residents-row-actions">
      {canUpdate && <button type="button" onClick={() => onEdit(record)} aria-label={`Edit ${record.houseNumber}`}><Pencil size={16} /></button>}
      {canDelete && <button type="button" className="is-danger" onClick={() => onDelete(record)} aria-label={`Hapus ${record.houseNumber}`}><Trash2 size={16} /></button>}
    </div>
  )
}

export function ResidentsList(props: ResidentsListProps) {
  const { records, selectedIds, onHistory, onToggleSelect } = props
  return (
    <>
      <div className="residents-table-wrap">
        <table className="residents-table">
          <thead><tr><th><span className="sr-only">Pilih</span></th><th>Rumah</th><th>Kepala keluarga</th><th>Kontak</th><th>Keluarga</th><th>Iuran sampah</th><th>Histori</th><th><span className="sr-only">Aksi</span></th></tr></thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.houseId}>
                <td className="residents-row-select"><input aria-label={`Pilih ${record.houseNumber}`} checked={selectedIds.includes(record.houseId)} onChange={() => onToggleSelect(record.houseId)} type="checkbox" /></td>
                <td><strong className="residents-house-number">{record.houseNumber}</strong><span className={`residents-status residents-status--${record.status}`}>{HOUSE_STATUS_LABELS[record.status]}</span></td>
                <td><HouseholdSummary record={record} /></td>
                <td>
                  {record.household?.whatsapp ? (
                    <a className="residents-contact" href={whatsappLink(record.household.whatsapp)} target="_blank" rel="noreferrer"><MessageCircle size={15} /><span>{record.household.whatsapp}</span></a>
                  ) : <span className="residents-muted-value">Belum diisi</span>}
                </td>
                <td><span className="residents-family-count"><Users size={15} /> {record.household ? record.household.spouseCount + record.household.childrenCount + 1 : 0} orang</span></td>
                <td><span className={`residents-waste-badge${record.participatesWasteFee ? ' is-active' : ''}`}>{record.participatesWasteFee ? 'Ikut' : 'Tidak'}</span></td>
                <td><button type="button" className="residents-history" onClick={() => onHistory(record)} aria-label={`Lihat histori ${record.houseNumber}`}><History size={15} /> {record.historyCount}</button></td>
                <td><ResidentActions {...props} record={record} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="residents-card-list">
        {records.map((record) => (
          <article className="resident-card" key={record.houseId}>
            <header>
              <div><input aria-label={`Pilih ${record.houseNumber}`} checked={selectedIds.includes(record.houseId)} onChange={() => onToggleSelect(record.houseId)} type="checkbox" /><strong>{record.houseNumber}</strong><span className={`residents-status residents-status--${record.status}`}>{HOUSE_STATUS_LABELS[record.status]}</span></div>
              <ResidentActions {...props} record={record} />
            </header>
            <HouseholdSummary record={record} />
            <div className="resident-card__details">
              <span><Users size={15} /> {record.household ? record.household.spouseCount + record.household.childrenCount + 1 : 0} anggota</span>
              <button type="button" onClick={() => onHistory(record)} aria-label={`Lihat histori ${record.houseNumber}`}><History size={15} /> {record.historyCount} histori</button>
              <span><Clock3 size={15} /> Sampah: {record.participatesWasteFee ? 'Ikut' : 'Tidak'}</span>
            </div>
            {record.household?.whatsapp && (
              <a className="resident-card__whatsapp" href={whatsappLink(record.household.whatsapp)} target="_blank" rel="noreferrer"><MessageCircle size={16} /> Hubungi via WhatsApp</a>
            )}
          </article>
        ))}
      </div>
    </>
  )
}
