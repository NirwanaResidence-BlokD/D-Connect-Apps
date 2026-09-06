import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { DashboardLiveService } from './types'
import { DashboardGlobalTools } from './DashboardGlobalTools'

function Location() { return <span data-testid="location">{useLocation().pathname}</span> }

function fixture(): DashboardLiveService {
  return {
    overview: vi.fn(async () => ({ residents: null, dues: null, funds: null, nextAgenda: null, newAspirations: null, activeAnnouncements: null, recentActivity: [] })),
    search: vi.fn(async () => [{ module: 'agenda', entityId: 'agenda-a', title: 'Rapat Warga', subtitle: 'NRBD-RAPAT', path: '/dashboard/agenda', occurredAt: '2026-08-10T00:00:00Z' }]),
    notifications: vi.fn(async () => [{ id: 'aspiration:a', module: 'aspirations', title: 'Aspirasi baru', message: 'Lampu taman perlu diperbaiki', path: '/dashboard/aspirasi', createdAt: '2026-08-10T00:00:00Z' }]),
  }
}

describe('DashboardGlobalTools', () => {
  it('searches only through the permission-aware service and navigates to a result', async () => {
    const service = fixture()
    render(<MemoryRouter initialEntries={['/dashboard']}><DashboardGlobalTools service={service} /><Location /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Pencarian global dashboard'), { target: { value: 'rapat' } })
    expect(await screen.findByText('Rapat Warga')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Rapat Warga'))
    expect(screen.getByTestId('location')).toHaveTextContent('/dashboard/agenda')
  })

  it('loads role-aware notifications and opens their destination', async () => {
    const service = fixture()
    render(<MemoryRouter initialEntries={['/dashboard']}><DashboardGlobalTools service={service} /><Location /></MemoryRouter>)
    await waitFor(() => expect(service.notifications).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: 'Notifikasi' }))
    expect(await screen.findByText('Lampu taman perlu diperbaiki')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Lampu taman perlu diperbaiki'))
    expect(screen.getByTestId('location')).toHaveTextContent('/dashboard/aspirasi')
  })
})
