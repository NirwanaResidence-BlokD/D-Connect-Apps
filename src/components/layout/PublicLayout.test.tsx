import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PublicLayout } from './PublicLayout'

vi.mock('../../features/settings-cms/public/PublicBrandMark', () => ({
  LivePublicBrandMark: () => <span>D-Connect</span>,
}))

vi.mock('../../features/settings-cms/public/PublicSiteFooter', () => ({
  LivePublicSiteFooter: () => <footer>Footer</footer>,
}))

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<div>Beranda warga</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('PublicLayout', () => {
  it('contains mobile menu focus and restores it after Escape', () => {
    const { container } = renderLayout()
    const trigger = screen.getByRole('button', { name: 'Buka menu' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Menu navigasi' })
    const close = within(dialog).getByRole('button', { name: 'Tutup menu' })
    const login = within(dialog).getByRole('link', { name: 'Masuk ke Dashboard' })
    expect(close).toHaveFocus()
    expect(document.body).toHaveStyle({ overflow: 'hidden' })
    expect(container.querySelector('.public-header')).toHaveAttribute('inert')

    login.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(close).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Menu navigasi' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(document.body).not.toHaveStyle({ overflow: 'hidden' })
    expect(container.querySelector('.public-header')).not.toHaveAttribute('inert')
  })
})
