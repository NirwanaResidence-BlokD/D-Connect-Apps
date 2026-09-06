import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ActivityDialog } from './ActivityDialog'

vi.mock('../../media/MediaPickerDialog', () => ({
  MediaPickerDialog: ({
    bucket,
    onSelect,
    sourceModule,
    title,
  }: {
    bucket: string
    onSelect: (media: { id: string }) => void
    sourceModule: string
    title: string
  }) => (
    <section aria-label={title} role="dialog">
      <span>{sourceModule}:{bucket}</span>
      <button onClick={() => onSelect({ id: 'qris-kegiatan-1' })} type="button">Gunakan QRIS kegiatan</button>
    </section>
  ),
}))

describe('ActivityDialog payment override', () => {
  it('moves focus into the dialog and closes from Escape', () => {
    const onClose = vi.fn()
    render(<ActivityDialog activity={null} onClose={onClose} onSubmit={vi.fn()} saving={false} />)

    expect(screen.getByRole('button', { name: 'Tutup form kegiatan' })).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('saves a QRIS selected from the public funds media library', async () => {
    const onClose = vi.fn()
    const onSubmit = vi.fn(async () => true)
    render(<ActivityDialog activity={null} onClose={onClose} onSubmit={onSubmit} saving={false} />)

    fireEvent.change(screen.getByLabelText('Nama kegiatan *'), { target: { value: 'Renovasi Pos Warga' } })
    fireEvent.click(screen.getByRole('button', { name: 'Pilih QRIS dari Media Library' }))

    expect(screen.getByRole('dialog', { name: 'Pilih QRIS kegiatan' })).toHaveTextContent('funds:dconnect-public')
    fireEvent.click(screen.getByRole('button', { name: 'Gunakan QRIS kegiatan' }))
    expect(screen.getByRole('button', { name: 'Ganti QRIS kegiatan' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Tinjau kegiatan' }))
    expect(screen.getByText('QRIS override aktif')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Buat kegiatan' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      paymentConfigOverride: { qris_media_id: 'qris-kegiatan-1' },
    }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('supports explicitly turning off the deadline', async () => {
    const onClose = vi.fn()
    const onSubmit = vi.fn(async () => true)
    render(<ActivityDialog activity={null} onClose={onClose} onSubmit={onSubmit} saving={false} />)

    fireEvent.change(screen.getByLabelText('Nama kegiatan *'), { target: { value: 'Kegiatan Tanpa Batas' } })
    const toggle = screen.getByRole('checkbox', { name: 'Tanpa batas waktu' })
    const deadlineInput = screen.getByLabelText('Tanggal batas waktu')

    expect(toggle).toBeChecked()
    expect(deadlineInput).toBeDisabled()
    fireEvent.click(toggle)
    expect(deadlineInput).not.toBeDisabled()
    fireEvent.change(deadlineInput, { target: { value: '2026-09-30' } })
    fireEvent.click(toggle)
    expect(deadlineInput).toBeDisabled()
    expect(deadlineInput).toHaveValue('')

    fireEvent.click(screen.getByRole('button', { name: 'Tinjau kegiatan' }))
    expect(screen.getByText('Tanpa batas waktu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Buat kegiatan' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ deadline: null })))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
