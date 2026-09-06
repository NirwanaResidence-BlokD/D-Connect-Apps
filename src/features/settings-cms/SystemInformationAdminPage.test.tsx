import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SystemInformationAdminPage } from './SystemInformationAdminPage'
import type { SystemInformation, SystemInformationDataService } from './types'

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ can: () => true, isDemo: false }) }))

function fixture(initial: SystemInformation | null = { systemName: 'D-Connect', version: 'v1.0.0', lastUpdate: '2026-08-10', note: 'Built With Love', updatedAt: '2026-08-10T00:00:00Z' }) {
  let information = initial
  const service: SystemInformationDataService = {
    load: vi.fn(async () => information ? structuredClone(information) : null),
    save: vi.fn(async (value) => { information = structuredClone(value) }),
    remove: vi.fn(async () => { information = null }),
  }
  return service
}

describe('SystemInformationAdminPage', () => {
  it('updates and deletes public system information with confirmations', async () => {
    const service = fixture()
    render(<SystemInformationAdminPage service={service} />)
    expect(await screen.findByDisplayValue('v1.0.0')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Version *'), { target: { value: 'v1.1.0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
    let dialog = screen.getByRole('alertdialog', { name: 'Perbarui System Information?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan perubahan' }))
    await waitFor(() => expect(service.save).toHaveBeenCalledWith(expect.objectContaining({ version: 'v1.1.0' })))

    fireEvent.click(await screen.findByRole('button', { name: 'Hapus informasi' }))
    dialog = screen.getByRole('alertdialog', { name: 'Hapus System Information?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hapus informasi' }))
    await waitFor(() => expect(service.remove).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('System Information belum tersedia')).toBeInTheDocument()
  })
})
