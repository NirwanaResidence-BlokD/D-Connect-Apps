export const homepageSectionKeys = [
  'funds',
  'agenda',
  'aspirations',
  'announcements',
  'statistics',
  'vision_mission',
  'history',
  'gallery',
  'maps',
] as const

export type HomepageSectionKey = (typeof homepageSectionKeys)[number]

export type HeroContent = {
  heading: string
  tagline: string
  description: string
  platformDescription: string
  ctaText: string
  ctaLink: string
}

export type HomepageEditorValue = {
  hero: HeroContent
  sectionOrder: HomepageSectionKey[]
  sectionVisibility: Record<HomepageSectionKey, boolean>
  vision: string
  missions: string[]
}

export type HomepageSettingsSnapshot = {
  published: HomepageEditorValue
  draft: HomepageEditorValue | null
  updatedAt: string
  publishedAt: string
}

export type HomepageSettingsDataService = {
  load(): Promise<HomepageSettingsSnapshot>
  saveDraft(value: HomepageEditorValue): Promise<void>
  publishDraft(): Promise<void>
  discardDraft(): Promise<void>
}

export type SocialLink = {
  label: string
  url: string
}

export type MapConfiguration = {
  label: string
  embedUrl: string
  externalUrl: string
  latitude: number | null
  longitude: number | null
}

export type DanaConfiguration = {
  number: string
  accountName: string
  label: string
}

export type BankConfiguration = {
  bankName: string
  accountNumber: string
  virtualAccount: string
  accountName: string
  label: string
}

export type OfficialContact = {
  roleKey: string
  label: string
  phone: string
  isActive: boolean
  sortOrder: number
}

export type MediaChoice = {
  id: string
  storageBucket: string
  storagePath: string
  caption: string
  altText: string
  mimeType: string
}

export type SystemSettingsValue = {
  systemName: string
  tagline: string
  logoMediaId: string | null
  address: string
  map: MapConfiguration
  defaultQrisMediaId: string | null
  defaultDana: DanaConfiguration
  defaultBank: BankConfiguration
  defaultMonthlyCash: number
  defaultWasteFee: number
  footerText: string
  socialLinks: SocialLink[]
  maintenanceMode: boolean
  updatedAt: string
  officialContacts?: OfficialContact[]
}

export type SystemSettingsSnapshot = {
  settings: SystemSettingsValue
  mediaChoices: MediaChoice[]
}

export type SystemSettingsDataService = {
  load(): Promise<SystemSettingsSnapshot>
  save(value: SystemSettingsValue): Promise<void>
  listOfficialContacts?: () => Promise<OfficialContact[]>
  saveOfficialContacts?: (contacts: OfficialContact[]) => Promise<void>
}

export type SystemInformation = {
  systemName: string
  version: string
  lastUpdate: string
  note: string
  updatedAt: string
}

export type SystemInformationDataService = {
  load(): Promise<SystemInformation | null>
  save(value: SystemInformation): Promise<void>
  remove(): Promise<void>
}

export type PublicMediaReference = {
  id: string
  storageBucket: string
  storagePath: string
  altText: string
}

export type PublicSystemSettings = Omit<
  SystemSettingsValue,
  'logoMediaId' | 'defaultQrisMediaId' | 'defaultMonthlyCash' | 'defaultWasteFee'
> & {
  logo: PublicMediaReference | null
  defaultQris: PublicMediaReference | null
}

export type PublicSiteConfiguration = {
  homepage: Pick<HomepageSettingsSnapshot, 'published' | 'publishedAt'>
  system: PublicSystemSettings
  information: SystemInformation | null
}

export type PublicSiteDataService = {
  load(): Promise<PublicSiteConfiguration>
  createMediaUrl(reference: PublicMediaReference): Promise<string | null>
}
