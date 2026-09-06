import { resolve } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import brandGenerator from '../scripts/build-brand-assets.mjs?raw'
import viteConfiguration from '../vite.config.ts?raw'

describe('PWA build contract', () => {
  it('activates updates immediately and keeps every application route on the app shell', () => {
    expect(viteConfiguration).toContain("navigateFallback: 'index.html'")
    expect(viteConfiguration).toContain('navigateFallbackDenylist: [/^\\/api')
    expect(viteConfiguration).not.toContain('navigateFallbackDenylist: [/^\\/dashboard')
    expect(viteConfiguration).toContain('clientsClaim: true')
    expect(viteConfiguration).toContain('skipWaiting: true')
    expect(viteConfiguration).toContain("'brand/d-connect-icon.webp'")
  })

  it('keeps precache focused on the app shell while route chunks use runtime caching', () => {
    expect(viteConfiguration).toContain("'assets/index-*.js'")
    expect(viteConfiguration).toContain("cacheName: 'd-connect-route-assets'")
    expect(viteConfiguration).not.toContain('/storage/v1/object/public/')
  })

  it('generates the maskable icon with an opaque edge-to-edge background', async () => {
    expect(brandGenerator).toContain('const radius = maskable ? 0')
    const statistics = await sharp(resolve('public/icons/pwa-maskable-512.png')).ensureAlpha().stats()
    expect(statistics.channels[3].min).toBe(255)
  })
})

