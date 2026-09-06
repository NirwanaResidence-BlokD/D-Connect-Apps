import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MediaLibraryPage } from './MediaLibraryPage'
import { MediaUploadBatchError, type MediaAsset, type MediaService } from './types'

const auth = vi.hoisted(() => ({ isSuperadmin: true }))

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ can: () => true, isSuperadmin: auth.isSuperadmin }) }))

function asset(referenceCount = 0, overrides: Partial<MediaAsset> = {}): MediaAsset {
  return { id:'media-1',storageBucket:'dconnect-public',storagePath:'u/media/a/large.webp',variantPaths:{thumbnail:'u/media/a/thumbnail.webp',medium:'u/media/a/medium.webp',large:'u/media/a/large.webp'},urls:{thumbnail:'https://example.test/thumb.webp',medium:'https://example.test/medium.webp',large:'https://example.test/large.webp'},mimeType:'image/webp',width:1600,height:1200,fileSize:320000,sourceFileSize:2400000,originalFilename:'kerja-bakti.jpg',caption:'Kerja bakti',altText:'Warga membersihkan taman',sourceModule:'media',isPublic:true,uploadedBy:'user-1',uploadedAt:'2026-08-10T08:00:00Z',updatedAt:'2026-08-10T08:00:00Z',referenceCount,...overrides }
}

function fixture(referenceCount = 0, overrides: Partial<MediaAsset> = {}) {
  const initial = asset(referenceCount, overrides)
  const service: MediaService = { loadLibrary:vi.fn(async()=>[initial]),uploadFiles:vi.fn(async()=>[]),updateMetadata:vi.fn(async(_id,input)=>({...initial,caption:input.caption,altText:input.altText,isPublic:input.isPublic})),softDelete:vi.fn(async()=>undefined),resolveUrls:vi.fn(async()=>initial.urls),resolveManyUrls:vi.fn(async()=>[initial.urls]) }
  return { service }
}

