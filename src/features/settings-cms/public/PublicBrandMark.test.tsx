import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { emptyVisibility } from '../settingsDomain'
import { homepageSectionKeys, type PublicSiteConfiguration } from '../types'
import { PublicBrandMark } from './PublicBrandMark'

vi.mock('../../media/PublicMediaImage', () => ({
  PublicMediaImage: ({ alt, fallbackSrc, loading, mediaId }: {
    alt: string
    fallbackSrc?: string
    loading?: string
    mediaId: string
  }) => <img alt={alt} data-fallback={fallbackSrc} data-media-id={mediaId} loading={loading as 'eager' | 'lazy' | undefined} />,
}))

function configuration(): PublicSiteConfiguration {
  return {
    homepage: {
      published: {
        hero: { heading: '', tagline: '', description: '', platformDescription: '', ctaText: '', ctaLink: '/' },
        sectionOrder: [...homepageSectionKeys],
        sectionVisibility: emptyVisibility(),
        vision: '',
        missions: [],
      },
      publishedAt: '2026-08-11T00:00:00Z',
    },
    system: {
      systemName: 'Portal Harmoni D26',
      tagline: 'Tetangga dekat, informasi tepat',
      logo: { id: 'logo-cms-26', storageBucket: 'dconnect-public', storagePath: 'settings/logo.webp', altText: 'Logo Harmoni' },
      address: '',
      map: { label: '', embedUrl: '', externalUrl: '', latitude: null, longitude: null },
      defaultQris: null,
      defaultDana: { number: '', accountName: '', label: '' },
      defaultBank: { bankName: '', accountNumber: '', virtualAccount: '', accountName: '', label: '' },
      footerText: '',
      socialLinks: [],
      maintenanceMode: false,
      updatedAt: '2026-08-11T00:00:00Z',
    },
    information: null,
  }
}

describe('PublicBrandMark', () => {
  it('uses the CMS logo, system name, and tagline', () => {
    render(<PublicBrandMark configuration={configuration()} />)

    expect(screen.getByText('Portal Harmoni D26')).toBeInTheDocument()
    expect(screen.getByText('Tetangga dekat, informasi tepat')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Logo Portal Harmoni D26' })).toHaveAttribute('data-media-id', 'logo-cms-26')
    expect(screen.getByRole('img', { name: 'Logo Portal Harmoni D26' })).toHaveAttribute('data-fallback', '/brand/d-connect-icon.webp')
    expect(screen.getByRole('img', { name: 'Logo Portal Harmoni D26' })).toHaveAttribute('loading', 'eager')
  })

  it('keeps compact marks logo-only', () => {
    render(<PublicBrandMark compact configuration={configuration()} />)

    expect(screen.getByRole('img', { name: 'Logo Portal Harmoni D26' })).toBeInTheDocument()
    expect(screen.queryByText('Portal Harmoni D26')).not.toBeInTheDocument()
  })
})
