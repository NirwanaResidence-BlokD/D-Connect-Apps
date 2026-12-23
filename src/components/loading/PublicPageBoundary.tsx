import { Component, type ReactNode } from 'react'

export class PublicPageBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error) {
    if (!navigator.onLine || !/dynamically imported module|module script|preload CSS|ChunkLoadError/i.test(error.message)) return
    try {
      // A Netlify release can retire lazy chunks used by an already open tab.
      const key = 'dconnect:last-page-reload'
      const now = Date.now()
      if (now - Number(sessionStorage.getItem(key)) < 60_000) return
      sessionStorage.setItem(key, String(now))
      window.location.reload()
    } catch {
      // Keep the manual retry available when storage is blocked.
    }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="public-route-loading" role="alert">
        <span>Halaman belum bisa dimuat. Periksa koneksi lalu coba lagi.</span>
        <button type="button" className="button button--primary" onClick={() => window.location.reload()}>Muat ulang</button>
      </div>
    )
  }
}
