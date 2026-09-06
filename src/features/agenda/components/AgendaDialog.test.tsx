import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { AgendaDialog } from './AgendaDialog'

function AgendaDialogHarness() {
  const [open, setOpen] = useState(false)
  return <div>
    <button onClick={() => setOpen(true)} type="button">Buka agenda</button>
    <main data-testid="agenda-background"><a href="/dashboard">Dashboard</a></main>
    {open ? <AgendaDialog agenda={null} onClose={() => setOpen(false)} onSubmit={async () => true} saving={false} /> : null}
  </div>
}

describe('AgendaDialog recurrence', () => {
  it('requires an end date and submits a complete weekly recurrence', async () => {
    const onClose = vi.fn()
    const onSubmit = vi.fn(async () => true)
    render(<AgendaDialog agenda={null} onClose={onClose} onSubmit={onSubmit} saving={false} />)

    fireEvent.change(screen.getByLabelText('Judul agenda *'), { target: { value: 'Rapat Kebersihan Blok' } })
    fireEvent.change(screen.getByLabelText('Lokasi *'), { target: { value: 'Balai Warga' } })
    fireEvent.change(screen.getByLabelText('Penanggung jawab *'), { target: { value: 'Koordinator Lingkungan' } })
    fireEvent.change(screen.getByLabelText('Mulai *'), { target: { value: '2026-08-20T19:00' } })
    fireEvent.change(screen.getByLabelText('Selesai *'), { target: { value: '2026-08-20T21:00' } })
    fireEvent.click(screen.getByLabelText('Aktifkan konfigurasi berulang'))

    expect(screen.getByText(/setiap kejadian sebagai agenda nyata/i)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Frekuensi'), { target: { value: 'weekly' } })
    fireEvent.change(screen.getByLabelText('Setiap'), { target: { value: '2' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Tinjau agenda' }).closest('form')!)

    expect(screen.getByRole('alert')).toHaveTextContent('Agenda berulang membutuhkan tanggal akhir')

    fireEvent.change(screen.getByLabelText('Sampai *'), { target: { value: '2026-09-30' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Tinjau agenda' }).closest('form')!)
    expect(screen.getByText('Berulang setiap 2 minggu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Buat agenda' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      recurrence: { frequency: 'weekly', interval: 2, until: '2026-09-30' },
    }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('contains focus, closes with Escape, restores focus, and isolates the background', () => {
    document.body.style.overflow = 'auto'
    render(<AgendaDialogHarness />)
    const trigger = screen.getByRole('button', { name: 'Buka agenda' })
    trigger.focus()
    fireEvent.click(trigger)

    const firstField = screen.getByLabelText('Kategori *')
    const firstButton = screen.getByRole('button', { name: 'Tutup form agenda' })
    const lastButton = screen.getByRole('button', { name: 'Tinjau agenda' })
    expect(firstField).toHaveFocus()
    expect(document.body).toHaveStyle({ overflow: 'hidden' })
    expect(screen.getByTestId('agenda-background')).toHaveAttribute('inert')
    expect(screen.getByTestId('agenda-background')).toHaveAttribute('aria-hidden', 'true')

    lastButton.focus()
    fireEvent.keyDown(lastButton, { key: 'Tab' })
    expect(firstButton).toHaveFocus()

    fireEvent.keyDown(firstButton, { key: 'Tab', shiftKey: true })
    expect(lastButton).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(document.body).toHaveStyle({ overflow: 'auto' })
    expect(screen.getByTestId('agenda-background')).not.toHaveAttribute('inert')
    expect(screen.getByTestId('agenda-background')).not.toHaveAttribute('aria-hidden')
    document.body.style.overflow = ''
  })
})
