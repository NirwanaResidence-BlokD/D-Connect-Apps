import { ArrowUpRight, Menu, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useModalAccessibility } from '../dialog/useModalAccessibility'
import { LivePublicBrandMark } from '../../features/settings-cms/public/PublicBrandMark'
import { LivePublicSiteFooter } from '../../features/settings-cms/public/PublicSiteFooter'

const navigation = [
  { label: 'Beranda', to: '/' },
  { label: 'Kas', to: '/transparansi-dana' },
  { label: 'Data Warga', to: '/data-warga' },
  { label: 'Agenda', to: '/agenda' },
  { label: 'Galeri', to: '/galeri' },
  { label: 'Tentang', to: '/tentang' },
  { label: 'Aspirasi', to: '/aspirasi' },
]

function PublicMobileMenu({ onClose }: { onClose: () => void }) {
  const dialogRef = useModalAccessibility<HTMLDivElement>({ onClose })

  return (
    <div ref={dialogRef} className="mobile-menu" data-modal-root role="dialog" aria-modal="true" aria-label="Menu navigasi" tabIndex={-1}>
      <div className="mobile-menu__sheet">
        <div className="mobile-menu__header"><LivePublicBrandMark /><button data-dialog-initial-focus type="button" aria-label="Tutup menu" onClick={onClose}><X size={22} /></button></div>
        <div className="mobile-menu__links">{navigation.map((item, index) => <NavLink key={item.to} to={item.to} onClick={onClose}><span>0{index + 1}</span>{item.label}<ArrowUpRight size={19} /></NavLink>)}</div>
        <Link to="/login" className="button button--primary button--wide" onClick={onClose}>Masuk ke Dashboard</Link>
      </div>
    </div>
  )
}

export function PublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div className="site-shell">
      <header className={scrolled ? 'public-header public-header--scrolled' : 'public-header'}>
        <nav className="public-navbar" aria-label="Navigasi utama">
          <Link to="/" className="public-navbar__brand" aria-label="D-Connect, kembali ke beranda"><LivePublicBrandMark /></Link>
          <div className="public-navbar__links">
            {navigation.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => isActive ? 'nav-link nav-link--active' : 'nav-link'}>{item.label}</NavLink>)}
          </div>
          <Link to="/login" className="button button--nav">Masuk <ArrowUpRight size={16} aria-hidden="true" /></Link>
          <button ref={menuTriggerRef} type="button" className="public-navbar__menu" aria-label="Buka menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={22} /></button>
        </nav>
      </header>

      {menuOpen ? <PublicMobileMenu onClose={() => setMenuOpen(false)} /> : null}

      <main id="main-content"><Outlet /></main>
      <LivePublicSiteFooter />
    </div>
  )
}
