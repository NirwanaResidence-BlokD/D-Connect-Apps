import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MediaPickerDialog } from './MediaPickerDialog'
import type { MediaService } from './types'

const service: MediaService = {
  loadLibrary: vi.fn(async () => []),
  uploadFiles: vi.fn(async () => []),
  updateMetadata: vi.fn(),
  softDelete: vi.fn(),
  resolveUrls: vi.fn(),
  resolveManyUrls: vi.fn(),
}

function Harness() {
  const [open, setOpen] = useState(false)
  return <div>
    <button onClick={() => setOpen(true)} type="button">Pilih media</button>
    <main data-testid="picker-background">Editor konten</main>
    {open ? <MediaPickerDialog
      onClose={() => setOpen(false)}
      onSelect={vi.fn()}
      selectedId={null}
      service={service}
      sourceModule="homepage"
      title="Pilih hero"
    /> : null}
  </div>
}

describe('MediaPickerDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(service.loadLibrary).mockResolvedValue([])
    vi.mocked(service.uploadFiles).mockResolvedValue([])
  })

  it('contains focus, closes with Escape, and restores focus to its trigger', () => {
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Pilih media' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Pilih hero' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    expect(screen.getByTestId('picker-background')).toHaveAttribute('inert')
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog', { name: 'Pilih hero' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(screen.getByTestId('picker-background')).not.toHaveAttribute('inert')
  })

  it('reviews selected files before starting an upload', async () => {
    const onSelect = vi.fn()
    const { container } = render(<MediaPickerDialog
      onClose={vi.fn()}
      onSelect={onSelect}
      selectedId={null}
      service={service}
      sourceModule="gallery"
      title="Pilih foto album"
    />)
    await screen.findByText('Belum ada media untuk modul ini')

    const file = new File(['foto'], 'kegiatan-warga.jpg', { type: 'image/jpeg' })
    const fileInput = container.querySelector('input[type="file"]')!
    fireEvent.change(fileInput, { target: { files: [file] } })

    const confirmation = screen.getByRole('alertdialog', { name: 'Unggah 1 media?' })
    expect(service.uploadFiles).not.toHaveBeenCalled()
    expect(within(confirmation).getByText('kegiatan-warga.jpg')).toBeInTheDocument()
    expect(within(confirmation).getByText('gallery')).toBeInTheDocument()
    expect(within(confirmation).getByText('Terkontrol')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('alertdialog', { name: 'Unggah 1 media?' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Pilih foto album' })).toBeInTheDocument()
    expect(service.uploadFiles).not.toHaveBeenCalled()

    fireEvent.change(fileInput, { target: { files: [file] } })
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Unggah 1 media?' })).getByRole('button', { name: 'Ya, unggah' }))

    await waitFor(() => expect(service.uploadFiles).toHaveBeenCalledWith(
      [file],
      { sourceModule: 'gallery', bucket: 'dconnect-public', isPublic: false },
      expect.any(Function),
    ))
    expect(onSelect).not.toHaveBeenCalled()
  })
})
