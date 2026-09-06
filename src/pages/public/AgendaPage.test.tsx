import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  PublicAgenda,
  PublicAgendaMinutes,
  PublicAttendanceSummary,
  RelatedPublicGallery,
} from '../../features/agenda/publicAgendaService'
import { AgendaPage } from './AgendaPage'

const hookState = vi.hoisted(() => ({
  agendas: [] as PublicAgenda[],
  agenda: null as PublicAgenda | null,
  minutes: null as PublicAgendaMinutes | null,
  attendance: null as PublicAttendanceSummary | null,
  gallery: null as RelatedPublicGallery | null,
  status: 'ready' as 'loading' | 'ready' | 'error',
  error: null as string | null,
  reload: vi.fn(),
  checkinStatus: 'idle' as 'idle' | 'submitting' | 'success' | 'error',
  checkinMessage: null as string | null,
  submitCheckin: vi.fn(),
}))

vi.mock('../../features/agenda/usePublicAgenda', () => ({
  usePublicAgenda: () => hookState,
}))

function agenda(index: number, overrides: Partial<PublicAgenda> = {}): PublicAgenda {
  return {
    id: `agenda-${index}`,
    referenceCode: `NRBD-AGENDA-${String(index).padStart(2, '0')}-08-2026`,
    title: `Agenda Warga ${index}`,
    slug: `agenda-warga-${index}`,
    description: `Keterangan agenda warga ${index}.`,
    location: 'Pos Warga Blok D',
    startAt: '2026-08-10T06:00:00Z',
    endAt: '2026-08-10T07:00:00Z',
    status: 'upcoming',
    createdAt: '2026-08-01T08:00:00Z',
    updatedAt: '2026-08-10T04:00:00Z',
    ...overrides,
  }
}

