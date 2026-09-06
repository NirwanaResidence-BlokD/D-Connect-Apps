import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  Check,
  Copy,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PublicPageHero } from '../../components/public/PublicPageHero'
import { usePageMeta } from '../../components/public/pageMeta'
import '../../features/funds/funds.css'
import type {
  PublicFundActivity,
  PublicFundTransaction,
} from '../../features/funds/publicFundsService'
import { usePublicFunds } from '../../features/funds/usePublicFunds'
import { PublicMediaImage } from '../../features/media/PublicMediaImage'
import { formatRupiah, formatWibDate, formatWibDateTime } from '../../lib/utils'
import { usePublicSiteConfiguration } from '../../features/settings-cms/useSettingsCms'
import type { PublicSystemSettings } from '../../features/settings-cms/types'
import { NotFoundPage } from './NotFoundPage'

function formatDate(value: string) {
  return formatWibDate(value, { dateStyle: 'long' })
}

function formatDateTime(value: string) {
  return formatWibDateTime(value)
}

function progress(activity: PublicFundActivity) {
  if (!activity.targetAmount || activity.targetAmount <= 0) return null
  return Math.min(100, Math.max(0, Math.round((activity.totalIncome / activity.targetAmount) * 100)))
}

function paymentMethods(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  const config = value as Record<string, unknown>
  const methods: string[] = []
  if (typeof config.qris_media_id === 'string' && config.qris_media_id) methods.push('QRIS tersedia')

  if (config.dana && typeof config.dana === 'object' && !Array.isArray(config.dana)) {
    const dana = config.dana as Record<string, unknown>
    const number = [dana.number, dana.phone].find((item) => typeof item === 'string' && item.trim())
    const name = [dana.account_name, dana.name, dana.label].find((item) => typeof item === 'string' && item.trim())
    if (typeof number === 'string') methods.push(`DANA ${number}${typeof name === 'string' ? ` a.n. ${name}` : ''}`)
  }

  if (config.bank_va && typeof config.bank_va === 'object' && !Array.isArray(config.bank_va)) {
    const bank = config.bank_va as Record<string, unknown>
    const bankName = [bank.bank_name, bank.bank_code, bank.label].find((item) => typeof item === 'string' && item.trim())
    const account = [bank.account_number, bank.virtual_account].find((item) => typeof item === 'string' && item.trim())
    const accountName = typeof bank.account_name === 'string' && bank.account_name.trim() ? bank.account_name : null
    if (typeof account === 'string') {
      methods.push(`${typeof bankName === 'string' ? bankName : 'Transfer bank'} ${account}${accountName ? ` a.n. ${accountName}` : ''}`)
    }
  }
  return methods
}

function qrisMediaId(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const mediaId = (value as Record<string, unknown>).qris_media_id
  return typeof mediaId === 'string' && mediaId ? mediaId : null
}

function normalizeWhatsAppNumber(value: string) {
  const digits = value.replace(/[^0-9]/g, '')
  if (!digits) return ''
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  return digits.startsWith('62') ? digits : `62${digits}`
}

type PublicPaymentItem = {
  key: string
  label: string
  detail: string
  qrisMediaId?: string
  copyText?: string
  copyLabel?: string
}

function paymentConfigurationItems(system: PublicSystemSettings | null) {
  if (!system) return [] as PublicPaymentItem[]
  const items: PublicPaymentItem[] = []
  if (system.defaultQris) items.push({ key: 'qris', label: 'QRIS', detail: 'Scan QRIS untuk membayar dengan aplikasi bank atau dompet digital.', qrisMediaId: system.defaultQris.id })
  if (system.defaultDana.number) items.push({ key: 'dana', label: system.defaultDana.label || 'DANA', detail: `${system.defaultDana.number}${system.defaultDana.accountName ? ` · a.n. ${system.defaultDana.accountName}` : ''}`, copyText: system.defaultDana.number, copyLabel: 'nomor DANA' })
  const bankAccount = system.defaultBank.accountNumber || system.defaultBank.virtualAccount
  if (bankAccount) items.push({ key: 'bank', label: system.defaultBank.label || system.defaultBank.bankName || 'Transfer bank', detail: [system.defaultBank.accountNumber, system.defaultBank.virtualAccount].filter(Boolean).join(' · ') + (system.defaultBank.accountName ? ` · a.n. ${system.defaultBank.accountName}` : ''), copyText: bankAccount, copyLabel: 'nomor rekening' })
  return items
}

