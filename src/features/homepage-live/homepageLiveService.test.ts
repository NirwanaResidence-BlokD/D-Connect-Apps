import { describe, expect, it, vi } from 'vitest'
import type { PublicAgenda } from '../agenda/publicAgendaService'
import type { PublicFundActivity } from '../funds/publicFundsService'
import { emptyStatistics, fallbackConfiguration, loadLatestActivityFund, selectUpcomingAgendas } from './homepageLiveService'

function fund(kind: PublicFundActivity['kind'], slug: string): PublicFundActivity {
  return {
    id: slug,
    kind,
    title: slug,
    slug,
    description: '',
    targetAmount: null,
    deadline: null,
    totalIncome: 0,
    totalExpense: 0,
    balance: 0,
    paymentConfig: {},
    createdAt: '2026-08-11T00:00:00Z',
    updatedAt: '2026-08-11T00:00:00Z',
  }
}

function agenda(id: string, startAt: string, endAt: string): PublicAgenda {
  return {
    id,
    referenceCode: id,
    title: id,
    slug: id,
    description: '',
    location: 'Blok D',
    startAt,
    endAt,
    status: new Date(startAt).getTime() <= Date.parse('2026-08-15T03:00:00.000Z') ? 'ongoing' : 'upcoming',
    createdAt: '2026-08-14T03:00:00.000Z',
    updatedAt: '2026-08-14T03:00:00.000Z',
  }
}

describe('homepage live defaults', () => {
  it('keeps hero and footer outside the configurable section order', () => {
    expect(fallbackConfiguration.homepage.published.sectionOrder).toHaveLength(9)
    expect(fallbackConfiguration.homepage.published.sectionOrder).not.toContain('hero')
    expect(fallbackConfiguration.homepage.published.sectionOrder).not.toContain('footer')
  })

  it('uses privacy-safe zero statistics before the aggregate RPC is available', () => {
    expect(emptyStatistics).toEqual({
      totalHouses: 0,
      occupiedHouses: 0,
      agendasThisYear: 0,
      completedActivities: 0,
      completedAspirations: 0,
    })
  })

  it('skips Kas Umum Publik and loads the newest activity fund only', async () => {
    const detail = { activity: fund('activity', 'kerja-bakti'), transactions: [] }
    const service = {
      list: vi.fn(async () => [fund('general_public', 'kas-umum'), detail.activity]),
      getBySlug: vi.fn(async () => detail),
    }

    await expect(loadLatestActivityFund(service)).resolves.toEqual(detail)
    expect(service.getBySlug).toHaveBeenCalledWith('kerja-bakti')
  })

  it('hides the homepage fund slice when no activity fund is public', async () => {
    const service = {
      list: vi.fn(async () => [fund('general_public', 'kas-umum')]),
      getBySlug: vi.fn(),
    }

    await expect(loadLatestActivityFund(service)).resolves.toBeNull()
    expect(service.getBySlug).not.toHaveBeenCalled()
  })

  it('selects only the next three agendas that have not started', () => {
    const now = Date.parse('2026-08-15T03:00:00.000Z')
    const agendas = [
      agenda('ongoing', '2026-08-15T02:00:00.000Z', '2026-08-15T04:00:00.000Z'),
      agenda('starts-now', '2026-08-15T03:00:00.000Z', '2026-08-15T05:00:00.000Z'),
      agenda('next-1', '2026-08-15T04:00:00.000Z', '2026-08-15T05:00:00.000Z'),
      agenda('next-2', '2026-08-15T06:00:00.000Z', '2026-08-15T07:00:00.000Z'),
      agenda('next-3', '2026-08-16T03:00:00.000Z', '2026-08-16T04:00:00.000Z'),
      agenda('next-4', '2026-08-17T03:00:00.000Z', '2026-08-17T04:00:00.000Z'),
    ]

    expect(selectUpcomingAgendas(agendas, now).map((item) => item.id)).toEqual(['next-1', 'next-2', 'next-3'])
  })
})
