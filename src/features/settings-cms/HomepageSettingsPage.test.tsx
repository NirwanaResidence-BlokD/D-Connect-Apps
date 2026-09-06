import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HomepageSettingsPage } from './HomepageSettingsPage'
import { emptyVisibility } from './settingsDomain'
import { homepageSectionKeys, type HomepageEditorValue, type HomepageSettingsDataService, type HomepageSettingsSnapshot } from './types'

const auth = vi.hoisted(() => ({ permissions: new Set(['homepage.manage']) }))
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ can: (permission?: string) => !permission || auth.permissions.has(permission), isDemo: false }) }))

function value(): HomepageEditorValue {
  return {
    hero: { heading: 'Selamat Datang di D-Connect', tagline: 'Platform Blok D', description: 'Deskripsi hero warga.', platformDescription: 'Portal digital resmi warga Blok D.', ctaText: 'Sampaikan Aspirasi', ctaLink: '/aspirasi' },
    sectionOrder: [...homepageSectionKeys],
    sectionVisibility: emptyVisibility(),
    vision: 'Lingkungan aman, harmonis, dan terhubung.',
    missions: ['Transparansi informasi', 'Partisipasi warga'],
  }
}

function fixture() {
  let snapshot: HomepageSettingsSnapshot = { published: value(), draft: null, updatedAt: '2026-08-11T00:00:00Z', publishedAt: '2026-08-11T00:00:00Z' }
  const service: HomepageSettingsDataService = {
    load: vi.fn(async () => structuredClone(snapshot)),
    saveDraft: vi.fn(async (input) => { snapshot = { ...snapshot, draft: structuredClone(input), updatedAt: '2026-08-11T01:00:00Z' } }),
    publishDraft: vi.fn(async () => { if (snapshot.draft) snapshot = { ...snapshot, published: structuredClone(snapshot.draft), draft: null, publishedAt: '2026-08-11T02:00:00Z' } }),
    discardDraft: vi.fn(async () => { snapshot = { ...snapshot, draft: null } }),
  }
  return service
}

describe('HomepageSettingsPage', () => {
  beforeEach(() => { auth.permissions = new Set(['homepage.manage']) })

  it('saves a reordered draft, previews it, then publishes with confirmation', async () => {
    const service = fixture()
    render(<HomepageSettingsPage service={service} />)
    expect(await screen.findByDisplayValue('Selamat Datang di D-Connect')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Turunkan Transparansi Dana' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tampilkan Agenda' }))
    fireEvent.change(screen.getByLabelText('Misi 1'), { target: { value: 'Informasi terbuka untuk semua warga' } })
    fireEvent.click(screen.getByRole('button', { name: 'Simpan draft & preview' }))

    const draftDialog = screen.getByRole('alertdialog', { name: 'Simpan perubahan sebagai draft?' })
    fireEvent.click(within(draftDialog).getByRole('button', { name: 'Simpan draft & preview' }))
    await waitFor(() => expect(service.saveDraft).toHaveBeenCalledTimes(1))
    expect(vi.mocked(service.saveDraft).mock.calls[0][0].sectionOrder.slice(0, 2)).toEqual(['agenda', 'funds'])
    expect(vi.mocked(service.saveDraft).mock.calls[0][0].missions).toEqual(['Informasi terbuka untuk semua warga', 'Partisipasi warga'])

    expect(await screen.findByRole('heading', { name: 'Homepage sebelum diterapkan' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Simpan & Terapkan' }))
    const publishDialog = screen.getByRole('alertdialog', { name: 'Terapkan draft ke website publik?' })
    fireEvent.click(within(publishDialog).getByRole('button', { name: 'Ya, terapkan homepage' }))
    await waitFor(() => expect(service.publishDraft).toHaveBeenCalledTimes(1))
  })

  it('hides all mutation controls for view-only access', async () => {
    auth.permissions = new Set()
    render(<HomepageSettingsPage service={fixture()} />)
    expect(await screen.findByDisplayValue('Selamat Datang di D-Connect')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Simpan draft & preview' })).toBeDisabled()
    expect(screen.getByText(/Mode hanya lihat/)).toBeInTheDocument()
  })
})
