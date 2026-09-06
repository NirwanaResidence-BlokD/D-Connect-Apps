import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Aspiration, PublicAspirationsService } from '../../features/aspirations/types'
import { AspirationsPage } from './AspirationsPage'

vi.mock('../../lib/supabase', () => ({ supabase: null }))

const item: Aspiration = {
  id: 'aspiration-a',
  content: 'Mohon tambahkan lampu penerangan di dekat taman warga.',
  attachmentMediaId: null,
  reporterHouseNumber: 'D26',
  reporterName: 'Azriel Akbar Firmansyah',
  status: 'new',
  isPublic: true,
  officialResponse: 'Akan masuk pembahasan rapat pekan ini.',
  respondedAt: '2026-08-10T09:00:00Z',
  voteScore: 4,
  upvotes: 5,
  downvotes: 1,
  createdAt: '2026-08-10T08:00:00Z',
  updatedAt: '2026-08-10T09:00:00Z',
}

function fixture() {
  const service: PublicAspirationsService = {
    list: vi.fn(async () => [item]),
    submit: vi.fn(async () => 'aspiration-b'),
    vote: vi.fn(async () => 5),
  }
  return service
}

describe('AspirationsPage', () => {
  it('loads live aspirations, filters, and records a best-effort device vote', async () => {
    const service = fixture()
    render(<AspirationsPage service={service} />)

    expect(await screen.findByText(item.content)).toBeInTheDocument()
    expect(screen.getByText('Tanggapan Pengurus')).toBeInTheDocument()
    expect(screen.getByText('D26')).toBeInTheDocument()
    expect(screen.queryByText(item.reporterName ?? '')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Urutkan aspirasi'), { target: { value: 'popular' } })
    await waitFor(() => expect(service.list).toHaveBeenLastCalledWith('popular', 'all'))

    fireEvent.click(screen.getByRole('button', { name: 'Dukung aspirasi' }))
    await waitFor(() => expect(service.vote).toHaveBeenCalledWith(expect.objectContaining({ aspirationId: 'aspiration-a', vote: 1 })))
    expect(await screen.findByText('5')).toBeInTheDocument()
  })

  it('submits a house-linked aspiration and exposes the optional optimized attachment input', async () => {
    const service = fixture()
    render(<AspirationsPage service={service} />)
    await screen.findByText(item.content)

    expect(screen.getByLabelText('Tambah foto')).toBeEnabled()
    fireEvent.change(screen.getByLabelText('Nomor rumah pelapor'), { target: { value: 'D26' } })
    fireEvent.change(screen.getByPlaceholderText(/Ceritakan usulan/), { target: { value: 'Mohon dibuat jadwal kerja bakti bulanan.' } })
    fireEvent.click(screen.getByRole('button', { name: /Kirim/ }))

    await waitFor(() => expect(service.submit).toHaveBeenCalledWith(expect.objectContaining({
      content: 'Mohon dibuat jadwal kerja bakti bulanan.',
      houseNumber: 'D26',
      honeypot: '',
    })))
    expect(screen.getByPlaceholderText(/Ceritakan usulan/)).toHaveValue('')
  })

  it('requires a house number before sending an aspiration', async () => {
    const service = fixture()
    render(<AspirationsPage service={service} />)
    await screen.findByText(item.content)
    fireEvent.change(screen.getByPlaceholderText(/Ceritakan usulan/), { target: { value: 'Mohon dibuat jadwal kerja bakti bulanan.' } })
    fireEvent.click(screen.getByRole('button', { name: /Kirim/ }))
    await waitFor(() => expect(service.submit).not.toHaveBeenCalled())
  })
})
