import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DashboardHomePage } from './DashboardHomePage'

const auth = vi.hoisted(() => ({ permissions: new Set<string>(['agenda.view', 'agenda.create', 'dues.manage', 'funds.update', 'announcements.manage', 'gallery.manage']) }))
vi.mock('../../features/auth/AuthProvider', () => ({ useAuth: () => ({ can: (permission?: string) => !permission || auth.permissions.has(permission), isDemo: false, isSuperadmin: false, user: { email: 'pengurus@example.test' }, roles: [{ name: 'Sekretaris' }] }) }))

vi.mock('../../features/dashboard-live/dashboardLiveService', () => ({
  dashboardDemoService: {},
  dashboardLiveService: {
    overview: vi.fn(async () => ({
      residents: { totalHouses: 40, occupiedHouses: 37 },
      dues: { paidHouses: 32, totalAmount: 960000, period: '2026-08-01' },
      funds: { activeActivities: 2, balance: 4850000 },
      nextAgenda: { id: 'agenda-a', referenceCode: 'NRBD-RAPAT-12-08-2026', title: 'Rapat Warga', slug: 'rapat-warga', location: 'Pos Warga', startAt: '2026-08-12T12:00:00Z', endAt: '2026-08-12T14:00:00Z' },
      newAspirations: 7,
      activeAnnouncements: 3,
      recentActivity: [{ id: 1, action: 'update', module: 'agenda', entityId: 'agenda-a', actorDisplayName: 'Sekretaris', actorEmail: null, createdAt: '2026-08-10T00:00:00Z' }],
    })),
  },
}))

describe('DashboardHomePage', () => {
  beforeEach(() => {
    auth.permissions = new Set(['agenda.view', 'agenda.create', 'dues.manage', 'funds.update', 'announcements.manage', 'gallery.manage'])
  })

  it('renders live overview data, permission-aware actions, activity, and nearest agenda', async () => {
    render(<MemoryRouter><DashboardHomePage /></MemoryRouter>)
    expect(await screen.findByText('Rapat Warga')).toBeInTheDocument()
    expect(screen.getByText('Kas bulan ini')).toBeInTheDocument()
    expect(screen.getByText('32 rumah membayar kas')).toBeInTheDocument()
    expect(screen.getByText(/4\.850\.000/)).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()
    expect(screen.getByText(/memperbarui Agenda/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Buat Pengumuman/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Lihat semua' })).not.toBeInTheDocument()
  })

  it.each(['minutes.view', 'minutes.manage'])('shows the nearest agenda for %s-only staff', async (permission) => {
    auth.permissions = new Set([permission])

    render(<MemoryRouter><DashboardHomePage /></MemoryRouter>)

    expect(await screen.findByText('Rapat Warga')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Kelola agenda/ })).toHaveAttribute('href', '/dashboard/agenda')
  })
})
