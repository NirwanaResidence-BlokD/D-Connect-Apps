import { emptyVisibility } from './settingsDomain'
import { homepageSectionKeys, type HomepageSettingsSnapshot, type OfficialContact, type SystemInformation, type SystemSettingsValue } from './types'
import type {
  HomepageSettingsDataService,
  SystemInformationDataService,
  SystemSettingsDataService,
} from './types'

const now = '2026-08-11T00:00:00.000Z'

let homepage: HomepageSettingsSnapshot = {
  published: {
    hero: {
      heading: 'Selamat Datang di D-Connect',
      tagline: 'Digital Community Platform for Blok D',
      description: 'Tempat warga beraspirasi, berdiskusi, dan memperoleh informasi lingkungan.',
      platformDescription: 'Portal digital resmi Blok D Perumahan Nirwana Residence.',
      ctaText: 'Sampaikan Aspirasi',
      ctaLink: '/aspirasi',
    },
    sectionOrder: [...homepageSectionKeys],
    sectionVisibility: emptyVisibility(),
    vision: 'Menjadikan Blok D Nirwana Residence sebagai lingkungan yang rukun, peduli, transparan, dan maju melalui kolaborasi serta gotong royong seluruh warga.',
    missions: ['Meningkatkan keterbukaan informasi warga', 'Memperkuat kebersamaan dan partisipasi'],
  },
  draft: null,
  updatedAt: now,
  publishedAt: now,
}

let systemSettings: SystemSettingsValue = {
  systemName: 'D-Connect',
  tagline: 'Digital Community Platform for Blok D',
  logoMediaId: null,
  address: 'Nirwana Residence Blok D',
  map: { label: 'Nirwana Residence Blok D', embedUrl: '', externalUrl: '', latitude: null, longitude: null },
  defaultQrisMediaId: null,
  defaultDana: { number: '', accountName: '', label: '' },
  defaultBank: { bankName: '', accountNumber: '', virtualAccount: '', accountName: '', label: '' },
  defaultMonthlyCash: 30000,
  defaultWasteFee: 25000,
  footerText: 'Ruang digital warga Blok D.',
  socialLinks: [],
  maintenanceMode: false,
  updatedAt: now,
  officialContacts: [],
}

let information: SystemInformation | null = {
  systemName: 'D-Connect',
  version: 'v1.0.0',
  lastUpdate: '2026-08-11',
  note: 'Built With Love',
  updatedAt: now,
}

function clone<T>(value: T): T {
  return structuredClone(value)
}

export const homepageSettingsDemoService: HomepageSettingsDataService = {
  async load() { return clone(homepage) },
  async saveDraft(value) {
    homepage = { ...homepage, draft: clone(value), updatedAt: new Date().toISOString() }
  },
  async publishDraft() {
    if (!homepage.draft) throw new Error('Belum ada draft untuk diterapkan.')
    homepage = {
      ...homepage,
      published: clone(homepage.draft),
      draft: null,
      updatedAt: new Date().toISOString(),
      publishedAt: new Date().toISOString(),
    }
  },
  async discardDraft() { homepage = { ...homepage, draft: null, updatedAt: new Date().toISOString() } },
}

export const systemSettingsDemoService: SystemSettingsDataService = {
  async load() { return { settings: clone(systemSettings), mediaChoices: [] } },
  async save(value) { systemSettings = { ...clone(value), updatedAt: new Date().toISOString() } },
  async listOfficialContacts() { return clone(systemSettings.officialContacts ?? []) },
  async saveOfficialContacts(contacts: OfficialContact[]) {
    systemSettings = { ...systemSettings, officialContacts: clone(contacts), updatedAt: new Date().toISOString() }
  },
}

export const systemInformationDemoService: SystemInformationDataService = {
  async load() { return information ? clone(information) : null },
  async save(value) { information = { ...clone(value), updatedAt: new Date().toISOString() } },
  async remove() { information = null },
}