describe('MediaLibraryPage', () => {
  beforeEach(() => {
    auth.isSuperadmin = true
  })

  it('labels usage and card sizes as totals across all optimized variants', async () => {
    const { service } = fixture()
    render(<MediaLibraryPage service={service} />)

    const card = (await screen.findByText('Kerja bakti')).closest('article')
    expect(screen.getByText('Total thumbnail, medium, dan large aktif')).toBeInTheDocument()
    expect(card).not.toBeNull()
    expect(within(card!).getByText('Total 3 variant')).toBeInTheDocument()
    expect(within(card!).getByText('313 KB')).toBeInTheDocument()
  })

  it('requires confirmation before saving caption or alt text changes', async () => {
    const { service } = fixture()
    render(<MediaLibraryPage service={service} />)
    fireEvent.click(await screen.findByRole('button',{name:'Edit'}))
    const dialog = screen.getByRole('dialog',{name:'Edit media'})
    fireEvent.change(within(dialog).getByDisplayValue('Kerja bakti'),{target:{value:'Taman bersih'}})
    fireEvent.click(within(dialog).getByRole('button',{name:'Simpan metadata'}))

    const confirmation = screen.getByRole('alertdialog', { name: 'Simpan perubahan metadata?' })
    expect(service.updateMetadata).not.toHaveBeenCalled()
    expect(within(confirmation).getByText('Caption baru')).toBeInTheDocument()
    expect(within(confirmation).getByText('Taman bersih')).toBeInTheDocument()
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Ya, simpan perubahan' }))

    await waitFor(()=>expect(service.updateMetadata).toHaveBeenCalledWith('media-1',expect.objectContaining({caption:'Taman bersih'})))
    expect(await screen.findByText('Taman bersih')).toBeInTheDocument()
  })

  it('allows a Superadmin to confirm a protected asset visibility change', async () => {
    const { service } = fixture(0, { sourceModule: 'settings', storageBucket: 'dconnect-system' })
    render(<MediaLibraryPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const editor = screen.getByRole('dialog', { name: 'Edit media' })
    fireEvent.click(within(editor).getByRole('checkbox'))
    fireEvent.click(within(editor).getByRole('button', { name: 'Simpan metadata' }))

    const confirmation = screen.getByRole('alertdialog', { name: 'Batasi akses media?' })
    expect(service.updateMetadata).not.toHaveBeenCalled()
    expect(confirmation).toHaveAccessibleDescription('Media tidak lagi tersedia sebagai aset publik mandiri. Konten publik tetap mengikuti aturan referensi server.')
    expect(within(confirmation).getByRole('button', { name: 'Kembali mengedit' })).toHaveFocus()

    fireEvent.click(within(confirmation).getByRole('button', { name: 'Kembali mengedit' }))
    expect(screen.getByRole('dialog', { name: 'Edit media' })).toBeInTheDocument()
    expect(service.updateMetadata).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Simpan metadata' }))
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Batasi akses media?' })).getByRole('button', { name: 'Ya, batasi akses' }))
    await waitFor(() => expect(service.updateMetadata).toHaveBeenCalledWith('media-1', {
      caption: 'Kerja bakti',
      altText: 'Warga membersihkan taman',
      isPublic: false,
    }))
  })

  it.each(['settings', 'homepage', 'system'])('prevents a media manager from editing %s assets', async (sourceModule) => {
    auth.isSuperadmin = false
    const caption = `Aset ${sourceModule}`
    const { service } = fixture(0, { sourceModule, caption })
    render(<MediaLibraryPage service={service} />)

    const card = (await screen.findByText(caption)).closest('article')
    expect(card).not.toBeNull()
    const editButton = within(card!).getByRole('button', { name: 'Edit' })
    expect(editButton).toBeDisabled()
    expect(editButton).toHaveAttribute('title', 'Aset settings, homepage, dan system hanya dapat dikelola oleh Superadmin.')
    expect(within(card!).getByRole('button', { name: 'Trash' })).toBeDisabled()
    expect(screen.queryByRole('option', { name: 'Aset sistem (logo / QRIS)' })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Homepage' })).not.toBeInTheDocument()

    fireEvent.click(editButton)
    expect(screen.queryByRole('dialog', { name: 'Edit media' })).not.toBeInTheDocument()
    expect(service.updateMetadata).not.toHaveBeenCalled()
  })

  it('requires destructive confirmation and disables deletion while referenced', async () => {
    const first = fixture()
    const { unmount } = render(<MediaLibraryPage service={first.service} />)
    const trigger = await screen.findByRole('button',{name:'Trash'})
    trigger.focus()
    fireEvent.click(trigger)
    const alert = screen.getByRole('alertdialog',{name:'Pindahkan media ke Trash?'})
    expect(alert).toContainElement(document.activeElement as HTMLElement)
    expect(first.service.softDelete).not.toHaveBeenCalled()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('alertdialog', { name: 'Pindahkan media ke Trash?' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()

    fireEvent.click(trigger)
    const reopenedAlert = screen.getByRole('alertdialog',{name:'Pindahkan media ke Trash?'})
    fireEvent.click(within(reopenedAlert).getByRole('button',{name:'Ya, pindahkan'}))
    await waitFor(()=>expect(first.service.softDelete).toHaveBeenCalledWith('media-1'))
    unmount()

    const referenced = fixture(2)
    render(<MediaLibraryPage service={referenced.service} />)
    expect(await screen.findByRole('button',{name:'Trash'})).toBeDisabled()
  })

  it('stores settings assets in the system bucket and publishes them', async () => {
    const { service } = fixture()
    const { container } = render(<MediaLibraryPage service={service} />)
    await screen.findByText('Kerja bakti')

    fireEvent.change(screen.getByRole('combobox', { name: 'Digunakan untuk' }), {
      target: { value: 'settings' },
    })
    const publicToggle = screen.getByRole('checkbox', { name: /Publik wajib/ })
    expect(publicToggle).toBeChecked()
    expect(publicToggle).toBeDisabled()

    const file = new File(['logo'], 'logo.png', { type: 'image/png' })
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    })

    const confirmation = screen.getByRole('alertdialog', { name: 'Unggah 1 media?' })
    expect(service.uploadFiles).not.toHaveBeenCalled()
    expect(within(confirmation).getByText('logo.png')).toBeInTheDocument()
    expect(within(confirmation).getByText('Aset sistem (logo / QRIS)')).toBeInTheDocument()
    expect(within(confirmation).getByText('Publik')).toBeInTheDocument()
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Ya, unggah' }))

    await waitFor(() => expect(service.uploadFiles).toHaveBeenCalledWith(
      [file],
      { sourceModule: 'settings', bucket: 'dconnect-system', isPublic: true },
      expect.any(Function),
    ))
  })

  it('surfaces media registered before a later batch item fails', async () => {
    const { service } = fixture()
    const uploaded = { ...asset(), id: 'media-partial', caption: null, originalFilename: 'pertama.jpg' }
    vi.mocked(service.uploadFiles).mockRejectedValue(new MediaUploadBatchError(
      'Format gambar tidak didukung.',
      [uploaded],
      'kedua.gif',
      2,
    ))
    const { container } = render(<MediaLibraryPage service={service} />)
    await screen.findByText('Kerja bakti')

    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [
        new File(['foto'], 'pertama.jpg', { type: 'image/jpeg' }),
        new File(['rusak'], 'kedua.gif', { type: 'image/gif' }),
      ] },
    })
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Unggah 2 media?' })).getByRole('button', { name: 'Ya, unggah' }))

    expect(await screen.findByText('1 dari 2 media berhasil diunggah.')).toBeInTheDocument()
    expect(screen.getByText('Upload berhenti pada kedua.gif: Format gambar tidak didukung.')).toBeInTheDocument()
    expect(screen.getByText('pertama.jpg')).toBeInTheDocument()
  })
})
