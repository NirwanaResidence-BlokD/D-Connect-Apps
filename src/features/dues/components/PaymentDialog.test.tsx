import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PaymentDialog } from './PaymentDialog'
import type { DuesCategory, DuesHouseRow, DuesSnapshot } from '../types'

const category: DuesCategory = {
  id: 'cash',
  type: 'monthly_cash',
  name: 'Kas Bulanan',
  defaultAmount: 30000,
  activeFrom: '2026-08-01',
  isActive: true,
}

const row: DuesHouseRow = {
  house: { id: 'house-26', houseNumber: 'D26', status: 'occupied', participatesWasteFee: true },
  expectedAmount: 30000,
  payment: null,
  arrearsMonths: 1,
  arrearsAmount: 30000,
}

const snapshot: DuesSnapshot = {
  categories: [category],
  rates: [],
  houses: [row.house],
  contacts: [],
  payments: [],
}

describe('PaymentDialog', () => {
  it('requires a review confirmation before recording payment', async () => {
    const onSubmit = vi.fn(async () => true)
    render(<PaymentDialog
      category={category}
      onClose={vi.fn()}
      onSubmit={onSubmit}
      row={row}
      saving={false}
      selectedPeriod="2026-08-01"
      snapshot={snapshot}
    />)

    fireEvent.click(screen.getByRole('button', { name: 'Tinjau pembayaran' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Tandai D26 lunas?' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Ya, simpan pembayaran' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      houseId: 'house-26',
      categoryId: 'cash',
      periods: ['2026-08-01'],
      paymentMethod: 'cash',
    })))
  })
})
