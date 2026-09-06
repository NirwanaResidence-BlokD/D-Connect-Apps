import { CustomSelect } from '../../components/form/CustomSelect'
import { AlertCircle, ChevronLeft, ChevronRight, Database, Download, FileUp, Filter, Home, Plus, RefreshCw, Search, ShieldCheck, Users, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '../auth/AuthProvider'
import { ResidentDeleteDialog } from './components/ResidentDeleteDialog'
import { ResidentFormDialog } from './components/ResidentFormDialog'
import { ResidentHistoryDialog } from './components/ResidentHistoryDialog'
import { ResidentImportDialog } from './components/ResidentImportDialog'
import { ResidentsList } from './components/ResidentsList'
import type { ResidentImportPayloadRow } from './residentImport'
import { exportResidentsCsv } from './residentsExport'
import { useResidents } from './useResidents'
import { HOUSE_STATUS_LABELS, HOUSE_STATUSES, statusNeedsHousehold, type HouseStatus, type ResidentFormValues, type ResidentRecord } from './types'
import './residents.css'

type StatusFilter = HouseStatus | 'all'
type SortOrder = 'house_asc' | 'head_asc' | 'updated_desc'
const PAGE_SIZE = 10

export function ResidentsPage() {
  const { can, isDemo } = useAuth()
  const { records, status, error, saving, reload, createResident, updateResident, deleteResident, importResidents } = useResidents({ demo: isDemo })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sortOrder, setSortOrder] = useState<SortOrder>('house_asc')
  const [page, setPage] = useState(1)
  const [selectedHouseIds, setSelectedHouseIds] = useState<string[]>([])
  const [editing, setEditing] = useState<ResidentRecord | 'new' | null>(null)
  const [deleting, setDeleting] = useState<ResidentRecord | null>(null)
  const [viewingHistory, setViewingHistory] = useState<ResidentRecord | null>(null)
  const [importing, setImporting] = useState(false)
  const canCreate = can('residents.create')
  const canUpdate = can('residents.update')
  const canDelete = can('residents.delete')
  const canImport = can('residents.import') && canCreate && !isDemo

  const filteredRecords = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('id-ID')
    const matches = records.filter((record) => {
      if (statusFilter !== 'all' && record.status !== statusFilter) return false
      if (!term) return true
      return [
        record.houseNumber,
        record.household?.headName,
        record.household?.whatsapp,
        record.household?.emergencyContact,
      ].some((value) => value?.toLocaleLowerCase('id-ID').includes(term))
    })
    return matches.sort((left, right) => {
      if (sortOrder === 'head_asc') {
        return (left.household?.headName ?? '').localeCompare(right.household?.headName ?? '', 'id-ID')
      }
      if (sortOrder === 'updated_desc') return right.updatedAt.localeCompare(left.updatedAt)
      return Number(left.houseNumber.slice(1)) - Number(right.houseNumber.slice(1))
    })
  }, [records, search, sortOrder, statusFilter])

  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE))
  const activePage = Math.min(page, pageCount)
  const visibleRecords = filteredRecords.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE)
  const filteredHouseIds = filteredRecords.map((record) => record.houseId)
  const selectedRecords = records.filter((record) => selectedHouseIds.includes(record.houseId))
  const allFilteredSelected = filteredHouseIds.length > 0 && filteredHouseIds.every((id) => selectedHouseIds.includes(id))

  const occupiedCount = records.filter((record) => record.status === 'occupied' || record.status === 'rented').length
  const familyCount = records.reduce((total, record) => total + (record.household ? 1 + record.household.spouseCount + record.household.childrenCount : 0), 0)
  const wasteCount = records.filter((record) => record.participatesWasteFee).length
  const hasFilters = Boolean(search || statusFilter !== 'all')
  const resetFilters = () => {
    setSearch('')
    setStatusFilter('all')
    setSortOrder('house_asc')
    setPage(1)
  }
  const toggleAllFiltered = () => {
    setSelectedHouseIds((current) => {
      if (allFilteredSelected) return current.filter((id) => !filteredHouseIds.includes(id))
      return [...new Set([...current, ...filteredHouseIds])]
    })
  }
  const toggleHouse = (houseId: string) => {
    setSelectedHouseIds((current) => current.includes(houseId)
      ? current.filter((id) => id !== houseId)
      : [...current, houseId])
  }

  const submitResident = async (values: ResidentFormValues) => {
    if (
      editing !== 'new'
      && editing
      && !canCreate
      && (values.recordAsReplacement || (!editing.household && statusNeedsHousehold(values.status)))
    ) {
      toast.error('Hak akses tambahan diperlukan karena perubahan ini membuat data keluarga aktif baru.')
      return
    }
    const result = editing === 'new'
      ? await createResident(values)
      : editing ? await updateResident(editing, values) : { ok: false as const, error: 'Data tidak ditemukan.' }
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(editing === 'new' ? 'Data warga berhasil ditambahkan.' : 'Data warga berhasil diperbarui.')
    setEditing(null)
  }

  const confirmDelete = async () => {
    if (!deleting) return
    const result = await deleteResident(deleting)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(`${deleting.houseNumber} dipindahkan ke data terhapus.`)
    setSelectedHouseIds((current) => current.filter((id) => id !== deleting.houseId))
    setDeleting(null)
  }

  const confirmImport = async (rows: ResidentImportPayloadRow[]) => {
    const result = await importResidents(rows)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(`${result.data.importedCount} rumah berhasil diimpor.`)
    setImporting(false)
  }

  return (
    <section className="residents-page">
      <header className="residents-heading">
        <div><span>Administrasi privat</span><h2>Data Warga</h2><p>Kelola rumah, household aktif, kontak, dan histori penghuni Blok D.</p></div>
        {(canCreate || canImport) && <div className="residents-heading__actions">
          {canImport && <button className="residents-button residents-button--ghost" type="button" onClick={() => setImporting(true)}><FileUp size={17} /> Import Data Warga</button>}
          {canCreate && <button className="dashboard-primary-action" type="button" onClick={() => setEditing('new')}><Plus size={18} /> Tambah Data Warga</button>}
        </div>}
      </header>

      {isDemo && (
        <div className="residents-banner residents-banner--demo" role="status">
          <ShieldCheck size={19} /><div><strong>Mode demo aktif</strong><span>Perubahan hanya bertahan selama halaman ini dibuka dan tidak dikirim ke Supabase.</span></div>
        </div>
      )}
      {!canCreate && !canUpdate && !canDelete && status === 'ready' && (
        <div className="residents-banner"><ShieldCheck size={19} /><div><strong>Akses hanya lihat</strong><span>Akun Anda dapat membaca data privat ini, tetapi tidak dapat mengubahnya.</span></div></div>
      )}

      {status === 'loading' && (
        <div className="residents-loading" aria-busy="true" aria-label="Memuat Data Warga">
          <span /><span /><span /><span />
        </div>
      )}

      {status === 'unavailable' && (
        <div className="residents-state residents-state--warning">
          <span><Database size={30} /></span><h3>Supabase belum siap</h3>
          <p>Data Warga tidak memakai data contoh secara otomatis. Lengkapi URL dan anon key Supabase, lalu jalankan migration sebelum membuka modul ini.</p>
        </div>
      )}

      {status === 'error' && (
        <div className="residents-state residents-state--error" role="alert">
          <span><AlertCircle size={30} /></span><h3>Data warga belum dapat dimuat</h3><p>{error}</p>
          <button type="button" className="residents-button residents-button--ghost" onClick={() => void reload()}><RefreshCw size={17} /> Coba lagi</button>
        </div>
      )}

      {status === 'ready' && (
        <>
          <div className="residents-metrics">
            <article><span><Home size={20} /></span><div><small>Total rumah</small><strong>{records.length}</strong><p>{occupiedCount} berpenghuni</p></div></article>
            <article><span><Users size={20} /></span><div><small>Warga tercatat</small><strong>{familyCount}</strong><p>Dari household aktif</p></div></article>
            <article><span><ShieldCheck size={20} /></span><div><small>Iuran sampah</small><strong>{wasteCount}</strong><p>Rumah berpartisipasi</p></div></article>
          </div>

          <div className="residents-panel">
            <div className="residents-toolbar">
              <label className="residents-search">
                <Search size={18} /><span className="sr-only">Cari warga</span>
                <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Cari nomor rumah, nama, atau kontak..." />
                {search && <button type="button" aria-label="Hapus pencarian" onClick={() => { setSearch(''); setPage(1) }}><X size={16} /></button>}
              </label>
              <label className="residents-filter"><Filter size={17} /><span className="sr-only">Filter status rumah</span><CustomSelect value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value as StatusFilter); setPage(1) }}><option value="all">Semua status</option>{HOUSE_STATUSES.map((value) => <option value={value} key={value}>{HOUSE_STATUS_LABELS[value]}</option>)}</CustomSelect></label>
              <label className="residents-filter"><span className="sr-only">Urutkan Data Warga</span><CustomSelect value={sortOrder} onChange={(event) => { setSortOrder(event.target.value as SortOrder); setPage(1) }}><option value="house_asc">Nomor rumah</option><option value="head_asc">Nama kepala keluarga</option><option value="updated_desc">Terakhir diperbarui</option></CustomSelect></label>
              <span className="residents-result-count">{filteredRecords.length} dari {records.length} rumah</span>
            </div>

            {filteredRecords.length > 0 && (
              <div className="residents-selection-row">
                <label><input aria-label="Pilih semua hasil Data Warga" checked={allFilteredSelected} onChange={toggleAllFiltered} type="checkbox" /><span>Pilih semua hasil</span></label>
                {selectedRecords.length > 0 && <div><strong>{selectedRecords.length} rumah dipilih</strong><button type="button" onClick={() => setSelectedHouseIds([])}>Batalkan</button><button className="residents-button residents-button--ghost" type="button" onClick={() => exportResidentsCsv(selectedRecords)}><Download size={16} /> Export CSV terpilih</button></div>}
              </div>
            )}

            {error && <div className="residents-mutation-error" role="alert"><AlertCircle size={17} /> {error}</div>}

            {filteredRecords.length > 0 ? (
              <>
                <ResidentsList records={visibleRecords} selectedIds={selectedHouseIds} canUpdate={canUpdate} canDelete={canDelete} onToggleSelect={toggleHouse} onEdit={setEditing} onDelete={setDeleting} onHistory={setViewingHistory} />
                {pageCount > 1 && (
                  <nav className="residents-pagination" aria-label="Pagination Data Warga">
                    <span>Halaman {activePage} dari {pageCount}</span>
                    <div>
                      <button type="button" aria-label="Halaman sebelumnya" disabled={activePage === 1} onClick={() => setPage((current) => Math.max(1, current - 1))}><ChevronLeft size={17} /></button>
                      <button type="button" aria-label="Halaman berikutnya" disabled={activePage === pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}><ChevronRight size={17} /></button>
                    </div>
                  </nav>
                )}
              </>
            ) : (
              <div className="residents-empty">
                <span>{hasFilters ? <Search size={27} /> : <Users size={27} />}</span>
                <h3>{hasFilters ? 'Tidak ada hasil yang cocok' : 'Belum ada Data Warga'}</h3>
                <p>{hasFilters ? 'Ubah kata pencarian atau status rumah untuk melihat data lain.' : 'Tambahkan rumah pertama untuk memulai administrasi privat Blok D.'}</p>
                {hasFilters && <button type="button" className="residents-button residents-button--ghost" onClick={resetFilters}>Reset filter</button>}
                {!hasFilters && canCreate && <button type="button" className="residents-button residents-button--primary" onClick={() => setEditing('new')}><Plus size={17} /> Tambah data pertama</button>}
              </div>
            )}
          </div>
        </>
      )}

      {editing && (
        <ResidentFormDialog
          canCreateHousehold={canCreate}
          record={editing === 'new' ? null : editing}
          saving={saving}
          onCancel={() => setEditing(null)}
          onConfirm={submitResident}
        />
      )}
      {deleting && <ResidentDeleteDialog record={deleting} saving={saving} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />}
      {viewingHistory && <ResidentHistoryDialog record={viewingHistory} onClose={() => setViewingHistory(null)} />}
      {importing && <ResidentImportDialog saving={saving} onCancel={() => setImporting(false)} onConfirm={confirmImport} />}
    </section>
  )
}
