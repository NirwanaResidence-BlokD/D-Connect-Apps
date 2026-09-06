import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Aspiration, AspirationsAdminService } from './types'
import { AspirationsAdminPage } from './AspirationsAdminPage'

const auth = vi.hoisted(() => ({ permissions: new Set<string>() }))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ can: (permission?: string) => !permission || auth.permissions.has(permission) }),
}))

const item: Aspiration = {
  id: 'aspiration-a',
  content: 'Mohon tambahkan lampu penerangan di dekat taman warga.',
  attachmentMediaId: null,
  reporterHouseNumber: 'D26',
  reporterName: 'Azriel Akbar Firmansyah',
  status: 'new',
  isPublic: true,
  officialResponse: null,
  respondedAt: null,
  voteScore: 4,
  upvotes: 5,
  downvotes: 1,
  createdAt: '2026-08-10T08:00:00Z',
  updatedAt: '2026-08-10T08:00:00Z',
}

function fixture() {
  const service: AspirationsAdminService = {
    list: vi.fn(async () => [item]),
    moderate: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
  }
  return service
}

describe('AspirationsAdminPage', () => {
  beforeEach(() => {
    auth.permissions = new Set(['aspiration.view', 'aspiration.manage', 'aspiration.hide', 'aspiration.delete'])
  })

  it('reviews status, visibility, and official response before publishing', async () => {
    const service = fixture()
    render(<AspirationsAdminPage service={service} />)
    expect((await screen.findAllByText(item.content)).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/D26/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Azriel Akbar Firmansyah').length).toBeGreaterThan(0)

    fireEvent.change(screen.getByDisplayValue('Baru'), { target: { value: 'completed' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.change(screen.getByPlaceholderText(/Tuliskan tindak lanjut/), { target: { value: 'Lampu akan dipasang hari Sabtu.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tinjau & publikasikan' }))

    const dialog = screen.getByRole('dialog', { name: 'Publikasikan perubahan aspirasi?' })
    expect(within(dialog).getByText('Disembunyikan')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, publikasikan' }))

    await waitFor(() => expect(service.moderate).toHaveBeenCalledWith('aspiration-a', {
      status: 'completed',
      isPublic: false,
      officialResponse: 'Lampu akan dipasang hari Sabtu.',
    }))
  })

  it('requires confirmation before moving an aspiration to Trash', async () => {
    const service = fixture()
    render(<AspirationsAdminPage service={service} />)
    await screen.findAllByText(item.content)
    fireEvent.click(screen.getByRole('button', { name: 'Hapus aspirasi' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Pindahkan aspirasi ke Trash?' })
    expect(service.softDelete).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, pindahkan ke Trash' }))
    await waitFor(() => expect(service.softDelete).toHaveBeenCalledWith('aspiration-a'))
  })

  it('contains modal focus, closes with Escape, and restores focus to its trigger', async () => {
    render(<AspirationsAdminPage service={fixture()} />)
    await screen.findAllByText(item.content)

    fireEvent.change(screen.getByDisplayValue('Baru'), { target: { value: 'completed' } })
    const trigger = screen.getByRole('button', { name: 'Tinjau & publikasikan' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Publikasikan perubahan aspirasi?' })
    const cancel = within(dialog).getByRole('button', { name: 'Batal' })
    const confirm = within(dialog).getByRole('button', { name: 'Ya, publikasikan' })
    expect(cancel).toHaveFocus()
    expect(document.body).toHaveStyle({ overflow: 'hidden' })

    confirm.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(cancel).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Publikasikan perubahan aspirasi?' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(document.body).not.toHaveStyle({ overflow: 'hidden' })
  })

  it('keeps view-only access read-only', async () => {
    auth.permissions = new Set(['aspiration.view'])
    render(<AspirationsAdminPage service={fixture()} />)
    await screen.findAllByText(item.content)
    expect(screen.getByDisplayValue('Baru')).toBeDisabled()
    expect(screen.getByRole('checkbox')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Hapus aspirasi' })).not.toBeInTheDocument()
    expect(screen.getByText(/Akses hanya lihat/)).toBeInTheDocument()
  })
})
