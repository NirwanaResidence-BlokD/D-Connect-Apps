import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import { publicAgendaService } from '../agenda/publicAgendaService'
import { publicAnnouncementService } from '../announcements/announcementService'
import { publicAspirationsService } from '../aspirations/aspirationsService'
import { publicFundsService } from '../funds/publicFundsService'
import { publicGalleryService } from '../gallery/galleryService'
import { publicHistoryService } from '../history/historyService'
import { emptyVisibility } from '../settings-cms/settingsDomain'
import { loadPublicSiteConfiguration } from '../settings-cms/publicSiteConfigurationStore'
import { publicSiteService } from '../settings-cms/settingsService'
import { homepageSectionKeys, type PublicSiteConfiguration } from '../settings-cms/types'
import type { HomepageLiveService, HomepageLiveSnapshot, HomepageStatistics } from './types'
import type { PublicAgenda } from '../agenda/publicAgendaService'

type StatisticsRow = {
  total_houses: number | string
  occupied_houses: number | string
  agendas_this_year: number | string
  completed_activities: number | string
  completed_aspirations: number | string
}

const fallbackConfiguration: PublicSiteConfiguration = {
  homepage: {
    published: {
      hero: {
        heading: 'Selamat Datang di D-Connect',
        tagline: 'Digital Community Platform for Blok D',
        description: 'Tempat warga beraspirasi, berdiskusi, memperoleh informasi, dan membangun lingkungan bersama.',
        platformDescription: 'Portal digital resmi Blok D Perumahan Nirwana Residence.',
        ctaText: 'Sampaikan Aspirasi',
        ctaLink: '/aspirasi',
      },
      sectionOrder: [...homepageSectionKeys],
      sectionVisibility: emptyVisibility(),
      vision: 'Menjadikan Blok D Nirwana Residence sebagai lingkungan yang rukun, peduli, transparan, dan maju melalui kolaborasi serta gotong royong seluruh warga.',
      missions: [
        'Menyajikan informasi lingkungan secara terbuka dan mudah dipahami.',
        'Mendorong partisipasi serta komunikasi sehat antarwarga.',
        'Menjaga dokumentasi komunitas untuk generasi berikutnya.',
      ],
    },
    publishedAt: new Date(0).toISOString(),
  },
  system: {
    systemName: 'D-Connect',
    tagline: 'Digital Community Platform for Blok D',
    logo: null,
    address: 'Nirwana Residence Blok D',
    map: {
      label: 'Nirwana Residence Blok D',
      embedUrl: '',
      externalUrl: 'https://maps.google.com',
      latitude: null,
      longitude: null,
    },
    defaultQris: null,
    defaultDana: { number: '', accountName: '', label: '' },
    defaultBank: { bankName: '', accountNumber: '', virtualAccount: '', accountName: '', label: '' },
    footerText: 'Ruang digital warga Blok D.',
    socialLinks: [],
    maintenanceMode: false,
    updatedAt: new Date(0).toISOString(),
  },
  information: null,
}

const emptyStatistics: HomepageStatistics = {
  totalHouses: 0,
  occupiedHouses: 0,
  agendasThisYear: 0,
  completedActivities: 0,
  completedAspirations: 0,
}

function message(error: unknown, fallback: string) {
  return friendlyDatabaseError(error instanceof Error ? error.message : null, fallback, { audience: 'public' })
}

function resultValue<T>(result: PromiseSettledResult<T>, fallback: T, warnings: string[], label: string) {
  if (result.status === 'fulfilled') return result.value
  warnings.push(`${label}: ${message(result.reason, 'data belum dapat dimuat')}`)
  return fallback
}

export async function loadLatestActivityFund(service = publicFundsService) {
  const activity = (await service.list()).find((item) => item.kind === 'activity')
  if (!activity) return null
  return service.getBySlug(activity.slug)
}

export function selectUpcomingAgendas(agendas: PublicAgenda[], now = Date.now()) {
  return agendas.filter((agenda) => new Date(agenda.startAt).getTime() > now).slice(0, 3)
}

async function loadStatistics(): Promise<HomepageStatistics> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.')
  const client = supabase as unknown as {
    rpc: (name: string) => Promise<{ data: unknown; error: { message: string } | null }>
  }
  const { data, error } = await client.rpc('public_homepage_statistics')
  if (error) throw new Error(friendlyDatabaseError(error.message, 'Statistik Blok D gagal dimuat.', { audience: 'public' }))
  const row = ((data ?? []) as unknown as StatisticsRow[])[0]
  if (!row) return emptyStatistics
  return {
    totalHouses: Number(row.total_houses) || 0,
    occupiedHouses: Number(row.occupied_houses) || 0,
    agendasThisYear: Number(row.agendas_this_year) || 0,
    completedActivities: Number(row.completed_activities) || 0,
    completedAspirations: Number(row.completed_aspirations) || 0,
  }
}

export const homepageLiveService: HomepageLiveService = {
  async load(): Promise<HomepageLiveSnapshot> {
    const now = Date.now()
    const results = await Promise.allSettled([
      loadPublicSiteConfiguration(publicSiteService),
      loadLatestActivityFund(),
      publicAgendaService.list(),
      publicAspirationsService.list('popular', 'new'),
      publicAnnouncementService.list(false),
      publicGalleryService.getLatest(),
      publicHistoryService.load(),
      loadStatistics(),
    ] as const)
    const warnings: string[] = []
    const configuration = resultValue(results[0], fallbackConfiguration, warnings, 'Konfigurasi')
    const fund = resultValue(results[1], null, warnings, 'Dana')
    const agendas = selectUpcomingAgendas(resultValue(results[2], [], warnings, 'Agenda'), now)
    const aspirations = resultValue(results[3], [], warnings, 'Aspirasi').slice(0, 4)
    const announcements = resultValue(results[4], [], warnings, 'Info Warga').slice(0, 3)
    const gallery = resultValue(results[5], null, warnings, 'Galeri')
    const story = resultValue(results[6], {
      vision: configuration.homepage.published.vision,
      missions: configuration.homepage.published.missions,
      updatedAt: configuration.homepage.publishedAt,
      timeline: [],
    }, warnings, 'Sejarah')
    const statistics = resultValue(results[7], emptyStatistics, warnings, 'Statistik')

    return { configuration, fund, agendas, aspirations, announcements, gallery, story, statistics, warnings }
  },
}

export { emptyStatistics, fallbackConfiguration }
