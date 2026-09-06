import { supabase } from '../../lib/supabase'
import { friendlyDatabaseError } from '../../lib/utils'
import { emptyVisibility } from './settingsDomain'
import {
  homepageSectionKeys,
  type BankConfiguration,
  type DanaConfiguration,
  type HeroContent,
  type HomepageEditorValue,
  type HomepageSectionKey,
  type HomepageSettingsDataService,
  type HomepageSettingsSnapshot,
  type MapConfiguration,
  type MediaChoice,
  type OfficialContact,
  type PublicMediaReference,
  type PublicSiteConfiguration,
  type PublicSiteDataService,
  type SocialLink,
  type SystemInformation,
  type SystemInformationDataService,
  type SystemSettingsDataService,
  type SystemSettingsSnapshot,
  type SystemSettingsValue,
} from './types'

type DatabaseError = { message: string }
type DatabaseResult = { data: unknown; error: DatabaseError | null }
type QueryBuilder = PromiseLike<DatabaseResult> & {
  select: (columns?: string) => QueryBuilder
  eq: (column: string, value: unknown) => QueryBuilder
  limit: (count: number) => QueryBuilder
}
type SettingsClient = {
  from: (table: string) => QueryBuilder
  rpc: (name: string, args?: Record<string, unknown>) => Promise<DatabaseResult>
}

type HomepageRow = {
  hero_content: Record<string, unknown>
  section_order: string[]
  section_visibility: Record<string, unknown>
  draft_hero_content: Record<string, unknown> | null
  draft_section_order: string[] | null
  draft_section_visibility: Record<string, unknown> | null
  updated_at: string
  published_at: string
}

type CommunityProfileRow = {
  vision: string
  missions: unknown
  draft_vision: string | null
  draft_missions: unknown | null
  updated_at?: string
  published_at?: string
}

type SystemSettingsRow = {
  system_name: string
  tagline: string
  logo_media_id: string | null
  address: string
  map_config: Record<string, unknown>
  default_qris_media_id: string | null
  default_dana: Record<string, unknown>
  default_bank_va: Record<string, unknown>
  default_monthly_cash: number | string
  default_waste_fee: number | string
  footer_text: string
  social_links: unknown
  maintenance_mode: boolean
  updated_at: string
}

type PublicSystemSettingsRow = Omit<SystemSettingsRow, 'default_monthly_cash' | 'default_waste_fee'> & {
  logo_storage_bucket: string | null
  logo_storage_path: string | null
  logo_alt_text: string | null
  default_qris_storage_bucket: string | null
  default_qris_storage_path: string | null
  official_contacts?: unknown
}

type SystemInformationRow = {
  system_name: string
  version: string
  last_update: string
  note: string
  updated_at: string
}

function database(publicFacing = false) {
  if (!supabase) {
    throw new Error(publicFacing ? 'Konfigurasi D-Connect belum dapat dimuat. Silakan coba kembali beberapa saat lagi.' : 'Supabase belum dikonfigurasi untuk pengaturan D-Connect.')
  }
  return supabase as unknown as SettingsClient
}

function dataOrThrow(result: DatabaseResult, fallback: string, publicFacing = false) {
  if (result.error) throw new Error(friendlyDatabaseError(
    result.error.message,
    fallback,
    publicFacing ? { audience: 'public' } : undefined,
  ))
  return result.data
}