function renderAgenda(path = '/agenda') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/agenda/arsip" element={<AgendaPage archive />} />
        <Route path="/agenda/:slug" element={<AgendaPage detail />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('public AgendaPage', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-10T05:00:00Z'))
    hookState.agendas = []
    hookState.agenda = null
    hookState.minutes = null
    hookState.attendance = null
    hookState.gallery = null
    hookState.status = 'ready'
    hookState.error = null
    hookState.reload.mockReset()
    hookState.checkinStatus = 'idle'
    hookState.checkinMessage = null
    hookState.submitCheckin.mockReset().mockResolvedValue(true)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows only upcoming and ongoing agendas on the active list with a live countdown', () => {
    hookState.agendas = [
      agenda(1),
      agenda(2, {
        startAt: '2026-08-10T04:00:00Z',
        endAt: '2026-08-10T05:30:00Z',
        status: 'ongoing',
      }),
      agenda(3, {
        startAt: '2026-08-09T04:00:00Z',
        endAt: '2026-08-09T05:00:00Z',
        status: 'completed',
      }),
    ]
    renderAgenda()

    expect(screen.getByRole('heading', { name: 'Agenda Warga 1' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Agenda Warga 2' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Agenda Warga 3' })).not.toBeInTheDocument()
    expect(screen.getByText('Dimulai dalam 1 jam 0 menit')).toBeInTheDocument()
    expect(screen.getByText('Berakhir dalam 30 menit 0 detik')).toBeInTheDocument()

    act(() => vi.advanceTimersByTime(1_000))
    expect(screen.getByText('Berakhir dalam 29 menit 59 detik')).toBeInTheDocument()
  })

  it('shows only completed agendas in reverse chronological order on the archive page', () => {
    hookState.agendas = [
      agenda(1),
      agenda(2, { startAt: '2026-08-09T05:00:00Z', endAt: '2026-08-09T06:00:00Z' }),
      agenda(3, { startAt: '2026-08-08T05:00:00Z', endAt: '2026-08-08T06:00:00Z' }),
    ]
    renderAgenda('/agenda/arsip')

    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    expect(headings).toEqual(['Agenda Warga 2', 'Agenda Warga 3'])
    expect(screen.queryByRole('heading', { name: 'Agenda Warga 1' })).not.toBeInTheDocument()
  })

  it('renders public detail data, aggregate attendance, gallery, and WhatsApp share without private attendance data', () => {
    hookState.agenda = agenda(1)
    hookState.minutes = {
      id: 'minutes-1',
      agendaId: 'agenda-1',
      content: 'Keputusan rapat: kerja bakti dimulai pukul 07.00.',
      updatedAt: '2026-08-10T04:30:00Z',
    }
    hookState.attendance = {
      agendaId: 'agenda-1',
      trackedHouses: 20,
      presentHouses: 16,
      excusedHouses: 2,
      absentHouses: 2,
      attendancePercentage: 80,
    }
    hookState.gallery = {
      id: 'gallery-1',
      agendaId: 'agenda-1',
      title: 'Dokumentasi Agenda Warga 1',
      slug: 'dokumentasi-agenda-1',
      description: 'Foto kegiatan yang telah dipublikasikan.',
      photoCount: 12,
      publishedAt: '2026-08-10T08:00:00Z',
    }
    renderAgenda('/agenda/agenda-warga-1')

    expect(screen.getByText(hookState.minutes.content)).toBeInTheDocument()
    expect(screen.getByText('80%')).toBeInTheDocument()
    expect(screen.getByText('16')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Lihat 12 foto/ })).toHaveAttribute('href', '/galeri/dokumentasi-agenda-1')
    expect(screen.getByRole('link', { name: /Bagikan ke WhatsApp/ })).toHaveAttribute('href', expect.stringContaining('https://wa.me/'))
    expect(screen.queryByText('D26')).not.toBeInTheDocument()
    expect(screen.queryByText('Azriel Akbar Firmansyah')).not.toBeInTheDocument()
    expect(screen.queryByText('Sedang berada di luar kota')).not.toBeInTheDocument()
  })

  it('shows QR check-in only for tokenized links and submits only token, slug, house number, and honeypot', () => {
    hookState.agenda = agenda(1)
    const qrToken = 'a'.repeat(40)
    renderAgenda(`/agenda/agenda-warga-1?checkin=${qrToken}`)

    fireEvent.change(screen.getByLabelText('Nomor rumah untuk check-in'), { target: { value: 'D26' } })
    const honeypot = document.querySelector('.agenda-public-honeypot input') as HTMLInputElement
    fireEvent.change(honeypot, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Kirim permintaan check-in' }))

    expect(hookState.submitCheckin).toHaveBeenCalledWith({
      qrToken,
      houseNumber: 'D26',
      honeypot: '',
    })

    cleanup()
    renderAgenda('/agenda/agenda-warga-1')
    expect(screen.queryByRole('heading', { name: 'Check-in kegiatan' })).not.toBeInTheDocument()
  })

  it('shows loading, generic error with retry, and empty states', () => {
    hookState.status = 'loading'
    renderAgenda()
    expect(screen.getByRole('status')).toHaveTextContent('Memuat agenda warga...')

    cleanup()
    hookState.status = 'error'
    hookState.error = 'Agenda publik gagal dimuat.'
    renderAgenda()
    expect(screen.getByRole('alert')).toHaveTextContent('Agenda publik gagal dimuat.')
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(hookState.reload).toHaveBeenCalledTimes(1)

    cleanup()
    hookState.status = 'ready'
    hookState.error = null
    renderAgenda()
    expect(screen.getByRole('heading', { name: 'Belum ada agenda mendatang' })).toBeInTheDocument()
  })

  it('returns the public 404 page for an unknown agenda slug', () => {
    renderAgenda('/agenda/tidak-ada')
    expect(screen.getByRole('heading', { name: 'Halaman tidak ditemukan.' })).toBeInTheDocument()
  })
})
