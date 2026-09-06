import {
  homepageSectionKeys,
  type HomepageEditorValue,
  type HomepageSectionKey,
  type SystemSettingsValue,
} from './types'

export const homepageSectionLabels: Record<HomepageSectionKey, string> = {
  funds: 'Transparansi Dana',
  agenda: 'Agenda',
  aspirations: 'Aspirasi Warga',
  announcements: 'Info Warga',
  statistics: 'Statistik Blok D',
  vision_mission: 'Visi & Misi',
  history: 'Sejarah Blok D',
  gallery: 'Galeri',
  maps: 'Maps',
}

export function moveHomepageSection(
  order: HomepageSectionKey[],
  source: HomepageSectionKey,
  target: HomepageSectionKey,
) {
  const sourceIndex = order.indexOf(source)
  const targetIndex = order.indexOf(target)
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return order
  const next = [...order]
  next.splice(sourceIndex, 1)
  next.splice(targetIndex, 0, source)
  return next
}

export function moveHomepageSectionByOffset(
  order: HomepageSectionKey[],
  section: HomepageSectionKey,
  offset: -1 | 1,
) {
  const index = order.indexOf(section)
  const targetIndex = index + offset
  if (index < 0 || targetIndex < 0 || targetIndex >= order.length) return order
  const next = [...order]
  const [item] = next.splice(index, 1)
  next.splice(targetIndex, 0, item)
  return next
}

export function validateHomepageEditor(value: HomepageEditorValue) {
  const errors: string[] = []
  const heroFields = [
    ['Heading', value.hero.heading, 120],
    ['Tagline', value.hero.tagline, 180],
    ['Deskripsi', value.hero.description, 700],
    ['Deskripsi platform', value.hero.platformDescription, 1200],
    ['Teks tombol', value.hero.ctaText, 80],
  ] as const
  heroFields.forEach(([label, content, maximum]) => {
    if (!content.trim()) errors.push(`${label} wajib diisi.`)
    else if (content.trim().length > maximum) errors.push(`${label} maksimal ${maximum} karakter.`)
  })
  if (!isSafeHomepageCtaLink(value.hero.ctaLink)) {
    errors.push('Link tombol harus berupa path internal, anchor, atau URL HTTPS.')
  }
  const uniqueSections = new Set(value.sectionOrder)
  if (
    value.sectionOrder.length !== homepageSectionKeys.length
    || uniqueSections.size !== homepageSectionKeys.length
    || homepageSectionKeys.some((section) => !uniqueSections.has(section))
  ) {
    errors.push('Urutan homepage harus memuat sembilan section yang unik.')
  }
  if (!value.vision.trim()) errors.push('Visi wajib diisi.')
  if (value.missions.length < 1 || value.missions.length > 12 || value.missions.some((mission) => !mission.trim())) {
    errors.push('Misi harus berisi 1 sampai 12 item yang terisi.')
  }
  return errors
}

export function isSafeHomepageCtaLink(value: string) {
  if (value.includes('\\') || Array.from(value).some((character) => {
    const codePoint = character.codePointAt(0) ?? 0
    return codePoint <= 0x1f || codePoint === 0x7f
  })) return false
  const link = value.trim()
  if (link.length > 500) return false
  if (/^\/(?!\/)[^\s\\]*$/.test(link)) return true
  if (/^#[^\s#\\]+$/.test(link)) return true

  try {
    if (!link.startsWith('https://')) return false
    const url = new URL(link)
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password
  } catch {
    return false
  }
}

export function validateSystemSettings(value: SystemSettingsValue) {
  const errors: string[] = []
  if (!value.systemName.trim()) errors.push('Nama sistem wajib diisi.')
  if (!value.tagline.trim()) errors.push('Tagline wajib diisi.')
  if (!value.address.trim()) errors.push('Alamat wajib diisi.')
  if (value.defaultMonthlyCash < 0 || value.defaultWasteFee < 0) {
    errors.push('Nominal default iuran tidak boleh negatif.')
  }
  if (value.map.embedUrl && !isAllowedGoogleMapsEmbed(value.map.embedUrl)) {
    errors.push('Embed URL harus berasal dari Google Maps resmi.')
  }
  if (value.map.externalUrl && !value.map.externalUrl.startsWith('https://')) errors.push('Link maps harus menggunakan HTTPS.')
  if (value.defaultDana.number && !value.defaultDana.accountName.trim()) errors.push('Nama pemilik akun DANA wajib diisi.')
  if (
    (value.defaultBank.accountNumber || value.defaultBank.virtualAccount)
    && (!value.defaultBank.bankName.trim() || !value.defaultBank.accountName.trim())
  ) {
    errors.push('Nama bank dan pemilik rekening wajib diisi.')
  }
  if (value.socialLinks.some((link) => !link.label.trim() || !link.url.startsWith('https://'))) {
    errors.push('Setiap social link membutuhkan label dan URL HTTPS.')
  }
  return errors
}

export function isAllowedGoogleMapsEmbed(value: string) {
  if (!value.trim()) return true
  try {
    const url = new URL(value)
    const allowedHost = /^(www|maps)\.google\.(com|co\.id)$/i.test(url.hostname)
    const allowedPath = url.pathname === '/maps/embed' || url.pathname.startsWith('/maps/embed/')
    return url.protocol === 'https:' && allowedHost && allowedPath
  } catch {
    return false
  }
}

export function emptyVisibility() {
  return Object.fromEntries(homepageSectionKeys.map((section) => [section, true])) as Record<HomepageSectionKey, boolean>
}
