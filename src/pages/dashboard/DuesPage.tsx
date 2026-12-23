import { DuesFilters } from '../../features/dues/components/DuesFilters'
import { Invoice } from '../../features/dues/components/Invoice'
import { cashReceipt } from '../../features/dues/receipt'
import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FileText,
  Home,
  MessageCircle,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  TriangleAlert,
  WalletCards,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BulkPaymentDialog } from '../../features/dues/components/BulkPaymentDialog'
import { CorrectionDialog } from '../../features/dues/components/CorrectionDialog'
import { DuesReportsDialog } from '../../features/dues/components/DuesReportsDialog'
import { PaymentDialog } from '../../features/dues/components/PaymentDialog'
import { RateDialog } from '../../features/dues/components/RateDialog'
import { demoDuesService } from '../../features/dues/duesDemoService'
import {
  buildDuesRows,
  combinedFrom, getApplicableRate, rowAmount,
  currentPeriod,
  formatCurrency,
  formatPaidAt,
  formatPeriod,
  latestPayments,
  summarizeDues,
} from '../../features/dues/duesDomain'
import {
  buildWhatsappReminder,
  exportDuesExcel,
  printDuesReport,
} from '../../features/dues/duesExport'
import { duesService } from '../../features/dues/duesService'
import type { DuesDataService, DuesHouseRow } from '../../features/dues/types'
import { useDues } from '../../features/dues/useDues'
import { useAuth } from '../../features/auth/AuthProvider'
import './dues.css'

const houseStatus: Record<string, string> = {
  occupied: 'Dihuni',
  vacant: 'Kosong',
  rented: 'Disewakan',
  inactive: 'Nonaktif',
}

type DuesSortOrder = 'house_asc' | 'unpaid_first' | 'arrears_desc'
const PAGE_SIZE = 10

