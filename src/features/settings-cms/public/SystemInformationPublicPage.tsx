import { AlertCircle, CalendarDays, Code2, Heart, RefreshCw, ShieldCheck } from 'lucide-react'
import { formatWibDate } from '../../../lib/utils'
import type { PublicSiteDataService } from '../types'
import { usePublicSiteConfiguration } from '../useSettingsCms'
import '../settings-cms.css'

export function SystemInformationPublicPage({ service }: { service?: PublicSiteDataService }) {
  const { configuration, loading, error, reload } = usePublicSiteConfiguration(service)

  if (loading && !configuration) return <section aria-label="Memuat informasi sistem" className="public-system-info public-system-info--loading"><div /><div /></section>
  if (error && !configuration) return <section className="public-system-info"><div className="public-system-info__state"><AlertCircle size={32} /><h1>Informasi sistem belum dapat dimuat</h1><p>Periksa koneksi lalu coba kembali.</p><button className="settings-button settings-button--primary" onClick={() => void reload()} type="button"><RefreshCw size={17} /> Coba lagi</button></div></section>

  const information = configuration?.information
  return (
    <section className="public-system-info">
      <div className="public-system-info__glow" aria-hidden="true" />
      <div className="public-system-info__container">
        <header><span>Transparansi Platform</span><h1>Informasi Sistem</h1><p>Informasi ringkas mengenai platform digital resmi warga Blok D.</p></header>
        {information ? <article className="public-system-info__card"><div className="public-system-info__brand"><img alt="Icon D-Connect" src="/brand/d-connect-icon.webp" width="64" height="64" /><div><small>Platform komunitas</small><h2>{information.systemName}</h2></div><b>{information.version}</b></div><div className="public-system-info__facts"><div><Code2 size={19} /><span>Versi aktif<strong>{information.version}</strong></span></div><div><CalendarDays size={19} /><span>Pembaruan terakhir<strong>{formatWibDate(`${information.lastUpdate}T00:00:00`)}</strong></span></div><div><ShieldCheck size={19} /><span>Status<strong>Operasional</strong></span></div></div><blockquote><Heart size={21} />{information.note || 'Dibangun untuk mendukung keterhubungan warga Blok D.'}</blockquote></article> : <div className="public-system-info__state"><Code2 size={32} /><h2>Informasi versi belum diterbitkan</h2><p>Detail platform akan tersedia setelah diperbarui oleh pengurus.</p></div>}
      </div>
    </section>
  )
}
