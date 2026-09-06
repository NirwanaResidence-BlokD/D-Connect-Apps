import { ArrowUpRight, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PublicBrandMark } from './PublicBrandMark'
import type { PublicSiteConfiguration, PublicSiteDataService } from '../types'
import { usePublicSiteConfiguration } from '../useSettingsCms'
import '../settings-cms.css'

export function PublicSiteFooter({ configuration }: { configuration: PublicSiteConfiguration }) {
  const { system, information } = configuration
  return (
    <footer className="live-site-footer">
      <div className="live-site-footer__glow" aria-hidden="true" />
      <div className="container live-site-footer__grid">
        <div className="live-site-footer__brand"><PublicBrandMark configuration={configuration} inverse /><p>{system.footerText || system.tagline}</p></div>
        <div><h2>Jelajahi</h2><Link to="/transparansi-dana">Transparansi Dana</Link><Link to="/data-warga">Data Warga</Link><Link to="/agenda">Agenda Warga</Link><Link to="/aspirasi">Aspirasi</Link><Link to="/galeri">Galeri</Link></div>
        <div><h2>Informasi</h2><Link to="/system-information">Informasi Sistem</Link><Link to="/kebijakan-privasi">Kebijakan Privasi</Link><Link to="/ketentuan-penggunaan">Ketentuan Penggunaan</Link></div>
        <div><h2>Lokasi</h2><p className="live-site-footer__location"><MapPin size={17} /> {system.address}</p>{system.map.externalUrl ? <a href={system.map.externalUrl} rel="noreferrer" target="_blank">Buka maps <ArrowUpRight size={15} /></a> : null}{system.socialLinks.map((link) => <a href={link.url} key={`${link.label}-${link.url}`} rel="noreferrer" target="_blank">{link.label} <ArrowUpRight size={14} /></a>)}</div>
      </div>
      <div className="container live-site-footer__bottom"><span>© {new Date().getFullYear()} {system.systemName}. Nirwana Residence Blok D.</span><span>{information?.version ?? 'D-Connect'} · {information?.note || system.tagline}</span></div>
    </footer>
  )
}

export function LivePublicSiteFooter({ service }: { service?: PublicSiteDataService }) {
  const { configuration } = usePublicSiteConfiguration(service)
  return configuration ? <PublicSiteFooter configuration={configuration} /> : null
}
