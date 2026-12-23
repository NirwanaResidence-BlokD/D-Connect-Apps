import { addMonths, format, parseISO } from 'date-fns'
import { useState } from 'react'
import { CalendarDays, CheckCircle2, Clock3, RefreshCw, ShieldCheck, Users } from 'lucide-react'
import { CustomSelect } from '../../components/form/CustomSelect'
import { PublicPageHero } from '../../components/public/PublicPageHero'
import { usePageMeta } from '../../components/public/pageMeta'
import { usePublicDues } from '../../features/dues/usePublicDues'
import { formatPeriod, combinedFrom } from '../../features/dues/duesDomain'
import { formatRupiah, formatWibDateTime } from '../../lib/utils'

function currentWibPeriod() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).formatToParts(new Date())
  const year = parts.find((part) => part.type === 'year')?.value ?? String(new Date().getFullYear())
  const month = parts.find((part) => part.type === 'month')?.value ?? String(new Date().getMonth() + 1).padStart(2, '0')
  return `${year}-${month}-01`
}

function periodOptions() {
  const current = parseISO(currentWibPeriod())
  return [-1, 0, 1].map((offset) => {
    const value = format(addMonths(current, offset), 'yyyy-MM-dd')
    return { value, label: formatPeriod(value) }
  })
}

function PaymentStatus({ paid, notApplicable = false }: { paid: boolean; notApplicable?: boolean }) {
  if (notApplicable) return <span className="public-dues-status public-dues-status--muted"><ShieldCheck size={15} /> Tidak ikut</span>
  return paid
    ? <span className="public-dues-status public-dues-status--paid"><CheckCircle2 size={15} /> Sudah bayar</span>
    : <span className="public-dues-status public-dues-status--pending"><Clock3 size={15} /> Belum bayar</span>
}