function PublicPaymentSection({ system }: { system: PublicSystemSettings | null }) {
  const items = paymentConfigurationItems(system)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [copyErrorKey, setCopyErrorKey] = useState<string | null>(null)

  async function copyPayment(item: PublicPaymentItem) {
    if (!item.copyText) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(item.copyText)
      } else {
        const input = document.createElement('textarea')
        input.value = item.copyText
        input.setAttribute('readonly', '')
        input.style.position = 'fixed'
        input.style.opacity = '0'
        document.body.appendChild(input)
        try {
          input.select()
          if (!document.execCommand('copy')) throw new Error('copy failed')
        } finally {
          input.remove()
        }
      }
      setCopyErrorKey(null)
      setCopiedKey(item.key)
      window.setTimeout(() => setCopiedKey((current) => current === item.key ? null : current), 2200)
    } catch {
      setCopiedKey(null)
      setCopyErrorKey(item.key)
      window.setTimeout(() => setCopyErrorKey((current) => current === item.key ? null : current), 3000)
    }
  }

  if (!system || items.length === 0) return null
  return <section className="public-payment-section" aria-labelledby="public-payment-title"><div className="public-payment-section__heading"><span className="status-pill"><span /> Pembayaran</span><h2 id="public-payment-title">Cara Pembayaran</h2><p>Pilih metode pembayaran yang tersedia untuk mendukung kegiatan warga.</p></div><div className="public-payment-section__grid">{items.map((item) => { const copied = copiedKey === item.key; const copyFailed = copyErrorKey === item.key; return <article className="public-payment-card" key={item.key}><span className="public-payment-card__icon">{item.key === 'qris' ? <QrCode size={21} /> : <Banknote size={21} />}</span><div className="public-payment-card__body"><h3>{item.label}</h3><div className="public-payment-card__detail"><p>{item.detail}</p>{item.copyText ? <button aria-label={copied ? `${item.copyLabel} berhasil disalin` : `Salin ${item.copyLabel}`} className={`public-payment-card__copy${copyFailed ? ' is-error' : ''}`} onClick={() => void copyPayment(item)} title={copied ? 'Nomor berhasil disalin' : copyFailed ? 'Nomor belum berhasil disalin' : `Salin ${item.copyLabel}`} type="button">{copied ? <Check size={15} /> : <Copy size={15} />}<span className="sr-only">{copied ? 'Tersalin' : copyFailed ? 'Gagal menyalin' : 'Salin'}</span></button> : null}</div>{item.qrisMediaId ? <PublicMediaImage alt="QRIS pembayaran D-Connect" className="public-fund-qris" mediaId={item.qrisMediaId} /> : null}</div></article> })}</div></section>
}

function FundCard({ activity }: { activity: PublicFundActivity }) {
  const collected = progress(activity)
  return (
    <article className="public-fund-card">
      <div className="public-fund-card__header">
        <span className="status-pill"><span /> Dana publik</span>
        <Banknote size={22} aria-hidden="true" />
      </div>
      <h2>{activity.title}</h2>
      <p>{activity.description}</p>
      <div className="public-fund-card__balance">
        <span>Saldo tersedia</span>
        <strong>{formatRupiah(activity.balance)}</strong>
      </div>
      <div className="public-fund-card__metrics">
        <div><span>Total masuk</span><strong>{formatRupiah(activity.totalIncome)}</strong></div>
        <div><span>Total keluar</span><strong>{formatRupiah(activity.totalExpense)}</strong></div>
      </div>
      {activity.targetAmount !== null && collected !== null ? (
        <div className="public-fund-card__target">
          <span>Target dana</span>
          <strong>{collected}% dari {formatRupiah(activity.targetAmount)}</strong>
          <div className="public-fund-card__progress" aria-label={`Dana terkumpul ${collected} persen`}>
            <span style={{ width: `${collected}%` }} />
          </div>
        </div>
      ) : null}
      <div className="public-fund-card__footer">
        <small>{activity.deadline ? `Batas waktu ${formatDate(activity.deadline)}` : 'Tanpa batas waktu'}</small>
        <Link className="text-link" to={`/transparansi-dana/${activity.slug}`}>
          Lihat rincian <ArrowRight size={16} />
        </Link>
      </div>
    </article>
  )
}