function firstRow<T>(data: unknown) {
  if (Array.isArray(data)) return (data[0] as T | undefined) ?? null
  return data && typeof data === 'object' ? data as T : null
}

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function numberOrNull(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function mapHero(value: Record<string, unknown>): HeroContent {
  return {
    heading: text(value.heading),
    tagline: text(value.tagline),
    description: text(value.description),
    platformDescription: text(value.platform_description),
    ctaText: text(value.cta_text) || 'Sampaikan Aspirasi',
    ctaLink: text(value.cta_link) || '/aspirasi',
  }
}

function mapSectionOrder(value: string[]): HomepageSectionKey[] {
  const supported = value.filter((section): section is HomepageSectionKey => homepageSectionKeys.includes(section as HomepageSectionKey))
  return supported.length === homepageSectionKeys.length ? supported : [...homepageSectionKeys]
}

function mapVisibility(value: Record<string, unknown>) {
  const fallback = emptyVisibility()
  homepageSectionKeys.forEach((section) => {
    if (typeof value[section] === 'boolean') fallback[section] = value[section]
  })
  return fallback
}

function mapMissions(value: unknown) {
  return Array.isArray(value) ? value.filter((mission): mission is string => typeof mission === 'string') : []
}

function homepageValue(
  hero: Record<string, unknown>,
  order: string[],
  visibility: Record<string, unknown>,
  vision: string,
  missions: unknown,
): HomepageEditorValue {
  return {
    hero: mapHero(hero),
    sectionOrder: mapSectionOrder(order),
    sectionVisibility: mapVisibility(visibility),
    vision,
    missions: mapMissions(missions),
  }
}

function mapConfiguration(value: Record<string, unknown>): MapConfiguration {
  return {
    label: text(value.label),
    embedUrl: text(value.embed_url),
    externalUrl: text(value.external_url),
    latitude: numberOrNull(value.latitude),
    longitude: numberOrNull(value.longitude),
  }
}

function danaConfiguration(value: Record<string, unknown>): DanaConfiguration {
  return {
    number: text(value.number) || text(value.phone),
    accountName: text(value.account_name) || text(value.name),
    label: text(value.label),
  }
}

function bankConfiguration(value: Record<string, unknown>): BankConfiguration {
  return {
    bankName: text(value.bank_name),
    accountNumber: text(value.account_number),
    virtualAccount: text(value.virtual_account),
    accountName: text(value.account_name),
    label: text(value.label),
  }
}

function socialLinks(value: unknown): SocialLink[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return []
    const row = entry as Record<string, unknown>
    const label = text(row.label)
    const url = text(row.url)
    return label && url ? [{ label, url }] : []
  })
}

function officialContacts(value: unknown): OfficialContact[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return []
    const row = entry as Record<string, unknown>
    const roleKey = text(row.role_key) || text(row.roleKey)
    const label = text(row.label)
    const phone = text(row.phone)
    if (!roleKey || !label || !phone) return []
    return [{
      roleKey,
      label,
      phone,
      isActive: row.is_active !== false,
      sortOrder: typeof row.sort_order === 'number' ? row.sort_order : Number(row.sort_order ?? 0) || 0,
    }]
  })
}

function mapSystemSettings(row: SystemSettingsRow): SystemSettingsValue {
  return {
    systemName: row.system_name,
    tagline: row.tagline,
    logoMediaId: row.logo_media_id,
    address: row.address,
    map: mapConfiguration(row.map_config ?? {}),
    defaultQrisMediaId: row.default_qris_media_id,
    defaultDana: danaConfiguration(row.default_dana ?? {}),
    defaultBank: bankConfiguration(row.default_bank_va ?? {}),
    defaultMonthlyCash: Number(row.default_monthly_cash),
    defaultWasteFee: Number(row.default_waste_fee),
    footerText: row.footer_text,
    socialLinks: socialLinks(row.social_links),
    maintenanceMode: row.maintenance_mode,
    updatedAt: row.updated_at,
    officialContacts: officialContacts((row as SystemSettingsRow & { official_contacts?: unknown }).official_contacts),
  }
}

function mapInformation(row: SystemInformationRow): SystemInformation {
  return {
    systemName: row.system_name,
    version: row.version,
    lastUpdate: row.last_update,
    note: row.note,
    updatedAt: row.updated_at,
  }
}

function cleanMap(value: MapConfiguration) {
  return Object.fromEntries(Object.entries({
    label: value.label.trim(),
    embed_url: value.embedUrl.trim(),
    external_url: value.externalUrl.trim(),
    latitude: value.latitude,
    longitude: value.longitude,
  }).filter(([, entry]) => entry !== '' && entry !== null))
}

function cleanDana(value: DanaConfiguration) {
  if (!value.number.trim() && !value.accountName.trim() && !value.label.trim()) return {}
  return { number: value.number.trim(), account_name: value.accountName.trim(), label: value.label.trim() }
}

function cleanBank(value: BankConfiguration) {
  if (!value.bankName.trim() && !value.accountNumber.trim() && !value.virtualAccount.trim() && !value.accountName.trim()) return {}
  return {
    bank_name: value.bankName.trim(),
    account_number: value.accountNumber.trim(),
    virtual_account: value.virtualAccount.trim(),
    account_name: value.accountName.trim(),
    label: value.label.trim(),
  }
}

