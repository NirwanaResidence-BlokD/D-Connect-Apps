import { describe, expect, it } from 'vitest'
import { emptyVisibility, isAllowedGoogleMapsEmbed, isSafeHomepageCtaLink, moveHomepageSection, moveHomepageSectionByOffset, validateHomepageEditor } from './settingsDomain'
import { homepageSectionKeys, type HomepageEditorValue } from './types'

function editor(): HomepageEditorValue {
  return {
    hero: {
      heading: 'Selamat Datang di D-Connect',
      tagline: 'Digital Community Platform for Blok D',
      description: 'Deskripsi warga.',
      platformDescription: 'Deskripsi platform.',
      ctaText: 'Sampaikan Aspirasi',
      ctaLink: '/aspirasi',
    },
    sectionOrder: [...homepageSectionKeys],
    sectionVisibility: emptyVisibility(),
    vision: 'Lingkungan yang aman dan terhubung.',
    missions: ['Transparan', 'Aktif'],
  }
}

describe('settingsDomain', () => {
  it('reorders nine homepage sections without losing an item', () => {
    const moved = moveHomepageSection([...homepageSectionKeys], 'maps', 'agenda')
    expect(moved[1]).toBe('maps')
    expect(new Set(moved)).toEqual(new Set(homepageSectionKeys))
    expect(moveHomepageSectionByOffset(moved, 'maps', -1)[0]).toBe('maps')
  })

  it('validates safe CTA links and complete mission content', () => {
    expect(validateHomepageEditor(editor())).toEqual([])
    expect(isSafeHomepageCtaLink('/aspirasi')).toBe(true)
    expect(isSafeHomepageCtaLink('#agenda')).toBe(true)
    expect(isSafeHomepageCtaLink('https://example.com/warga')).toBe(true)
    expect(isSafeHomepageCtaLink('//evil.example/path')).toBe(false)
    expect(isSafeHomepageCtaLink('/\\evil.example/path')).toBe(false)
    expect(isSafeHomepageCtaLink('https://example.com\\evil')).toBe(false)
    expect(isSafeHomepageCtaLink('https://exam\nple.com/path')).toBe(false)
    expect(isSafeHomepageCtaLink('/aspirasi\u0000')).toBe(false)
    expect(isSafeHomepageCtaLink('#agenda\u007f')).toBe(false)
    expect(isSafeHomepageCtaLink(`/${'a'.repeat(500)}`)).toBe(false)
    expect(isSafeHomepageCtaLink('https://')).toBe(false)
    const invalid = editor()
    invalid.hero.ctaLink = 'javascript:alert(1)'
    invalid.missions = ['']
    expect(validateHomepageEditor(invalid)).toEqual(expect.arrayContaining([
      expect.stringContaining('Link tombol'),
      expect.stringContaining('Misi'),
    ]))
  })

  it('accepts only official Google Maps embed URLs', () => {
    expect(isAllowedGoogleMapsEmbed('https://www.google.com/maps/embed?pb=example')).toBe(true)
    expect(isAllowedGoogleMapsEmbed('https://maps.google.co.id/maps/embed?pb=example')).toBe(true)
    expect(isAllowedGoogleMapsEmbed('http://www.google.com/maps/embed?pb=example')).toBe(false)
    expect(isAllowedGoogleMapsEmbed('https://google.com/maps/embed?pb=example')).toBe(false)
    expect(isAllowedGoogleMapsEmbed('https://www.google.com/maps/embed-malicious')).toBe(false)
    expect(isAllowedGoogleMapsEmbed('https://www.google.com/not-maps/embed')).toBe(false)
    expect(isAllowedGoogleMapsEmbed('https://evil.example/maps/embed')).toBe(false)
    expect(isAllowedGoogleMapsEmbed('https://www.google.com.evil.example/maps/embed')).toBe(false)
  })
})