function TransactionItem({ transaction }: { transaction: PublicFundTransaction }) {
  const isIncome = transaction.direction === 'income'
  // Income descriptions can contain donor notes; the public page only renders their safe category.
  const publicLabel = isIncome
    ? transaction.publicSourceCategory?.trim() || 'Pemasukan kegiatan'
    : transaction.description

  return (
    <div className="transaction-item">
      <span className={isIncome ? 'transaction-item__icon is-income' : 'transaction-item__icon is-expense'}>
        {isIncome ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}
      </span>
      <div>
        <strong>{publicLabel}</strong>
        <small>{formatDateTime(transaction.transactionAt)}</small>
        {transaction.receiptMediaId ? <PublicMediaImage alt={`Bukti ${publicLabel}`} className="public-fund-receipt" mediaId={transaction.receiptMediaId} /> : null}
      </div>
      <b>{isIncome ? '+' : '-'} {formatRupiah(transaction.amount)}</b>
    </div>
  )
}

function StatePanel({
  state,
  error,
  onRetry,
}: {
  state: 'loading' | 'error' | 'empty'
  error?: string | null
  onRetry?: () => void
}) {
  if (state === 'loading') {
    return (
      <div className="public-funds-state" role="status" aria-live="polite">
        <span className="public-funds-state__loader" aria-hidden="true" />
        <p>Memuat dana kegiatan...</p>
      </div>
    )
  }

  return (
    <div className="public-funds-state" role={state === 'error' ? 'alert' : 'status'}>
      {state === 'error' ? <RefreshCw size={34} /> : <Banknote size={38} />}
      <h2>{state === 'error' ? 'Dana belum dapat dimuat' : 'Belum ada dana publik'}</h2>
      <p>{state === 'error' ? error : 'Kegiatan yang dipublikasikan pengurus akan tampil di halaman ini.'}</p>
      {state === 'error' && onRetry ? (
        <button className="button button--primary" type="button" onClick={onRetry}>Coba lagi</button>
      ) : null}
    </div>
  )
}

