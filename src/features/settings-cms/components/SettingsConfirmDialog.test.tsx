import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { SettingsConfirmDialog } from './SettingsConfirmDialog'

function Harness({ onConfirm = vi.fn() }: { onConfirm?: () => void }) {
  const [open, setOpen] = useState(false)
  return <div>
    <button onClick={() => setOpen(true)} type="button">Buka konfirmasi</button>
    <main data-testid="settings-background">Pengaturan</main>
    {open ? <SettingsConfirmDialog
      confirmLabel="Simpan"
      description="Pengaturan akan diterapkan."
      onCancel={() => setOpen(false)}
      onConfirm={onConfirm}
      saving={false}
      title="Simpan pengaturan?"
    /> : null}
  </div>
}

describe('SettingsConfirmDialog', () => {
  it('isolates the background, focuses cancel, closes with Escape, and restores focus', () => {
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Buka konfirmasi' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('alertdialog', { name: 'Simpan pengaturan?' })
    expect(screen.getByRole('button', { name: 'Batal' })).toHaveFocus()
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    expect(screen.getByTestId('settings-background')).toHaveAttribute('inert')
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(screen.getByTestId('settings-background')).not.toHaveAttribute('inert')
  })
})
