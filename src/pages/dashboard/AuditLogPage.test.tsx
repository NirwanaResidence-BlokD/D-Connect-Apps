import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AuditEntry, AuditTrashService } from '../../features/audit-trash/types'
import { AuditLogPage } from './AuditLogPage'

const entry: AuditEntry = {
  id: 42,
  actorUserId: 'user-a',
  actorDisplayName: 'Superadmin',
  actorEmail: 'admin@example.test',
  action: 'update',
  module: 'agenda',
  entityId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  beforeData: { title: 'Agenda Lama' },
  afterData: { title: 'Agenda Baru' },
  createdAt: '2026-08-10T08:00:00Z',
}

function fixture() {
  const service: AuditTrashService = {
    listAudit: vi.fn(async () => [entry]),
    listTrash: vi.fn(async () => []),
    restoreTrash: vi.fn(async () => undefined),
    permanentlyDeleteTrash: vi.fn(async () => undefined),
  }
  return service
}

describe('AuditLogPage', () => {
  it('loads permission-safe audit rows and reveals before/after detail', async () => {
    const service = fixture()
    render(<AuditLogPage service={service} />)
    expect(await screen.findByText('admin@example.test')).toBeInTheDocument()
    const trigger = screen.getByRole('button', { name: 'Lihat detail audit 42' })
    trigger.focus()
    fireEvent.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Agenda' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    expect(within(dialog).getByText(/Agenda Lama/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Agenda Baru/)).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Agenda' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('applies module and search filters from the toolbar', async () => {
    const service = fixture()
    render(<AuditLogPage service={service} />)
    await screen.findByText('admin@example.test')
    fireEvent.change(screen.getByLabelText('Filter modul Audit Log'), { target: { value: 'agenda' } })
    await waitFor(() => expect(service.listAudit).toHaveBeenLastCalledWith(expect.objectContaining({ module: 'agenda' })))
    fireEvent.change(screen.getByLabelText('Cari Audit Log'), { target: { value: 'Superadmin' } })
    fireEvent.click(screen.getByRole('button', { name: 'Terapkan' }))
    await waitFor(() => expect(service.listAudit).toHaveBeenLastCalledWith(expect.objectContaining({ module: 'agenda', search: 'Superadmin' })))
  })

  it('uses lowercase database actions in the filter contract', async () => {
    const service = fixture()
    render(<AuditLogPage service={service} />)
    await screen.findByText('admin@example.test')

    fireEvent.change(screen.getByLabelText('Filter aksi Audit Log'), { target: { value: 'soft_delete' } })

    await waitFor(() => expect(service.listAudit).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'soft_delete' })))
  })

  it('uses the grouped access module contract for user and role audit rows', async () => {
    const service = fixture()
    render(<AuditLogPage service={service} />)
    await screen.findByText('admin@example.test')

    fireEvent.change(screen.getByLabelText('Filter modul Audit Log'), { target: { value: 'access' } })

    await waitFor(() => expect(service.listAudit).toHaveBeenLastCalledWith(expect.objectContaining({ module: 'access' })))
    expect(screen.getByRole('option', { name: 'Akun & Peran' })).toHaveValue('access')
  })

  it('uses the singular aspiration audit module written by database triggers', async () => {
    const service = fixture()
    render(<AuditLogPage service={service} />)
    await screen.findByText('admin@example.test')

    fireEvent.change(screen.getByLabelText('Filter modul Audit Log'), { target: { value: 'aspiration' } })

    await waitFor(() => expect(service.listAudit).toHaveBeenLastCalledWith(expect.objectContaining({ module: 'aspiration' })))
    expect(screen.getByRole('option', { name: 'Aspirasi' })).toHaveValue('aspiration')
  })
})
