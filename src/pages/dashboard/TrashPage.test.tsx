import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AuditTrashService, TrashItem } from '../../features/audit-trash/types'
import { TrashPage } from './TrashPage'

const item: TrashItem = {
  tableName: 'announcements',
  module: 'announcements',
  entityId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  label: 'Jadwal kerja bakti',
  deletedAt: '2026-08-10T08:00:00Z',
  deletedBy: 'user-a',
  deletedByName: 'Superadmin',
  deletedByEmail: 'admin@example.test',
}

function fixture() {
  const service: AuditTrashService = {
    listAudit: vi.fn(async () => []),
    listTrash: vi.fn(async () => [item]),
    restoreTrash: vi.fn(async () => undefined),
    permanentlyDeleteTrash: vi.fn(async () => undefined),
  }
  return service
}

describe('TrashPage', () => {
  it('requires confirmation before restoring a soft-deleted record', async () => {
    const service = fixture()
    render(<TrashPage service={service} />)
    expect(await screen.findByText('Jadwal kerja bakti')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pulihkan' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Pulihkan data ini?' })
    expect(service.restoreTrash).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, pulihkan data' }))
    await waitFor(() => expect(service.restoreTrash).toHaveBeenCalledWith('announcements', item.entityId))
  })

  it('filters Trash by module and requires an explicit phrase before permanent deletion', async () => {
    const service = fixture()
    render(<TrashPage service={service} />)
    await screen.findByText('Jadwal kerja bakti')
    expect(screen.getByRole('option', { name: 'Data Warga' })).toHaveValue('residents')
    expect(screen.getByRole('option', { name: 'Pengumuman' })).toHaveValue('announcements')
    fireEvent.change(screen.getByLabelText('Filter modul Trash'), { target: { value: 'announcements' } })
    await waitFor(() => expect(service.listTrash).toHaveBeenLastCalledWith('announcements'))

    fireEvent.click(screen.getByRole('button', { name: 'Hapus permanen Jadwal kerja bakti' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Hapus permanen data ini?' })
    const confirmButton = within(dialog).getByRole('button', { name: 'Ya, hapus permanen' })
    expect(confirmButton).toBeDisabled()
    expect(service.permanentlyDeleteTrash).not.toHaveBeenCalled()

    fireEvent.change(within(dialog).getByLabelText(/Ketik HAPUS PERMANEN/), { target: { value: 'HAPUS PERMANEN' } })
    expect(confirmButton).toBeEnabled()
    fireEvent.click(confirmButton)

    await waitFor(() => expect(service.permanentlyDeleteTrash).toHaveBeenCalledWith('announcements', item.entityId, 'HAPUS PERMANEN'))
  })

  it('moves focus into restore confirmation and restores it after Escape', async () => {
    const service = fixture()
    render(<TrashPage service={service} />)
    const trigger = await screen.findByRole('button', { name: 'Pulihkan' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('alertdialog', { name: 'Pulihkan data ini?' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('alertdialog', { name: 'Pulihkan data ini?' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(service.restoreTrash).not.toHaveBeenCalled()
  })

  it('keeps the permanent-delete dialog open when cleanup fails', async () => {
    const service = fixture()
    vi.mocked(service.permanentlyDeleteTrash).mockRejectedValueOnce(new Error('Storage cleanup gagal.'))
    render(<TrashPage service={service} />)
    await screen.findByText('Jadwal kerja bakti')

    fireEvent.click(screen.getByRole('button', { name: 'Hapus permanen Jadwal kerja bakti' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Hapus permanen data ini?' })
    fireEvent.change(within(dialog).getByLabelText(/Ketik HAPUS PERMANEN/), { target: { value: 'HAPUS PERMANEN' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, hapus permanen' }))

    const visibleError = await within(screen.getByRole('alertdialog', { name: 'Hapus permanen data ini?' })).findByRole('alert')
    expect(visibleError).toHaveTextContent('Storage cleanup gagal.')
    expect(screen.getByRole('alertdialog', { name: 'Hapus permanen data ini?' })).toBeInTheDocument()
  })
})
