import { ArrowUpRight, Clock3, RefreshCw, ShieldAlert, Wrench } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { PublicSiteDataService } from '../types'
import { usePublicSiteConfiguration } from '../useSettingsCms'
import '../settings-cms.css'

export function PublicMaintenanceGate({ children, service }: { children: ReactNode; service?: PublicSiteDataService }) {
  const { configuration, error, loading, reload } = usePublicSiteConfiguration(service)

  if (!configuration) {
    return (
      <main className="maintenance-page" id="main-content">
        <div className="maintenance-page__orb" aria-hidden="true" />
        <section aria-live="polite" role={error ? 'alert' : 'status'}>
          <span className="maintenance-page__icon">
            {error ? <ShieldAlert size={34} /> : <img alt="" aria-hidden="true" src="/brand/d-connect-icon.webp" />}
          </span>
          <small>{error ? <ShieldAlert size={15} /> : <Clock3 size={15} />} Status layanan</small>
          <h1>{error ? 'Website belum dapat dibuka.' : 'Memeriksa status layanan.'}</h1>
          <p>{error ? 'Konfigurasi layanan gagal dimuat. Coba lagi untuk memastikan website sedang tersedia.' : 'Mohon tunggu sebentar sebelum melanjutkan ke website warga.'}</p>
          {error ? <div><button className="settings-button settings-button--primary" disabled={loading} onClick={() => void reload()} type="button"><RefreshCw size={17} /> {loading ? 'Memuat ulang...' : 'Coba lagi'}</button></div> : null}
          <footer><img alt="Icon D-Connect" src="/brand/d-connect-icon.webp" width="48" height="48" /><span>D-Connect</span></footer>
        </section>
      </main>
    )
  }

  // Keep honoring the last known maintenance state if a background refresh fails.
  if (!configuration.system.maintenanceMode) return <>{children}</>

  return (
    <main className="maintenance-page" id="main-content">
      <div className="maintenance-page__orb" aria-hidden="true" />
      <section>
        <span className="maintenance-page__icon"><Wrench size={34} /></span>
        <small><Clock3 size={15} /> Pemeliharaan terjadwal</small>
        <h1>{configuration.system.systemName} sedang dirapikan.</h1>
        <p>Kami sedang melakukan pemeliharaan agar layanan warga tetap cepat, aman, dan nyaman digunakan. Silakan kembali beberapa saat lagi.</p>
        <div><Link className="settings-button settings-button--primary" to="/login">Masuk sebagai pengurus <ArrowUpRight size={17} /></Link></div>
        <footer><img alt="Icon D-Connect" src="/brand/d-connect-icon.webp" width="48" height="48" /><span>{configuration.system.footerText || configuration.system.tagline}</span></footer>
      </section>
    </main>
  )
}