function heroPayload(hero: HeroContent) {
  return {
    heading: hero.heading.trim(),
    tagline: hero.tagline.trim(),
    description: hero.description.trim(),
    platform_description: hero.platformDescription.trim(),
    cta_text: hero.ctaText.trim(),
    cta_link: hero.ctaLink.trim(),
  }
}

export const homepageSettingsService: HomepageSettingsDataService = {
  async load(): Promise<HomepageSettingsSnapshot> {
    const client = database()
    const [homepageResult, profileResult] = await Promise.all([
      client.from('homepage_settings').select('*').eq('singleton', true).limit(1),
      client.from('community_profile').select('*').eq('singleton', true).limit(1),
    ])
    const homepage = firstRow<HomepageRow>(dataOrThrow(homepageResult, 'Homepage Settings gagal dimuat.'))
    const profile = firstRow<CommunityProfileRow>(dataOrThrow(profileResult, 'Visi dan misi gagal dimuat.'))
    if (!homepage || !profile) throw new Error('Konfigurasi homepage belum lengkap.')

    const published = homepageValue(
      homepage.hero_content,
      homepage.section_order,
      homepage.section_visibility,
      profile.vision,
      profile.missions,
    )
    const hasDraft = Boolean(
      homepage.draft_hero_content
      && homepage.draft_section_order
      && homepage.draft_section_visibility
      && profile.draft_vision !== null
      && profile.draft_missions !== null,
    )
    return {
      published,
      draft: hasDraft ? homepageValue(
        homepage.draft_hero_content!,
        homepage.draft_section_order!,
        homepage.draft_section_visibility!,
        profile.draft_vision!,
        profile.draft_missions,
      ) : null,
      updatedAt: homepage.updated_at,
      publishedAt: homepage.published_at,
    }
  },

  async saveDraft(value) {
    dataOrThrow(await database().rpc('save_homepage_draft', {
      p_hero_content: heroPayload(value.hero),
      p_section_order: value.sectionOrder,
      p_section_visibility: value.sectionVisibility,
      p_vision: value.vision.trim(),
      p_missions: value.missions.map((mission) => mission.trim()),
    }), 'Draft homepage gagal disimpan.')
  },

  async publishDraft() {
    dataOrThrow(await database().rpc('publish_homepage_draft'), 'Draft homepage gagal diterapkan.')
  },

  async discardDraft() {
    dataOrThrow(await database().rpc('discard_homepage_draft'), 'Draft homepage gagal dibuang.')
  },
}

export const systemSettingsService: SystemSettingsDataService = {
  async load(): Promise<SystemSettingsSnapshot> {
    const client = database()
    const [settingsResult, mediaResult] = await Promise.all([
      client.from('system_settings').select('*').eq('singleton', true).limit(1),
      client.rpc('list_settings_media_choices'),
    ])
    const settings = firstRow<SystemSettingsRow>(dataOrThrow(settingsResult, 'System Settings gagal dimuat.'))
    if (!settings) throw new Error('System Settings belum tersedia.')
    const mediaChoices = ((dataOrThrow(mediaResult, 'Pilihan media gagal dimuat.') ?? []) as Array<{
      id: string
      storage_bucket: string
      storage_path: string
      caption: string | null
      alt_text: string | null
      mime_type: string
    }>).filter((row) => row.storage_bucket === 'dconnect-system').map<MediaChoice>((row) => ({
      id: row.id,
      storageBucket: row.storage_bucket,
      storagePath: row.storage_path,
      caption: row.caption ?? row.storage_path,
      altText: row.alt_text ?? '',
      mimeType: row.mime_type,
    }))
    return { settings: mapSystemSettings(settings), mediaChoices }
  },

  async save(value) {
    dataOrThrow(await database().rpc('save_system_settings', {
      p_system_name: value.systemName.trim(),
      p_tagline: value.tagline.trim(),
      p_logo_media_id: value.logoMediaId,
      p_address: value.address.trim(),
      p_map_config: cleanMap(value.map),
      p_default_qris_media_id: value.defaultQrisMediaId,
      p_default_dana: cleanDana(value.defaultDana),
      p_default_bank_va: cleanBank(value.defaultBank),
      p_default_monthly_cash: value.defaultMonthlyCash,
      p_default_waste_fee: value.defaultWasteFee,
      p_footer_text: value.footerText.trim(),
      p_social_links: value.socialLinks.map((link) => ({ label: link.label.trim(), url: link.url.trim() })),
      p_maintenance_mode: value.maintenanceMode,
    }), 'System Settings gagal disimpan.')
  },

  async listOfficialContacts() {
    const result = dataOrThrow(await database().rpc('list_official_contacts'), 'Nomor pengurus gagal dimuat.')
    return officialContacts(result)
  },

  async saveOfficialContacts(contacts) {
    dataOrThrow(await database().rpc('save_official_contacts', {
      p_contacts: contacts.map((contact) => ({
        role_key: contact.roleKey.trim(),
        label: contact.label.trim(),
        phone: contact.phone.trim(),
        is_active: contact.isActive,
        sort_order: contact.sortOrder,
      })),
    }), 'Nomor pengurus gagal disimpan.')
  },
}

