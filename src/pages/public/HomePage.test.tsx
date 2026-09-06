import { act, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fallbackConfiguration } from '../../features/homepage-live/homepageLiveService'
import type { HomepageLiveSnapshot } from '../../features/homepage-live/types'
import type { MediaAsset } from '../../features/media/types'
import { homepageSectionKeys } from '../../features/settings-cms/types'
import { DeferredMapEmbed, HomePage } from './HomePage'

const homepageState = vi.hoisted(() => ({ snapshot: null as unknown }))

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children, className }: { children?: ReactNode; className?: string }) => <div className={className}>{children}</div>,
  },
  useReducedMotion: () => true,
}))

vi.mock('../../features/homepage-live/useHomepageLive', () => ({
  useHomepageLive: () => ({
    snapshot: homepageState.snapshot,
    loading: false,
    error: null,
    reload: vi.fn(),
  }),
}))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('HomePage hero navigation', () => {
  it('skips a visible Dana setting when no public fund exists', () => {
    const configuration = structuredClone(fallbackConfiguration)
    configuration.homepage.published.sectionOrder = [...homepageSectionKeys]
    configuration.homepage.published.sectionVisibility = Object.fromEntries(
      homepageSectionKeys.map((section) => [section, section === 'funds' || section === 'agenda' || section === 'maps']),
    ) as HomepageLiveSnapshot['configuration']['homepage']['published']['sectionVisibility']
    configuration.homepage.published.hero.ctaLink = '//evil.example/path'
    configuration.system.address = ''
    configuration.system.map.label = ''
    homepageState.snapshot = {
      configuration,
      fund: null,
      agendas: [],
      aspirations: [],
      announcements: [],
      gallery: null,
      story: { vision: '', missions: [], updatedAt: '2026-08-11T00:00:00Z', timeline: [] },
      statistics: { totalHouses: 0, occupiedHouses: 0, agendasThisYear: 0, completedActivities: 0, completedAspirations: 0 },
      warnings: [],
    } satisfies HomepageLiveSnapshot

    render(<MemoryRouter><HomePage /></MemoryRouter>)

    expect(screen.getByRole('link', { name: 'Gulir ke konten homepage' })).toHaveAttribute('href', '#homepage-agenda')
    expect(document.querySelector('#homepage-funds')).not.toBeInTheDocument()
    expect(document.querySelector('#homepage-agenda')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Nirwana Residence Blok D' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Sampaikan Aspirasi/ })).toHaveAttribute('href', '/aspirasi')
  })

  it('mounts the Google Maps iframe only when its section approaches the viewport', () => {
    let callback: IntersectionObserverCallback = () => undefined
    const disconnect = vi.fn()
    const observe = vi.fn()
    class IntersectionObserverMock {
      constructor(nextCallback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        callback = nextCallback
        expect(options?.rootMargin).toBe('320px 0px')
      }
      disconnect = disconnect
      observe = observe
      takeRecords = () => []
      unobserve = vi.fn()
      root = null
      rootMargin = '320px 0px'
      thresholds = [0]
    }
    vi.stubGlobal('IntersectionObserver', IntersectionObserverMock)

    render(<DeferredMapEmbed address="Nirwana Residence Blok D" embedUrl="https://www.google.com/maps/embed?pb=test" label="Blok D" />)

    expect(screen.queryByTitle('Peta Blok D')).not.toBeInTheDocument()
    expect(screen.getByText('Nirwana Residence Blok D')).toBeInTheDocument()
    expect(observe).toHaveBeenCalledOnce()

    act(() => {
      callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
    })

    expect(screen.getByTitle('Peta Blok D')).toHaveAttribute('src', 'https://www.google.com/maps/embed?pb=test')
    expect(disconnect).toHaveBeenCalled()
  })

  it('lazy-loads the latest gallery cover below the fold', () => {
    const configuration = structuredClone(fallbackConfiguration)
    configuration.homepage.published.sectionVisibility = Object.fromEntries(
      homepageSectionKeys.map((section) => [section, section === 'gallery']),
    ) as HomepageLiveSnapshot['configuration']['homepage']['published']['sectionVisibility']
    const cover: MediaAsset = {
      id: 'cover-1',
      storageBucket: 'dconnect-public',
      storagePath: 'gallery/cover-1/large.webp',
      variantPaths: { thumbnail: 'gallery/cover-1/thumbnail.webp', medium: 'gallery/cover-1/medium.webp', large: 'gallery/cover-1/large.webp' },
      urls: { thumbnail: 'https://media.test/thumbnail.webp', medium: 'https://media.test/medium.webp', large: 'https://media.test/large.webp' },
      mimeType: 'image/webp',
      width: 1600,
      height: 1000,
      fileSize: 120_000,
      sourceFileSize: null,
      originalFilename: null,
      caption: null,
      altText: 'Kerja bakti warga',
      sourceModule: 'gallery',
      isPublic: true,
      uploadedBy: null,
      uploadedAt: '2026-08-15T03:00:00.000Z',
      updatedAt: '2026-08-15T03:00:00.000Z',
      referenceCount: 1,
    }
    homepageState.snapshot = {
      configuration,
      fund: null,
      agendas: [],
      aspirations: [],
      announcements: [],
      gallery: {
        id: 'album-1',
        agendaId: null,
        title: 'Kerja Bakti',
        slug: 'kerja-bakti',
        description: '',
        coverMediaId: cover.id,
        photoCount: 1,
        publishedAt: '2026-08-15T03:00:00.000Z',
        createdAt: '2026-08-15T03:00:00.000Z',
        updatedAt: '2026-08-15T03:00:00.000Z',
        cover,
        items: [],
      },
      story: { vision: '', missions: [], updatedAt: '2026-08-15T03:00:00.000Z', timeline: [] },
      statistics: { totalHouses: 0, occupiedHouses: 0, agendasThisYear: 0, completedActivities: 0, completedAspirations: 0 },
      warnings: [],
    } satisfies HomepageLiveSnapshot

    render(<MemoryRouter><HomePage /></MemoryRouter>)

    expect(screen.getByRole('img', { name: 'Kerja bakti warga' })).toHaveAttribute('loading', 'lazy')
  })

  it('renders the live history timeline with a road that spans every item', () => {
    const configuration = structuredClone(fallbackConfiguration)
    configuration.homepage.published.sectionVisibility = Object.fromEntries(
      homepageSectionKeys.map((section) => [section, section === 'history']),
    ) as HomepageLiveSnapshot['configuration']['homepage']['published']['sectionVisibility']
    homepageState.snapshot = {
      configuration,
      fund: null,
      agendas: [],
      aspirations: [],
      announcements: [],
      gallery: null,
      story: {
        vision: '',
        missions: [],
        updatedAt: '2026-08-15T00:00:00.000Z',
        timeline: [
          { id: 'history-1', month: 7, year: 2022, title: 'Awal pengembangan', description: 'Kawasan mulai dikembangkan.', mediaId: null, sortOrder: 1, isPublic: true, createdAt: '', updatedAt: '', media: null },
          { id: 'history-2', month: 3, year: 2026, title: 'Korling terbentuk', description: 'Koordinator lingkungan mulai dibentuk.', mediaId: null, sortOrder: 2, isPublic: true, createdAt: '', updatedAt: '', media: null },
          { id: 'history-3', month: 6, year: 2026, title: 'Forum warga', description: 'Forum warga mulai berjalan.', mediaId: null, sortOrder: 3, isPublic: true, createdAt: '', updatedAt: '', media: null },
          { id: 'history-4', month: 9, year: 2026, title: 'Website diluncurkan', description: 'Website resmi mulai hadir.', mediaId: null, sortOrder: 4, isPublic: true, createdAt: '', updatedAt: '', media: null },
        ],
      },
      statistics: { totalHouses: 0, occupiedHouses: 0, agendasThisYear: 0, completedActivities: 0, completedAspirations: 0 },
      warnings: [],
    } satisfies HomepageLiveSnapshot

    render(<MemoryRouter><HomePage /></MemoryRouter>)

    expect(document.querySelectorAll('.history-item')).toHaveLength(4)
    expect(document.querySelector('.history-timeline__road')).toBeInTheDocument()
    expect(document.querySelector('.history-road')).not.toBeInTheDocument()
  })
})
