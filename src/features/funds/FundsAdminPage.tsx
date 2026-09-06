import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Filter,
  Landmark,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  WalletCards,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatRupiah, formatWibDate, formatWibDateTime } from '../../lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { ActivityDialog } from './components/ActivityDialog'
import { DeleteDialog } from './components/DeleteDialog'
import { TransactionDialog } from './components/TransactionDialog'
import { TransferDialog } from './components/TransferDialog'
import { demoFundsService } from './fundsDemoService'
import { summarizeFunds } from './fundsDomain'
import { exportFundTransactionsCsv } from './fundsExport'
import { fundsService } from './fundsService'
import type { FundActivity, FundDirection, FundsDataService, FundTransaction } from './types'
import { useFunds } from './useFunds'
import './funds.css'

type DeleteTarget = { entity: 'activity'; record: FundActivity } | { entity: 'transaction'; record: FundTransaction }
type DirectionFilter = FundDirection | 'all'
type TransactionSort = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc'

const TRANSACTION_PAGE_SIZE = 8

function formatDate(value: string | null) {
  if (!value) return 'Tanpa batas waktu'
  return formatWibDate(`${value}T00:00:00`, { day: 'numeric', month: 'long', year: 'numeric' })
}

function formatDateTime(value: string) {
  return formatWibDateTime(value)
}

