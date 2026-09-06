import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemSettingsPage } from './SystemSettingsPage'
import type { MediaChoice, SystemSettingsDataService, SystemSettingsValue } from './types'

const auth = vi.hoisted(() => ({ permissions: new Set(['settings.manage', 'dues.manage']), isSuperadmin: true }))
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ can: (permission?: string) => !permission || auth.permissions.has(permission), isDemo: false, isSuperadmin: auth.isSuperadmin }) }))

function settings(): SystemSettingsValue {
  return {
    systemName: 'D-Connect', tagline: 'Digital Community Platform', logoMediaId: null, address: 'Nirwana Residence Blok D',
    map: { label: '', embedUrl: '', externalUrl: '', latitude: null, longitude: null }, defaultQrisMediaId: null,
    defaultDana: { number: '', accountName: '', label: '' }, defaultBank: { bankName: '', accountNumber: '', virtualAccount: '', accountName: '', label: '' },
    defaultMonthlyCash: 30000, defaultWasteFee: 25000, footerText: 'Ruang digital warga.', socialLinks: [], maintenanceMode: false, updatedAt: '2026-08-11T00:00:00Z',
  }
}

function fixture(mediaChoices: MediaChoice[] = []) {
  let value = settings()
  const service: SystemSettingsDataService = {
    load: vi.fn(async () => ({ settings: structuredClone(value), mediaChoices })),
    save: vi.fn(async (input) => { value = structuredClone(input) }),
  }
  return service
}

describe('SystemSettingsPage', () => {
  beforeEach(() => { auth.permissions = new Set(['settings.manage', 'dues.manage']); auth.isSuperadmin = true })

  it('confirms and saves identity, dues, social, maps, and maintenance fields', async () => {
    const service = fixture()
    render(<SystemSettingsPage service={service} />)
    expect(await screen.findByDisplayValue('D-Connect')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Alamat *'), { target: { value: 'Nirwana Residence, Blok D, Kota Baru' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: /Kas Bulanan/ }), { target: { value: '35000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tambah social link' }))
    fireEvent.change(screen.getByLabelText('Label social 1'), { target: { value: 'Instagram' } })
    fireEvent.change(screen.getByLabelText('URL social 1'), { target: { value: 'https://instagram.com/dconnect' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Website publik aktif/ }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Simpan pengaturan' })[0])
    const dialog = screen.getByRole('alertdialog', { name: 'Simpan pengaturan sistem?' })
    expect(within(dialog).getByText(/website publik akan diaktifkan.*mode pemeliharaan/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan pengaturan' }))
    await waitFor(() => expect(service.save).toHaveBeenCalledWith(expect.objectContaining({ address: 'Nirwana Residence, Blok D, Kota Baru', defaultMonthlyCash: 35000, maintenanceMode: true, socialLinks: [{ label: 'Instagram', url: 'https://instagram.com/dconnect' }] })))
  })

  it('keeps the maintenance toggle Superadmin-only', async () => {
    auth.isSuperadmin = false
    const service = fixture()
    render(<SystemSettingsPage service={service} />)
    expect(await screen.findByDisplayValue('D-Connect')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Website publik aktif/ })).toBeDisabled()
  })

  it('only offers dconnect-system assets for the global logo and QRIS', async () => {
    const systemAsset: MediaChoice = {
      id: 'system-logo', storageBucket: 'dconnect-system', storagePath: 'settings/logo/large.webp',
      caption: 'Logo sistem', altText: 'Logo D-Connect', mimeType: 'image/webp',
    }
    const publicAsset: MediaChoice = {
      id: 'gallery-photo', storageBucket: 'dconnect-public', storagePath: 'gallery/photo/large.webp',
      caption: 'Foto galeri', altText: 'Kegiatan warga', mimeType: 'image/webp',
    }
    render(<SystemSettingsPage service={fixture([systemAsset, publicAsset])} />)

    expect(await screen.findByDisplayValue('D-Connect')).toBeInTheDocument()
    expect(screen.getAllByRole('option', { name: 'Logo sistem' })).toHaveLength(2)
    expect(screen.queryByRole('option', { name: 'Foto galeri' })).not.toBeInTheDocument()
    expect(screen.getByText(/Upload sebagai "Aset sistem/)).toBeInTheDocument()
  })

  it('keeps the official contact input focused while typing a role', async () => {
    const service = fixture()
    service.listOfficialContacts = vi.fn(async () => [{ roleKey: '', label: 'Bendahara', phone: '', isActive: true, sortOrder: 0 }])
    render(<SystemSettingsPage service={service} />)

    const getRoleInput = () => screen.getByPlaceholderText('bendahara')
    const roleInput = await waitFor(() => {
      const input = getRoleInput()
      expect(input).toBeInTheDocument()
      return input
    })
    roleInput.focus()
    for (const value of ['b', 'be', 'ben', 'bendahara']) {
      fireEvent.change(roleInput, { target: { value } })
      expect(roleInput).toHaveValue(value)
      expect(document.activeElement).toBe(roleInput)
    }
  })
})