export const systemInformationService: SystemInformationDataService = {
  async load() {
    const data = dataOrThrow(
      await database().from('system_information').select('*').eq('singleton', true).limit(1),
      'System Information gagal dimuat.',
    )
    const row = firstRow<SystemInformationRow>(data)
    return row ? mapInformation(row) : null
  },

  async save(value) {
    dataOrThrow(await database().rpc('save_system_information', {
      p_system_name: value.systemName.trim(),
      p_version: value.version.trim(),
      p_last_update: value.lastUpdate,
      p_note: value.note.trim(),
    }), 'System Information gagal disimpan.')
  },

  async remove() {
    dataOrThrow(await database().rpc('delete_system_information'), 'System Information gagal dihapus.')
  },
}

function publicMedia(
  id: string | null,
  storageBucket: string | null,
  storagePath: string | null,
  altText = '',
): PublicMediaReference | null {
  return id && storageBucket && storagePath ? { id, storageBucket, storagePath, altText } : null
}

export const publicSiteService: PublicSiteDataService = {
  async load(): Promise<PublicSiteConfiguration> {
    const client = database(true)
    const [homepageResult, profileResult, settingsResult, informationResult] = await Promise.all([
      client.from('public_homepage_settings').select('*').limit(1),
      client.from('public_community_profile').select('*').limit(1),
      client.from('public_system_settings').select('*').limit(1),
      client.from('public_system_information').select('*').limit(1),
    ])
    const homepage = firstRow<Pick<HomepageRow, 'hero_content' | 'section_order' | 'section_visibility' | 'published_at'>>(
      dataOrThrow(homepageResult, 'Homepage publik gagal dimuat.', true),
    )
    const profile = firstRow<CommunityProfileRow>(dataOrThrow(profileResult, 'Profil komunitas gagal dimuat.', true))
    const settings = firstRow<PublicSystemSettingsRow>(dataOrThrow(settingsResult, 'Konfigurasi publik gagal dimuat.', true))
    const information = firstRow<SystemInformationRow>(dataOrThrow(informationResult, 'Informasi sistem gagal dimuat.', true))
    if (!homepage || !profile || !settings) throw new Error('Konfigurasi publik D-Connect belum lengkap.')

    return {
      homepage: {
        published: homepageValue(
          homepage.hero_content,
          homepage.section_order,
          homepage.section_visibility,
          profile.vision,
          profile.missions,
        ),
        publishedAt: homepage.published_at,
      },
      system: {
        systemName: settings.system_name,
        tagline: settings.tagline,
        logo: publicMedia(
          settings.logo_media_id,
          settings.logo_storage_bucket,
          settings.logo_storage_path,
          settings.logo_alt_text ?? '',
        ),
        address: settings.address,
        map: mapConfiguration(settings.map_config ?? {}),
        defaultQris: publicMedia(
          settings.default_qris_media_id,
          settings.default_qris_storage_bucket,
          settings.default_qris_storage_path,
          'QRIS pembayaran D-Connect',
        ),
        defaultDana: danaConfiguration(settings.default_dana ?? {}),
        defaultBank: bankConfiguration(settings.default_bank_va ?? {}),
        footerText: settings.footer_text,
        socialLinks: socialLinks(settings.social_links),
        maintenanceMode: settings.maintenance_mode,
        updatedAt: settings.updated_at,
        officialContacts: officialContacts(settings.official_contacts),
      },
      information: information ? mapInformation(information) : null,
    }
  },

  async createMediaUrl(reference) {
    if (!supabase) return null
    const result = await supabase.storage.from(reference.storageBucket).createSignedUrl(reference.storagePath, 3600)
    if (result.error) return null
    return result.data.signedUrl
  },
}
