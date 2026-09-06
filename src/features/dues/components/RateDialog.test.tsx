import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RateDialog } from './RateDialog'
import type { DuesCategory } from '../types'

const category: DuesCategory = {
  id: 'cash',
  type: 'monthly_cash',
  name: 'Kas Bulanan',
  defaultAmount: 30000,
  activeFrom: '2026-08-01',
  isActive: true,
}

describe('RateDialog', () => {
  it('requires confirmation before applying a period rate', async () => {
    const onSubmit = vi.fn(async () => true)
    render(<RateDialog
      category={category}
      onClose={vi.fn()}
      onSubmit={onSubmit}
      period="2026-08-01"
      rates={[]}
      saving={false}
    />)

    fireEvent.click(screen.getByRole('button', { name: 'Tinjau nominal' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Terapkan nominal baru?' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Ya, terapkan nominal' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      categoryId: 'cash',
      period: '2026-08-01',
      amount: 30000,
    }))
  })
})
