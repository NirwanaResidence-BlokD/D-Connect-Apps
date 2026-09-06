import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { emptyVisibility } from '../settingsDomain'
import { loadPublicSiteConfiguration, useSharedPublicSiteConfiguration } from '../publicSiteConfigurationStore'
import { homepageSectionKeys, type PublicSiteConfiguration, type PublicSiteDataService } from '../types'
import { PublicMaintenanceGate } from './PublicMaintenanceGate'
import { LivePublicBrandMark } from './PublicBrandMark'
import { LivePublicSiteFooter } from './PublicSiteFooter'
import { SystemInformationPublicPage } from './SystemInformationPublicPage'

function configuration(maintenanceMode: boolean): PublicSiteConfiguration {
  return {
    homepage: { published: { hero: { heading: 'D-Connect', tagline: 'Blok D', description: 'Portal warga', platformDescription: 'Platform resmi', ctaText: 'Masuk', ctaLink: '/aspirasi' }, sectionOrder: [...homepageSectionKeys], sectionVisibility: emptyVisibility(), vision: 'Terhubung', missions: ['Transparan'] }, publishedAt: '2026-08-11T00:00:00Z' },
    system: { systemName: 'D-Connect', tagline: 'Platform warga', logo: null, address: 'Nirwana Residence Blok D', map: { label: '', embedUrl: '', externalUrl: '', latitude: null, longitude: null }, defaultQris: null, defaultDana: { number: '', accountName: '', label: '' }, defaultBank: { bankName: '', accountNumber: '', virtualAccount: '', accountName: '', label: '' }, footerText: 'Dari warga untuk warga', socialLinks: [], maintenanceMode, updatedAt: '2026-08-11T00:00:00Z' },
    information: { systemName: 'D-Connect', version: 'v1.2.0', lastUpdate: '2026-08-11', note: 'Built With Love', updatedAt: '2026-08-11T00:00:00Z' },
  }
}

function service(maintenanceMode: boolean): PublicSiteDataService {
  return { load: vi.fn(async () => configuration(maintenanceMode)), createMediaUrl: vi.fn(async () => null) }
}

describe('public settings integration', () => {
  it('holds public content while maintenance configuration is loading', () => {
    const pendingService: PublicSiteDataService = {
      load: vi.fn(() => new Promise<PublicSiteConfiguration>(() => undefined)),
      createMediaUrl: vi.fn(async () => null),
    }

    render(<MemoryRouter><PublicMaintenanceGate service={pendingService}><div>Homepage live</div></PublicMaintenanceGate></MemoryRouter>)

    expect(screen.getByRole('status')).toHaveTextContent('Memeriksa status layanan')
    expect(screen.queryByText('Homepage live')).not.toBeInTheDocument()
  })

  it('shows a safe retry state when the initial configuration load fails', async () => {
    const recoveringService: PublicSiteDataService = {
      load: vi.fn()
        .mockRejectedValueOnce(new Error('network unavailable'))
        .mockResolvedValueOnce(configuration(false)),
      createMediaUrl: vi.fn(async () => null),
    }

    render(<MemoryRouter><PublicMaintenanceGate service={recoveringService}><div>Homepage live</div></PublicMaintenanceGate></MemoryRouter>)

    const retry = await screen.findByRole('button', { name: 'Coba lagi' })
    expect(screen.getByRole('alert')).toHaveTextContent('Website belum dapat dibuka')
    expect(screen.queryByText('Homepage live')).not.toBeInTheDocument()
    retry.click()

    expect(await screen.findByText('Homepage live')).toBeInTheDocument()
    expect(recoveringService.load).toHaveBeenCalledTimes(2)
  })

  it('blocks only wrapped public content while maintenance mode is active', async () => {
    render(<MemoryRouter><PublicMaintenanceGate service={service(true)}><div>Homepage live</div></PublicMaintenanceGate></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: /sedang dirapikan/ })).toBeInTheDocument()
    expect(screen.queryByText('Homepage live')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Masuk sebagai pengurus/ })).toHaveAttribute('href', '/login')
  })

  it('keeps maintenance active when a cached configuration refresh fails', async () => {
    const refreshingService: PublicSiteDataService = {
      load: vi.fn()
        .mockResolvedValueOnce(configuration(true))
        .mockRejectedValueOnce(new Error('refresh failed')),
      createMediaUrl: vi.fn(async () => null),
    }

    function RefreshControl() {
      const { error, reload } = useSharedPublicSiteConfiguration(refreshingService)
      return <><button onClick={() => void reload()} type="button">Refresh configuration</button>{error ? <span>Refresh failed</span> : null}</>
    }

    render(
      <MemoryRouter>
        <RefreshControl />
        <PublicMaintenanceGate service={refreshingService}><div>Homepage live</div></PublicMaintenanceGate>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: /sedang dirapikan/ })).toBeInTheDocument()
    screen.getByRole('button', { name: 'Refresh configuration' }).click()

    expect(await screen.findByText('Refresh failed')).toBeInTheDocument()
    expect(refreshingService.load).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('heading', { name: /sedang dirapikan/ })).toBeInTheDocument()
    expect(screen.queryByText('Homepage live')).not.toBeInTheDocument()
  })

  it('renders live version and note on the public System Information page', async () => {
    render(<SystemInformationPublicPage service={service(false)} />)
    expect((await screen.findAllByText('v1.2.0')).length).toBeGreaterThan(0)
    expect(screen.getByText('Built With Love')).toBeInTheDocument()
  })

  it('shares one configuration request across the public gate, brand, and footer', async () => {
    const sharedService = service(false)
    await loadPublicSiteConfiguration(sharedService)
    render(
      <MemoryRouter>
        <PublicMaintenanceGate service={sharedService}>
          <LivePublicBrandMark service={sharedService} />
          <LivePublicSiteFooter service={sharedService} />
        </PublicMaintenanceGate>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Dari warga untuk warga')).toBeInTheDocument()
    await waitFor(() => expect(sharedService.load).toHaveBeenCalledOnce())
  })
})