export function DataWargaPage() {
  const { rows, status, error, loadedAt, reload } = usePublicDues()
  const [selectedPeriod, setSelectedPeriod] = useState(() => currentWibPeriod())
  const options = periodOptions()
  const periodLabel = options.find((option) => option.value === selectedPeriod)?.label ?? formatPeriod(selectedPeriod)
  const visibleRows = rows.filter((row) => row.period === selectedPeriod)
  const combined = selectedPeriod >= combinedFrom
  const pending = combined && visibleRows[0]?.policy !== 'active' && visibleRows[0]?.policy !== 'exempt'
  const cashPaid = visibleRows.filter((row) => row.cashPaid).length
  const wastePaid = visibleRows.filter((row) => row.wastePaid).length
  const wasteEligible = visibleRows.filter((row) => row.wasteEligible).length
  const cashTotal = visibleRows[0]?.cashTotal ?? 0
  const wasteTotal = visibleRows[0]?.wasteTotal ?? 0

  usePageMeta({
    title: 'Data Warga | D-Connect',
    description: `Cek status pembayaran kas warga warga Blok D untuk ${periodLabel}. Nama warga tidak ditampilkan.`,
    keywords: 'data warga Blok D, pembayaran kas warga, iuran sampah, Nirwana Residence',
  })

  return (
    <>
      <PublicPageHero
        eyebrow="Data Warga"
        title="Cek pembayaran kas warga Blok D"
        description="Pilih bulan untuk melihat status pembayaran rumah di Blok D. Nama warga dan data pribadi tetap terlindungi."
      />
      <section className="section page-content-section public-dues-page">
        <div className="container">
          <div className="public-dues-toolbar">
            <div>
              <span className="status-pill"><CalendarDays size={14} /> Bulan yang dipilih</span>
              <h2>{periodLabel}</h2>
              <p>Gunakan pilihan bulan di bagian daftar pembayaran. Data dimuat sekali saat halaman dibuka; tekan perbarui untuk melihat catatan terbaru.</p>
            </div>
            <button className="button button--soft" disabled={status === 'loading'} onClick={reload} type="button">
              <RefreshCw className={status === 'loading' ? 'is-spinning' : undefined} size={16} /> Perbarui data
            </button>
          </div>

          {status === 'loading' ? (
            <div className="public-dues-state" role="status"><span className="public-dues-loader" /><p>Memuat daftar pembayaran...</p></div>
          ) : null}
          {status === 'error' ? (
            <div className="public-dues-state public-dues-state--error" role="alert"><RefreshCw size={34} /><h2>Data belum dapat dimuat</h2><p>{error}</p><button className="button button--primary" onClick={reload} type="button">Coba lagi</button></div>
          ) : null}

          {status === 'ready' ? (
            <>
              <div className="public-dues-summary">
                <article><span><Users size={18} /></span><div><small>Total rumah</small><strong>{visibleRows.length}</strong><em>D1-D56</em></div></article>
                <article><span><CheckCircle2 size={18} /></span><div><small>{pending ? 'Pembayaran di muka' : 'Sudah bayar kas'}</small><strong>{cashPaid}</strong><em>dari {visibleRows.filter(r=>r.policy!=='exempt').length} rumah</em></div></article>
                {combined ? <article><span><ShieldCheck size={18}/></span><div><small>Kas termasuk sampah</small><em>{pending ? 'Menunggu keputusan rapat 9 Januari 2027' : 'Satu iuran per rumah'}</em></div></article> : <article><span><CheckCircle2 size={18} /></span><div><small>Sudah bayar sampah</small><strong>{wastePaid}</strong><em>dari {wasteEligible} rumah yang ikut iuran</em></div></article>}
              </div>
              <div className="public-dues-table-card">
                <div className="public-dues-table-heading"><div><span>Daftar pembayaran</span><h3>{combined ? 'Iuran Kas Warga' : 'Kas dan Sampah'} · {periodLabel}</h3></div><label className="public-dues-period-filter"><span>Bulan</span><CustomSelect aria-label="Pilih bulan pembayaran" onChange={(event) => setSelectedPeriod(event.target.value)} value={selectedPeriod}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</CustomSelect></label></div>
                <div className="public-dues-table-wrap">
                  <table className="public-dues-table">
                    <thead><tr><th>Nomor rumah</th><th>Kas Bulanan</th>{!combined && <th>Iuran Sampah</th>}</tr></thead>
                    <tbody>{visibleRows.length ? visibleRows.map((row) => <tr key={row.houseNumber}><th scope="row">{row.houseNumber}</th><td>{pending ? (row.cashPaid || row.wastePaid ? 'Pembayaran di muka' : 'Menunggu rapat') : row.policy==='exempt' ? 'Bebas iuran' : <PaymentStatus paid={row.cashPaid} />}</td>{!combined && <td><PaymentStatus notApplicable={!row.wasteEligible} paid={row.wastePaid} /></td>}</tr>) : <tr><td colSpan={3} className="public-dues-table-empty">Belum ada data untuk bulan ini.</td></tr>}</tbody>
                    <tfoot><tr className="public-dues-table-total"><th scope="row">Total pembayaran</th><td><strong>{formatRupiah(cashTotal + (combined ? wasteTotal : 0))}</strong><small>{cashPaid} rumah {pending ? 'membayar di muka' : 'sudah bayar kas'}</small></td>{!combined && <td><strong>{formatRupiah(wasteTotal)}</strong><small>{wastePaid} rumah sudah bayar sampah dari {wasteEligible} rumah yang ikut iuran</small></td>}</tr></tfoot>
                  </table>
                </div>
                <footer className="public-dues-table-footer"><span><ShieldCheck size={15} /> Nama warga tidak ditampilkan.</span>{loadedAt ? <small>Terakhir diperbarui {formatWibDateTime(loadedAt)}</small> : null}</footer>
              </div>
            </>
          ) : null}
        </div>
      </section>
    </>
  )
}