export function FundsAdminPage({ service }: { service?: FundsDataService }) {
  const { can, isDemo } = useAuth()
  const activeService = service ?? (isDemo ? demoFundsService : fundsService)
  const {
    snapshot,
    loading,
    saving,
    error,
    notice,
    reload,
    clearNotice,
    createActivity,
    updateActivity,
    deleteActivity,
    createTransaction,
    updateTransaction,
    deleteTransaction,
    transferBalance,
  } = useFunds(activeService)
  const [selectedActivityId, setSelectedActivityId] = useState('')
  const [search, setSearch] = useState('')
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all')
  const [transactionSort, setTransactionSort] = useState<TransactionSort>('newest')
  const [transactionPage, setTransactionPage] = useState(1)
  const [selectedTransactionIds, setSelectedTransactionIds] = useState<string[]>([])
  const [activityDialog, setActivityDialog] = useState<FundActivity | 'new' | null>(null)
  const [transactionDialog, setTransactionDialog] = useState<FundTransaction | 'new' | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const canCreate = can('funds.create')
  const canUpdate = can('funds.update')
  const canDelete = can('funds.delete')
  const summary = useMemo(() => summarizeFunds(snapshot), [snapshot])
  const selectedActivity = snapshot.activities.find((activity) => activity.id === selectedActivityId) ?? snapshot.activities[0]
  const selectedActivityHasBalance = selectedActivity ? Math.abs(selectedActivity.balance) > 0.005 : false
  const hasTransferSource = snapshot.activities.some((activity) => activity.kind === 'activity' && activity.balance > 0)

  const filteredTransactions = useMemo(() => {
    if (!selectedActivity) return []
    const term = search.trim().toLocaleLowerCase('id-ID')
    return snapshot.transactions.filter((transaction) => {
      if (transaction.activityId !== selectedActivity.id) return false
      if (directionFilter !== 'all' && transaction.direction !== directionFilter) return false
      return !term || [transaction.description, transaction.publicSourceCategory, transaction.internalNote]
        .some((value) => value?.toLocaleLowerCase('id-ID').includes(term))
    }).sort((left, right) => {
      if (transactionSort === 'oldest') return left.transactionAt.localeCompare(right.transactionAt)
      if (transactionSort === 'amount_desc') return right.amount - left.amount
      if (transactionSort === 'amount_asc') return left.amount - right.amount
      return right.transactionAt.localeCompare(left.transactionAt)
    })
  }, [directionFilter, search, selectedActivity, snapshot.transactions, transactionSort])

  const transactionPageCount = Math.max(1, Math.ceil(filteredTransactions.length / TRANSACTION_PAGE_SIZE))
  const activeTransactionPage = Math.min(transactionPage, transactionPageCount)
  const visibleTransactions = filteredTransactions.slice(
    (activeTransactionPage - 1) * TRANSACTION_PAGE_SIZE,
    activeTransactionPage * TRANSACTION_PAGE_SIZE,
  )
  const filteredTransactionIds = filteredTransactions.map((transaction) => transaction.id)
  const selectedTransactions = snapshot.transactions.filter((transaction) => (
    transaction.activityId === selectedActivity?.id && selectedTransactionIds.includes(transaction.id)
  ))
  const allFilteredSelected = filteredTransactionIds.length > 0
    && filteredTransactionIds.every((id) => selectedTransactionIds.includes(id))

  const selectActivity = (activityId: string) => {
    setSelectedActivityId(activityId)
    setSelectedTransactionIds([])
    setTransactionPage(1)
  }

  const toggleAllFilteredTransactions = () => {
    setSelectedTransactionIds((current) => {
      if (allFilteredSelected) return current.filter((id) => !filteredTransactionIds.includes(id))
      return [...new Set([...current, ...filteredTransactionIds])]
    })
  }

  const toggleTransaction = (transactionId: string) => {
    setSelectedTransactionIds((current) => current.includes(transactionId)
      ? current.filter((id) => id !== transactionId)
      : [...current, transactionId])
  }

  if (loading) {
    return (
      <section aria-label="Memuat Dana Kegiatan" className="funds-admin funds-loading">
        <div className="funds-loading__heading" />
        <div className="funds-loading__cards">{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div>
        <div className="funds-loading__panel" />
      </section>
    )
  }

  if (error && snapshot.activities.length === 0) {
    return (
      <section className="funds-admin">
        <div className="funds-state-panel funds-state-panel--error">
          <AlertCircle size={34} />
          <h2>Dana Kegiatan belum dapat dimuat</h2>
          <p>{error}</p>
          <button className="funds-button funds-button--primary" onClick={() => void reload()} type="button"><RefreshCw size={17} /> Coba lagi</button>
        </div>
      </section>
    )
  }

  return (
    <section className="funds-admin">
      <header className="funds-heading">
        <div><span>Transparansi publik</span><h2>Dana Kegiatan</h2><p>Kelola kantong dana terpisah, transaksi, dan pemindahan saldo tanpa membuka identitas warga.</p></div>
        <div className="funds-heading__actions">
          {canUpdate && hasTransferSource ? <button className="funds-button funds-button--secondary" onClick={() => setTransferOpen(true)} type="button"><ArrowRightLeft size={17} /> Pindahkan saldo</button> : null}
          {canCreate ? <button className="funds-button funds-button--primary" onClick={() => setActivityDialog('new')} type="button"><Plus size={17} /> Tambah kegiatan</button> : null}
        </div>
      </header>

      {notice ? <div className="funds-alert funds-alert--success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={clearNotice} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="funds-alert funds-alert--error" role="alert"><AlertCircle size={18} /><span>{error}</span><button aria-label="Muat ulang Dana Kegiatan" onClick={() => void reload()} type="button"><RefreshCw size={16} /></button></div> : null}

      <div className="funds-summary-grid">
        <article><span className="funds-summary-icon funds-summary-icon--green"><ArrowUpRight size={21} /></span><div><small>Total pemasukan</small><strong>{formatRupiah(summary.income)}</strong><span>Seluruh kegiatan aktif</span></div></article>
        <article><span className="funds-summary-icon funds-summary-icon--orange"><ArrowDownRight size={21} /></span><div><small>Total pengeluaran</small><strong>{formatRupiah(summary.expense)}</strong><span>Setelah soft delete</span></div></article>
        <article><span className="funds-summary-icon funds-summary-icon--dark"><WalletCards size={21} /></span><div><small>Saldo gabungan</small><strong>{formatRupiah(summary.balance)}</strong><span>{snapshot.activities.length} kantong dana</span></div></article>
        <article><span className="funds-summary-icon funds-summary-icon--soft"><Eye size={21} /></span><div><small>Kegiatan publik</small><strong>{summary.publicActivities}</strong><span>Terlihat oleh warga</span></div></article>
      </div>

      {snapshot.activities.length === 0 ? (
        <div className="funds-state-panel"><CircleDollarSign size={36} /><h2>Belum ada kegiatan dana</h2><p>Buat kantong dana pertama agar Bendahara dapat mencatat pemasukan dan pengeluaran secara terpisah.</p>{canCreate ? <button className="funds-button funds-button--primary" onClick={() => setActivityDialog('new')} type="button"><Plus size={17} /> Buat kegiatan pertama</button> : null}</div>
      ) : (
        <div className="funds-workspace">
          <aside className="funds-activity-panel">
            <header><div><span>Kantong dana</span><h3>Pilih kegiatan</h3></div><Banknote size={21} /></header>
            <div className="funds-activity-list">
              {snapshot.activities.map((activity) => {
                const progress = activity.targetAmount ? Math.min(100, Math.max(0, activity.totalIncome / activity.targetAmount * 100)) : null
                return (
                  <button className={`funds-activity-card${selectedActivity?.id === activity.id ? ' is-active' : ''}`} key={activity.id} onClick={() => selectActivity(activity.id)} type="button">
                    <div><span className={activity.isPublic ? 'funds-visibility funds-visibility--public' : 'funds-visibility'}>{activity.isPublic ? <Eye size={13} /> : <EyeOff size={13} />}{activity.kind === 'general_public' ? 'Kas umum - Publik' : activity.isPublic ? 'Publik' : 'Khusus pengurus'}</span><strong>{activity.title}</strong><small>{activity.kind === 'general_public' ? 'Kas bersama permanen' : formatDate(activity.deadline)}</small></div>
                    <b>{formatRupiah(activity.balance)}</b>
                    {progress !== null ? <span className="funds-card-progress"><span style={{ width: `${progress}%` }} /></span> : null}
                  </button>
                )
              })}
            </div>
          </aside>

          {selectedActivity ? (
            <div className="funds-detail-panel">
              <header className="funds-detail-header">
                <div><span>{selectedActivity.isPublic ? 'Kegiatan publik' : 'Kegiatan internal'}</span><h3>{selectedActivity.title}</h3><p>{selectedActivity.description || 'Tidak ada deskripsi kegiatan.'}</p></div>
                <div className="funds-detail-actions">
                  {canUpdate && selectedActivity.kind === 'activity' ? <button aria-label={`Edit ${selectedActivity.title}`} className="funds-icon-button" onClick={() => setActivityDialog(selectedActivity)} type="button"><Edit3 size={17} /></button> : null}
                  {canDelete && selectedActivity.kind === 'activity' ? <button aria-label={`Hapus ${selectedActivity.title}`} className="funds-icon-button funds-icon-button--danger" disabled={selectedActivityHasBalance} onClick={() => setDeleteTarget({ entity: 'activity', record: selectedActivity })} title={selectedActivityHasBalance ? 'Pindahkan atau nolkan saldo sebelum menghapus kegiatan.' : `Hapus ${selectedActivity.title}`} type="button"><Trash2 size={17} /></button> : null}
                </div>
              </header>

              <div className="funds-detail-metrics"><div><span>Saldo</span><strong>{formatRupiah(selectedActivity.balance)}</strong></div><div><span>Masuk</span><strong>{formatRupiah(selectedActivity.totalIncome)}</strong></div><div><span>Keluar</span><strong>{formatRupiah(selectedActivity.totalExpense)}</strong></div><div><span>Target</span><strong>{selectedActivity.targetAmount ? formatRupiah(selectedActivity.targetAmount) : 'Opsional'}</strong></div></div>
              <div className="funds-payment-strip"><Landmark size={19} /><div><strong>Metode pembayaran</strong><span>{selectedActivity.paymentConfigOverride ? 'Menggunakan pengaturan khusus kegiatan' : 'Menggunakan pengaturan utama'}</span></div><small><CalendarDays size={14} /> {formatDate(selectedActivity.deadline)}</small></div>

              <section className="funds-transaction-panel">
                <header>
                  <div><span>Aktivitas dana</span><h3>Riwayat transaksi</h3></div>
                  <div className="funds-transaction-tools">
                    <label className="funds-search"><Search size={16} /><input aria-label="Cari transaksi Dana Kegiatan" onChange={(event) => { setSearch(event.target.value); setTransactionPage(1) }} placeholder="Cari transaksi..." value={search} /></label>
                    {canUpdate ? <button className="funds-button funds-button--primary" onClick={() => setTransactionDialog('new')} type="button"><Plus size={16} /> Catat transaksi</button> : null}
                  </div>
                </header>

                <div className="funds-transaction-filters">
                  <label><Filter size={15} /><span className="sr-only">Filter arah transaksi</span><CustomSelect aria-label="Filter arah transaksi" onChange={(event) => { setDirectionFilter(event.target.value as DirectionFilter); setTransactionPage(1) }} value={directionFilter}><option value="all">Semua arah</option><option value="income">Pemasukan</option><option value="expense">Pengeluaran</option></CustomSelect></label>
                  <label><span className="sr-only">Urutkan transaksi</span><CustomSelect aria-label="Urutkan transaksi" onChange={(event) => { setTransactionSort(event.target.value as TransactionSort); setTransactionPage(1) }} value={transactionSort}><option value="newest">Terbaru</option><option value="oldest">Terlama</option><option value="amount_desc">Nominal terbesar</option><option value="amount_asc">Nominal terkecil</option></CustomSelect></label>
                  <span>{filteredTransactions.length} transaksi</span>
                </div>

                {filteredTransactions.length > 0 ? (
                  <div className="funds-selection-row">
                    <label><input aria-label="Pilih semua hasil transaksi" checked={allFilteredSelected} onChange={toggleAllFilteredTransactions} type="checkbox" /><span>Pilih semua hasil</span></label>
                    {selectedTransactions.length > 0 ? <div><strong>{selectedTransactions.length} dipilih</strong><button onClick={() => setSelectedTransactionIds([])} type="button">Batalkan</button><button className="funds-button funds-button--secondary" onClick={() => exportFundTransactionsCsv(selectedTransactions, selectedActivity.title)} type="button"><Download size={15} /> Export CSV terpilih</button></div> : null}
                  </div>
                ) : null}

                {visibleTransactions.length === 0 ? (
                  <div className="funds-transactions-empty">
                    <ReceiptText size={30} />
                    <h4>{snapshot.transactions.some((transaction) => transaction.activityId === selectedActivity.id) ? 'Transaksi tidak ditemukan' : 'Belum ada transaksi'}</h4>
                    <p>{search || directionFilter !== 'all' ? 'Tidak ada transaksi yang cocok dengan filter saat ini.' : 'Catat pemasukan pertama untuk mulai menghitung saldo.'}</p>
                  </div>
                ) : (
                  <>
                    <div className="funds-table-wrap">
                      <table className="funds-table">
                        <thead><tr><th><span className="sr-only">Pilih</span></th><th>Transaksi</th><th>Arah</th><th>Nominal</th><th>Waktu</th><th>Catatan</th><th aria-label="Aksi" /></tr></thead>
                        <tbody>
                          {visibleTransactions.map((transaction) => (
                            <tr key={transaction.id}>
                              <td className="funds-table__select" data-label="Pilih"><input aria-label={`Pilih transaksi ${transaction.description}`} checked={selectedTransactionIds.includes(transaction.id)} onChange={() => toggleTransaction(transaction.id)} type="checkbox" /></td>
                              <td data-label="Transaksi"><strong>{transaction.description}</strong><small>{transaction.publicSourceCategory ?? 'Tanpa kategori publik'}</small></td>
                              <td data-label="Arah"><span className={`funds-direction funds-direction--${transaction.direction}`}>{transaction.direction === 'income' ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{transaction.direction === 'income' ? 'Masuk' : 'Keluar'}</span></td>
                              <td data-label="Nominal"><strong>{formatRupiah(transaction.amount)}</strong></td>
                              <td data-label="Waktu">{formatDateTime(transaction.transactionAt)}</td>
                              <td data-label="Catatan"><span className="funds-note">{transaction.internalNote ?? (transaction.receiptMediaId ? 'Memiliki bukti media' : '-')}</span></td>
                              <td className="funds-table__actions"><div>{canUpdate ? <button aria-label={`Edit transaksi ${transaction.description}`} className="funds-icon-button" onClick={() => setTransactionDialog(transaction)} type="button"><Edit3 size={15} /></button> : null}{canDelete ? <button aria-label={`Hapus transaksi ${transaction.description}`} className="funds-icon-button funds-icon-button--danger" onClick={() => setDeleteTarget({ entity: 'transaction', record: transaction })} type="button"><Trash2 size={15} /></button> : null}</div></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {transactionPageCount > 1 ? (
                      <nav aria-label="Pagination transaksi Dana Kegiatan" className="funds-pagination">
                        <span>Halaman {activeTransactionPage} dari {transactionPageCount}</span>
                        <div><button aria-label="Halaman transaksi sebelumnya" disabled={activeTransactionPage === 1} onClick={() => setTransactionPage((current) => Math.max(1, current - 1))} type="button"><ChevronLeft size={16} /></button><button aria-label="Halaman transaksi berikutnya" disabled={activeTransactionPage === transactionPageCount} onClick={() => setTransactionPage((current) => Math.min(transactionPageCount, current + 1))} type="button"><ChevronRight size={16} /></button></div>
                      </nav>
                    ) : null}
                  </>
                )}
              </section>
            </div>
          ) : null}
        </div>
      )}

      {!canCreate && !canUpdate && !canDelete ? <div className="funds-readonly-notice"><ShieldCheck size={17} /><span>Akses hanya lihat. Perubahan memerlukan izin pengelolaan Dana Kegiatan.</span></div> : null}

      {activityDialog ? <ActivityDialog activity={activityDialog === 'new' ? null : activityDialog} onClose={() => setActivityDialog(null)} onSubmit={(input) => activityDialog === 'new' ? createActivity(input) : updateActivity(activityDialog.id, input)} saving={saving} /> : null}
      {transactionDialog ? <TransactionDialog activities={snapshot.activities} initialActivityId={selectedActivity?.id} onClose={() => setTransactionDialog(null)} onSubmit={(input) => transactionDialog === 'new' ? createTransaction(input) : updateTransaction(transactionDialog.id, input)} saving={saving} transaction={transactionDialog === 'new' ? null : transactionDialog} /> : null}
      {transferOpen ? <TransferDialog activities={snapshot.activities} onClose={() => setTransferOpen(false)} onSubmit={transferBalance} saving={saving} /> : null}
      {deleteTarget ? <DeleteDialog entity={deleteTarget.entity} label={deleteTarget.entity === 'activity' ? deleteTarget.record.title : deleteTarget.record.description} onClose={() => setDeleteTarget(null)} onConfirm={async () => {
        const success = deleteTarget.entity === 'activity'
          ? await deleteActivity(deleteTarget.record.id)
          : await deleteTransaction(deleteTarget.record.id)
        if (success) {
          if (deleteTarget.entity === 'transaction') {
            setSelectedTransactionIds((current) => current.filter((id) => id !== deleteTarget.record.id))
          }
          setDeleteTarget(null)
        }
      }} saving={saving} /> : null}
    </section>
  )
}
