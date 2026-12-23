import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { PublicPageBoundary } from './PublicPageBoundary'

function BrokenPage(): never {
  throw new TypeError('Failed to fetch dynamically imported module')
}

it('offers a manual retry when the stale chunk already triggered a reload', () => {
  const key = 'dconnect:last-page-reload'
  const last = String(Date.now() - 1000)
  sessionStorage.setItem(key, last)
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    render(<PublicPageBoundary><BrokenPage /></PublicPageBoundary>)
    expect(screen.getByRole('button', { name: 'Muat ulang' })).toBeEnabled()
    expect(sessionStorage.getItem(key)).toBe(last)
  } finally {
    sessionStorage.removeItem(key)
    log.mockRestore()
  }
})
