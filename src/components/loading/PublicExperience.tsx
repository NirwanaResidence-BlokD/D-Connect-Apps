import { PublicPageBoundary } from './PublicPageBoundary'
import { WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { RouteMeta } from '../public/RouteMeta'

function loadBrandAsset() {
  const image = new Image()
  image.src = '/brand/d-connect-icon.webp'
  return image.decode?.().catch(() => undefined) ?? Promise.resolve()
}

export function PublicExperience() {
  const [ready, setReady] = useState(false)
  const [offline, setOffline] = useState(() => !navigator.onLine)
  const location = useLocation()

  useEffect(() => {
    let cancelled = false
    const maximumWait = new Promise((resolve) => window.setTimeout(resolve, 400))
    Promise.race([loadBrandAsset(), maximumWait]).then(() => {
      requestAnimationFrame(() => {
        if (!cancelled) setReady(true)
      })
    })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const handleOnline = () => setOffline(false)
    const handleOffline = () => setOffline(true)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    if (location.hash) {
      requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView())
      return
    }
    window.scrollTo(0, 0)
  }, [location.hash, location.pathname])

  return (
    <>
      <RouteMeta />
      {offline ? <div className="public-offline-banner" role="status"><WifiOff size={16} /><span>Anda sedang offline. Data publik terakhir yang tersimpan masih dapat ditampilkan.</span></div> : null}
      {!ready ? (
          <div className="public-preloader" role="status" aria-live="polite">
            <div className="public-preloader__glow" aria-hidden="true" />
            <img src="/brand/d-connect-icon.webp" alt="" width="132" height="132" />
            <div className="public-preloader__copy">
              <strong>D-Connect</strong>
              <span>Menyiapkan ruang warga</span>
            </div>
            <span className="public-preloader__bar" aria-hidden="true">
              <span />
            </span>
          </div>
        ) : null}
      <div
        aria-hidden={ready ? undefined : true}
        className={ready ? 'public-app public-app--ready' : 'public-app'}
        inert={!ready}
      >
        <PublicPageBoundary><Outlet /></PublicPageBoundary>
      </div>
    </>
  )
}
