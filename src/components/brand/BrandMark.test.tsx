import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BrandMark } from './BrandMark'

describe('BrandMark', () => {
  it('shows the complete D-Connect identity by default', () => {
    render(<BrandMark />)
    expect(screen.getByText('D-Connect')).toBeInTheDocument()
    expect(screen.getByText('Blok D Nirwana Residence')).toBeInTheDocument()
  })

  it('supports an icon-only compact state', () => {
    render(<BrandMark compact />)
    expect(screen.queryByText('D-Connect')).not.toBeInTheDocument()
  })
})
