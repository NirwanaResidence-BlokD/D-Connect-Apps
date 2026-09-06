import type { PublicAgenda } from '../agenda/publicAgendaService'
import type { PublicAnnouncement } from '../announcements/types'
import type { Aspiration } from '../aspirations/types'
import type { PublicFundDetail } from '../funds/publicFundsService'
import type { PublicGalleryAlbum } from '../gallery/types'
import type { PublicCommunityStory } from '../history/types'
import type { PublicSiteConfiguration } from '../settings-cms/types'

export type HomepageStatistics = {
  totalHouses: number
  occupiedHouses: number
  agendasThisYear: number
  completedActivities: number
  completedAspirations: number
}

export type HomepageLiveSnapshot = {
  configuration: PublicSiteConfiguration
  fund: PublicFundDetail | null
  agendas: PublicAgenda[]
  aspirations: Aspiration[]
  announcements: PublicAnnouncement[]
  gallery: PublicGalleryAlbum | null
  story: PublicCommunityStory
  statistics: HomepageStatistics
  warnings: string[]
}

export type HomepageLiveService = {
  load: () => Promise<HomepageLiveSnapshot>
}
