import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { FundActivity } from '../types'
import { TransferDialog } from './TransferDialog'

const activity: FundActivity = {
  id: 'activity-a',
  kind: 'activity',
  title: 'Kegiatan A',
  slug: 'kegiatan-a',
  description: '',
  targetAmount: null,
  deadline: null,
  paymentConfigOverride: null,
  isPublic: true,
  createdAt: '2026-08-01T00:00:00Z',
  updatedAt: '2026-08-01T00:00:00Z',
  totalIncome: 500_000,
  totalExpense: 0,
  balance: 500_000,
}

describe('TransferDialog', () => {
  it('moves the balance of a single activity to Kas Umum Publik explicitly', async () => {
    const onSubmit = vi.fn(async () => true)
    render(<TransferDialog activities={[activity]} onClose={vi.fn()} onSubmit={onSubmit} saving={false} />)

    const dialog = screen.getByRole('dialog', { name: 'Pindahkan saldo kegiatan' })
    expect(within(dialog).getByLabelText('Tujuan saldo *')).toHaveValue('general_public')
    expect(within(dialog).getByText(/selalu tampil transparan kepada publik/i)).toBeInTheDocument()

    fireEvent.change(within(dialog).getByLabelText('Nominal *'), { target: { value: '125000' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tinjau transfer' }))

    expect(screen.getByRole('heading', { name: 'Konfirmasi pemindahan saldo' })).toBeInTheDocument()
    expect(within(dialog).getAllByText('Kas Umum Publik').length).toBeGreaterThan(0)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, pindahkan saldo' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      sourceActivityId: 'activity-a',
      destination: { kind: 'general_public' },
      amount: 125_000,
    })))
  })
})