export function DuesPage({ service }: { service?: DuesDataService }) {
  const { can, isDemo, roles, user } = useAuth()
  const activeService = service ?? (isDemo ? demoDuesService : duesService)
  const [invoice, setInvoice] = useState<ReturnType<typeof cashReceipt>>(null)
  const { snapshot, loading, saving, error, notice, reload, markPaid, markPaidBulk, correctPayment, setPeriodRate, clearNotice } = useDues(activeService)
  const [period, setPeriod] = useState(currentPeriod())
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [search, setSearch] = useState('')
  const [sortOrder, setSortOrder] = useState<DuesSortOrder>('house_asc')
  const [page, setPage] = useState(1)
  const [paymentRow, setPaymentRow] = useState<DuesHouseRow | null>(null)
  const [correctionRow, setCorrectionRow] = useState<DuesHouseRow | null>(null)
  const [rateDialogOpen, setRateDialogOpen] = useState(false)
  const [reportsOpen, setReportsOpen] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [selectedHouseIds, setSelectedHouseIds] = useState<string[]>([])
  const [bulkPaymentOpen, setBulkPaymentOpen] = useState(false)
  const selectAllRef = useRef<HTMLInputElement>(null)
  const canManage = can('dues.manage')
  const canExport = can('dues.export')
  const combined = period >= combinedFrom
  const pending = combined && !snapshot.combinedExemptIds
  const choices = snapshot.categories.filter(c=>!combined || c.type==='monthly_cash')
  const category = choices.find((item) => item.id === selectedCategoryId)
    ?? snapshot.categories.find((item) => item.type === 'monthly_cash')
    ?? choices[0]

  const rows = useMemo(
    () => category ? buildDuesRows(snapshot, category, period) : [],
    [category, period, snapshot],
  )
  const filteredRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id')
    const matches = query
      ? rows.filter((row) => row.house.houseNumber.toLocaleLowerCase('id').includes(query))
      : rows
    return [...matches].sort((left, right) => {
      const byHouse = left.house.houseNumber.localeCompare(right.house.houseNumber, 'id', { numeric: true })
      if (sortOrder === 'unpaid_first') return Number(Boolean(left.payment)) - Number(Boolean(right.payment)) || byHouse
      if (sortOrder === 'arrears_desc') return right.arrearsAmount - left.arrearsAmount || byHouse
      return byHouse
    })
  }, [rows, search, sortOrder])
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
  const activePage = Math.min(page, pageCount)
  const visibleRows = filteredRows.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE)
  const visibleUnpaidIds = useMemo(() => visibleRows.filter((row) => !row.payment && !row.restriction).map((row) => row.house.id), [visibleRows])
  const allVisibleSelected = visibleUnpaidIds.length > 0 && visibleUnpaidIds.every((id) => selectedHouseIds.includes(id))
  const someVisibleSelected = visibleUnpaidIds.some((id) => selectedHouseIds.includes(id))
  const selectedRows = rows.filter((row) => selectedHouseIds.includes(row.house.id) && !row.payment && !row.restriction)
  const summary = category ? summarizeDues(rows, category) : null
  const arrears = category?.type === 'monthly_cash'
    ? rows.filter((row) => row.arrearsMonths > 0).sort((left, right) => right.arrearsAmount - left.arrearsAmount)
    : []
  const arrearsThroughPeriod = period < currentPeriod() ? period : currentPeriod()
  const recent = latestPayments(snapshot)
  const categories = new Map(snapshot.categories.map((item) => [item.id, item]))
  const houses = new Map(snapshot.houses.map((item) => [item.id, item]))
  const contacts = new Map(snapshot.contacts.map((item) => [item.houseId, item]))
  const metadataDisplayName = typeof user?.user_metadata?.display_name === 'string'
    ? user.user_metadata.display_name.trim()
    : ''
  const printedBy = metadataDisplayName || roles[0]?.name || user?.email || 'Pengurus Blok D'

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someVisibleSelected && !allVisibleSelected
  }, [allVisibleSelected, someVisibleSelected])

  function toggleAllVisible() {
    setSelectedHouseIds((current) => allVisibleSelected
      ? current.filter((id) => !visibleUnpaidIds.includes(id))
      : [...new Set([...current, ...visibleUnpaidIds])])
  }

  function toggleHouse(houseId: string) {
    setSelectedHouseIds((current) => current.includes(houseId) ? current.filter((id) => id !== houseId) : [...current, houseId])
  }

  function printReport() {
    if (!category) return
    setExportError(null)
    try {
      printDuesReport(rows, category, period, printedBy)
    } catch (printError) {
      setExportError(printError instanceof Error ? printError.message : 'Laporan gagal dibuka.')
    }
  }

  if (loading) {
    return <section aria-label="Memuat data iuran" className="dues-page dues-loading"><div className="dues-loading__heading" /><div className="dues-loading__cards">{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div><div className="dues-loading__panel" /></section>
  }

  if (error && snapshot.categories.length === 0) {
    return (
      <section className="dues-page">
        <div className="dues-state-panel dues-state-panel--error"><AlertCircle size={32} /><h2>Data iuran belum dapat dimuat</h2><p>{error}</p><button className="dues-button dues-button--primary" onClick={() => void reload()} type="button"><RefreshCw size={17} /> Coba lagi</button></div>
      </section>
    )
  }

  if (!category) {
    return (
      <section className="dues-page">
        <div className="dues-state-panel"><ReceiptText size={32} /><h2>Belum ada kategori iuran aktif</h2><p>Aktifkan Kas Bulanan atau Iuran Sampah agar pencatatan dapat dimulai.</p></div>
      </section>
    )
  }

  return (
    <section className="dues-page">
      <header className="dues-heading">
        <div><span>Administrasi privat</span><h2>Iuran Kas Warga</h2><p>Catat pembayaran per rumah tanpa mengubah histori nominal periode sebelumnya.</p></div>
        <div className="dues-heading__actions">
          {canExport ? <><button className="dues-button dues-button--secondary" disabled={rows.length === 0} onClick={() => exportDuesExcel(rows, category, period)} type="button"><Download size={16} /> Excel</button><button className="dues-button dues-button--secondary" disabled={rows.length === 0} onClick={printReport} type="button"><FileText size={16} /> Cetak / PDF</button><button className="dues-button dues-button--secondary" onClick={() => setReportsOpen(true)} type="button"><ReceiptText size={16} /> Laporan lengkap</button></> : null}
          <div className="dues-privacy-chip"><ShieldCheck size={17} /><span>Data internal pengurus</span></div>
        </div>
      </header>

      {notice ? <div className="dues-alert dues-alert--success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={clearNotice} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="dues-alert dues-alert--error" role="alert"><AlertCircle size={18} /><span>{error}</span><button aria-label="Muat ulang data" onClick={() => void reload()} type="button"><RefreshCw size={16} /></button></div> : null}
      {exportError ? <div className="dues-alert dues-alert--error" role="alert"><AlertCircle size={18} /><span>{exportError}</span><button aria-label="Tutup kesalahan ekspor" onClick={() => setExportError(null)} type="button"><X size={16} /></button></div> : null}

      <div className="dues-toolbar">
        <DuesFilters period={period} category={category} categories={choices} change={(date, id) => {
          setPeriod(date)
          setSelectedCategoryId(id)
          setSelectedHouseIds([])
          setBulkPaymentOpen(false)
          setPage(1)
        }} />
        <div className="dues-toolbar__rate"><span>Nominal periode</span><div><strong>{pending ? 'Belum ditetapkan' : formatCurrency(getApplicableRate(category,snapshot.rates,period))}</strong>{canManage && !pending && period !== combinedFrom ? <button onClick={() => setRateDialogOpen(true)} type="button">Atur nominal</button> : null}</div></div>
      </div>

      {combined && <div className="dues-readonly-notice">{pending ? 'Menunggu keputusan rapat 9 Januari 2027. Tarif dan pembebasan diatur di Pengaturan Sistem. Pembayaran di muka tetap tercatat.' : 'Kas sudah termasuk sampah. Rumah bebas iuran tidak ditagih.'}</div>}
      <div className="dues-summary-grid">
        <article><span className="dues-summary-icon dues-summary-icon--green"><Home size={20} /></span><div><small>{category.type === 'waste' ? 'Rumah peserta' : 'Total rumah'}</small><strong>{rows.length}</strong><span>{category.type === 'waste' ? 'ikut iuran Sampah' : 'rumah aktif'}</span></div></article>
        <article><span className="dues-summary-icon dues-summary-icon--green"><CheckCircle2 size={20} /></span><div><small>{pending ? 'Pembayaran di muka' : 'Lunas periode ini'}</small><strong>{pending ? rows.filter(r=>r.payment).length : summary?.paidHouses ?? 0}</strong><span>dari {pending ? rows.length : summary?.eligibleHouses ?? 0} rumah</span></div></article>
        <article><span className="dues-summary-icon dues-summary-icon--orange">{category.type === 'monthly_cash' ? <TriangleAlert size={20} /> : <Clock3 size={20} />}</span><div><small>{category.type === 'monthly_cash' ? 'Belum bayar' : 'Belum tercatat'}</small><strong>{pending ? '—' : category.type === 'monthly_cash' ? summary?.unpaidHouses ?? 0 : Math.max((summary?.eligibleHouses ?? 0) - (summary?.paidHouses ?? 0), 0)}</strong><span>{formatPeriod(period)}</span></div></article>
        <article><span className="dues-summary-icon dues-summary-icon--orange"><Banknote size={20} /></span><div><small>Total tercatat</small><strong>{formatCurrency(summary?.recordedAmount ?? 0)}</strong><span>pada periode terpilih</span></div></article>
      </div>

      {category.type === 'monthly_cash' && arrears.length > 0 ? (
        <section className="dues-arrears-panel">
          <div><span className="dues-arrears-panel__icon"><TriangleAlert size={22} /></span><div><span>Tunggakan Kas Bulanan</span><h3>{formatCurrency(summary?.arrearsAmount ?? 0)} belum tercatat</h3><p>{combined ? 'Sejak Januari 2027, hanya bulan yang sudah berakhir.' : `Akumulasi sejak ${formatPeriod(category.activeFrom)} sampai ${formatPeriod(arrearsThroughPeriod)}.`}</p></div></div>
          <div className="dues-arrears-list">{arrears.slice(0, 4).map((row) => <span key={row.house.id}><strong>{row.house.houseNumber}</strong><small>{row.arrearsMonths} bulan · {formatCurrency(row.arrearsAmount)}</small></span>)}</div>
        </section>
      ) : null}

      <section className="dues-list-panel">
        <header className="dues-list-panel__header">
          <div><span>Checklist pembayaran</span><h3>{category.name} · {formatPeriod(period)}</h3></div>
          <div className="dues-list-tools"><label className="dues-search"><Search size={17} /><input aria-label="Cari nomor rumah" onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Cari rumah, contoh D12" type="search" value={search} /></label><CustomSelect aria-label="Urutkan daftar iuran" onChange={(event) => { setSortOrder(event.target.value as DuesSortOrder); setPage(1) }} value={sortOrder}><option value="house_asc">Nomor rumah</option><option value="unpaid_first">Belum lunas dahulu</option><option value="arrears_desc">Tunggakan terbesar</option></CustomSelect></div>
        </header>

        {canManage && selectedRows.length > 0 ? <div className="dues-bulk-bar" role="region" aria-label="Aksi massal iuran"><span><strong>{selectedRows.length} rumah dipilih</strong><small>{formatPeriod(period)} - hanya rumah yang belum lunas</small></span><div><button onClick={() => setSelectedHouseIds([])} type="button">Batalkan pilihan</button><button className="is-primary" onClick={() => setBulkPaymentOpen(true)} type="button"><CheckCircle2 size={16} /> Tandai lunas bersama</button></div></div> : null}

        {filteredRows.length === 0 ? (
          <div className="dues-list-empty"><WalletCards size={30} /><h3>{search ? 'Rumah tidak ditemukan' : 'Tidak ada tagihan pada periode ini'}</h3><p>{search ? 'Coba nomor rumah lain.' : category.type === 'waste' ? 'Belum ada rumah yang mengaktifkan Iuran Sampah.' : 'Kategori iuran belum aktif pada periode ini.'}</p></div>
        ) : (
          <div className="dues-table-wrap">
            <table className="dues-table">
              <thead><tr>{canManage ? <th className="dues-table__select"><input aria-label="Pilih semua rumah yang belum lunas pada halaman ini" checked={allVisibleSelected} disabled={visibleUnpaidIds.length === 0 || saving} onChange={toggleAllVisible} ref={selectAllRef} type="checkbox" /></th> : null}<th>Rumah</th><th>Status hunian</th><th>Nominal</th><th>Status pembayaran</th>{category.type === 'monthly_cash' ? <th>Tunggakan</th> : null}<th><span className="sr-only">Aksi</span></th></tr></thead>
              <tbody>{visibleRows.map((row) => (
                <tr key={row.house.id}>
                  {canManage ? <td className="dues-table__select" data-label="Pilih"><input aria-label={row.payment ? `${row.house.houseNumber} sudah lunas` : `Pilih rumah ${row.house.houseNumber}`} checked={selectedHouseIds.includes(row.house.id)} disabled={Boolean(row.payment || row.restriction) || saving} onChange={() => toggleHouse(row.house.id)} type="checkbox" /></td> : null}
                  <td data-label="Rumah"><strong>{row.house.houseNumber}</strong></td>
                  <td data-label="Status hunian"><span>{houseStatus[row.house.status] ?? row.house.status}</span>{category.type === 'waste' ? <small>Peserta Sampah</small> : null}</td>
                  <td data-label="Nominal"><strong>{pending && !row.payment ? '—' : formatCurrency(rowAmount(row))}</strong>{row.wasteAdvance ? <small>Termasuk sampah {formatCurrency(row.wasteAdvance)}</small> : null}</td>
                  <td data-label="Status pembayaran">{row.restriction ? <span className="dues-status">{row.payment ? 'Pembayaran di muka' : row.restriction}</span> : row.payment ? <span className="dues-status dues-status--paid"><CheckCircle2 size={15} /> Lunas</span> : <span className="dues-status dues-status--pending"><Clock3 size={15} /> {category.type === 'monthly_cash' ? 'Belum bayar' : 'Belum tercatat'}</span>}{row.payment ? <small>{formatPaidAt(row.payment.paidAt)} · {row.payment.paymentMethod === 'cash' ? 'Cash' : 'Transfer'}</small> : null}</td>
                  {category.type === 'monthly_cash' ? <td data-label="Tunggakan">{row.arrearsMonths > 0 ? <><strong className="dues-arrears-value">{row.arrearsMonths} bulan</strong><small>{formatCurrency(row.arrearsAmount)}</small></> : <span className="dues-clear-label">Tidak ada</span>}</td> : null}
                  <td className="dues-table__action"><div className="dues-row-actions">
                    {canManage && !row.restriction && row.payment && category.type === 'monthly_cash' && <button type="button" className="dues-row-action" onClick={() => {
                      const receipt = row.payment && cashReceipt(snapshot, row.payment)
                      if (receipt) setInvoice(receipt)
                    }}>Kirim invoice</button>}{!row.restriction && category.type === 'monthly_cash' && !row.payment && buildWhatsappReminder(contacts.get(row.house.id) ?? { houseId: row.house.id, headName: row.house.houseNumber, whatsapp: null }, period) ? <a className="dues-row-action dues-row-action--whatsapp" href={buildWhatsappReminder(contacts.get(row.house.id) ?? { houseId: row.house.id, headName: row.house.houseNumber, whatsapp: null }, period) ?? undefined} rel="noreferrer" target="_blank"><MessageCircle size={14} /> WhatsApp</a> : null}{row.restriction ? null : canManage ? row.payment ? <button className="dues-row-action dues-row-action--correction" disabled={Boolean(row.wasteAdvance)} title={row.wasteAdvance ? "Pembayaran gabungan lama perlu ditinjau bersama pengurus" : undefined} onClick={() => setCorrectionRow(row)} type="button">Koreksi</button> : <button className="dues-row-action" onClick={() => setPaymentRow(row)} type="button">Tandai lunas</button> : <span className="dues-readonly-label">Lihat saja</span>}</div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {filteredRows.length > 0 ? <nav aria-label="Pagination daftar iuran" className="dues-pagination"><span>Halaman {activePage} dari {pageCount} - {filteredRows.length} rumah</span><div><button aria-label="Halaman iuran sebelumnya" disabled={activePage === 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button"><ChevronLeft size={17} /></button><button aria-label="Halaman iuran berikutnya" disabled={activePage === pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} type="button"><ChevronRight size={17} /></button></div></nav> : null}
      </section>

      <section className="dues-recent-panel">
        <header><div><span>Aktivitas terbaru</span><h3>Pembayaran terakhir</h3></div><ReceiptText size={20} /></header>
        {recent.length === 0 ? <div className="dues-recent-empty">Belum ada pembayaran yang tercatat.</div> : <div className="dues-recent-list">{recent.map((payment) => <article key={payment.id}><span className="dues-recent-list__icon"><CheckCircle2 size={17} /></span><div><strong>{houses.get(payment.houseId)?.houseNumber ?? 'Rumah'} · {categories.get(payment.categoryId)?.name ?? 'Iuran'}</strong><span>{formatPeriod(payment.period)} · {payment.paymentMethod === 'cash' ? 'Cash' : 'Transfer'}</span></div><div><strong>{formatCurrency(payment.amount)}</strong><small>{formatPaidAt(payment.paidAt)}</small></div></article>)}</div>}
      </section>

      {!canManage ? <div className="dues-readonly-notice"><ShieldCheck size={17} /><span>Anda memiliki akses lihat. Pencatatan dan koreksi memerlukan permission <code>dues.manage</code>.</span></div> : null}

      {invoice && <Invoice item={invoice} demo={isDemo} onClose={() => setInvoice(null)} />}
      {paymentRow ? <PaymentDialog category={category} onClose={() => setPaymentRow(null)} onSubmit={markPaid} row={paymentRow} saving={saving} selectedPeriod={period} snapshot={snapshot} /> : null}
      {bulkPaymentOpen && selectedRows.length > 0 ? <BulkPaymentDialog category={category} expectedAmount={selectedRows[0].expectedAmount} houseIds={selectedRows.map((row) => row.house.id)} houseNumbers={selectedRows.map((row) => row.house.houseNumber)} onClose={() => setBulkPaymentOpen(false)} onSubmit={async (input) => { const saved = await markPaidBulk(input); if (saved) setSelectedHouseIds([]); return saved }} period={period} saving={saving} /> : null}
      {correctionRow ? <CorrectionDialog category={category} onClose={() => setCorrectionRow(null)} onConfirm={() => correctPayment(correctionRow.payment?.id ?? '')} row={correctionRow} saving={saving} /> : null}
      {rateDialogOpen ? <RateDialog category={category} onClose={() => setRateDialogOpen(false)} onSubmit={setPeriodRate} period={period} rates={snapshot.rates} saving={saving} /> : null}
      {reportsOpen ? <DuesReportsDialog onClose={() => setReportsOpen(false)} period={period} printedBy={printedBy} snapshot={snapshot} /> : null}
    </section>
  )
}