export function FundsPage({ detail = false }: { detail?: boolean }) {
  const { slug } = useParams()
  const { funds, fund, transactions, status, error, reload } = usePublicFunds(detail ? slug : undefined)
  const { configuration } = usePublicSiteConfiguration()
  const bendaharaPhone = configuration?.system.officialContacts?.find((contact) => contact.roleKey.toLowerCase() === 'bendahara' && contact.isActive && contact.phone)?.phone ?? ''
  const confirmationHref = fund && bendaharaPhone ? `https://wa.me/${normalizeWhatsAppNumber(bendaharaPhone)}?text=${encodeURIComponent(`Halo Bendahara Blok D, saya ingin mengonfirmasi pembayaran untuk "${fund.title}". Mohon dibantu pengecekannya. Terima kasih.`)}` : ''
  usePageMeta(detail && fund ? {
    title: `${fund.title} | Transparansi Dana`,
    description: fund.description,
    keywords: `transparansi dana Blok D, ${fund.title}, laporan kas warga`,
    type: 'article',
    modifiedTime: fund.updatedAt,
  } : null)

  if (detail && status === 'ready' && !fund) return <NotFoundPage />

  const heroTitle = detail && fund ? fund.title : detail
    ? 'Rincian dana kegiatan'
    : 'Dana kegiatan, terbuka untuk semua warga.'

  return (
    <>
      <PublicPageHero
        eyebrow="Transparansi Dana"
        title={heroTitle}
        description="Informasi pemasukan dan pengeluaran ditampilkan tanpa membuka identitas pribadi penyumbang."
      />
      <section className="section page-content-section">
        <div className="container">
          {status === 'loading' ? <StatePanel state="loading" /> : null}
          {status === 'error' ? <StatePanel state="error" error={error} onRetry={reload} /> : null}

          {status === 'ready' && error ? (
            <div className="public-funds-inline-alert" role="alert">
              <span>Data terakhir masih ditampilkan, tetapi pembaruan terbaru gagal dimuat.</span>
              <button type="button" onClick={reload}>Muat ulang</button>
            </div>
          ) : null}

          {status === 'ready' && !detail && funds.length === 0 ? <StatePanel state="empty" /> : null}
          {status === 'ready' && !detail && funds.length > 0 ? (
            <>
              <PublicPaymentSection system={configuration?.system ?? null} />
              <div className="public-funds-list">
              {funds.map((activity) => <FundCard activity={activity} key={activity.id} />)}
              </div>
            </>
          ) : null}

          {status === 'ready' && detail && fund ? (
            <div className="content-grid content-grid--sidebar">
              <div className="content-panel">
                <span className="status-pill"><span /> Dana publik</span>
                <h2>{fund.title}</h2>
                <p>{fund.description}</p>
                <div className="public-funds-meta">
                  {fund.deadline ? <span><CalendarDays size={14} /> Batas waktu {formatDate(fund.deadline)}</span> : null}
                  {fund.targetAmount !== null ? <span>Target {formatRupiah(fund.targetAmount)}</span> : null}
                </div>
                <div className="fund-page-balance">
                  <span>Saldo tersedia</span>
                  <strong>{formatRupiah(fund.balance)}</strong>
                </div>
                <div className="simple-metrics">
                  <div><ArrowUpRight /><span>Masuk<strong>{formatRupiah(fund.totalIncome)}</strong></span></div>
                  <div><ArrowDownRight /><span>Keluar<strong>{formatRupiah(fund.totalExpense)}</strong></span></div>
                </div>
                <h3 className="subheading">Riwayat transaksi</h3>
                {transactions.length > 0 ? (
                  <div className="transaction-list transaction-list--page">
                    {transactions.map((transaction) => (
                      <TransactionItem key={transaction.id} transaction={transaction} />
                    ))}
                  </div>
                ) : (
                  <div className="public-funds-transaction-empty">Belum ada transaksi yang dipublikasikan.</div>
                )}
              </div>
              <aside className="side-panel">
                <span className="side-panel__icon"><Banknote /></span>
                <h2>Dukung kegiatan warga</h2>
                {qrisMediaId(fund.paymentConfig) ? <PublicMediaImage alt={`QRIS ${fund.title}`} className="public-fund-qris" mediaId={qrisMediaId(fund.paymentConfig)!} /> : null}
                {paymentMethods(fund.paymentConfig).length > 0 ? (
                  <ul className="public-funds-payment-list">
                    {paymentMethods(fund.paymentConfig).map((method) => <li key={method}>{method}</li>)}
                  </ul>
                ) : (
                  <p>Metode pembayaran resmi akan ditampilkan setelah dikonfigurasi oleh pengurus.</p>
                )}
                {confirmationHref ? <a className="button button--primary public-confirm-payment" href={confirmationHref} rel="noreferrer" target="_blank"><MessageCircle size={17} /> Konfirmasi ke Bendahara</a> : <p className="public-confirm-payment__hint">Tombol konfirmasi WhatsApp tersedia setelah nomor Bendahara dikonfigurasi.</p>}
                <div className="privacy-note">
                  <ShieldCheck size={18} /> Identitas penyumbang dan catatan internal tidak ditampilkan.
                </div>
              </aside>
            </div>
          ) : null}
        </div>
      </section>
    </>
  )
}
