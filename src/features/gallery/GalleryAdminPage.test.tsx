import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { GalleryAdminPage } from './GalleryAdminPage'
import type { GalleryService, GallerySnapshot } from './types'
import { MediaUploadBatchError, type MediaAsset } from '../media/types'

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ can: () => true }) }))

const media: MediaAsset = {id:'m1',storageBucket:'dconnect-public',storagePath:'u/gallery/a/large.webp',variantPaths:{thumbnail:'u/gallery/a/thumbnail.webp',medium:'u/gallery/a/medium.webp',large:'u/gallery/a/large.webp'},urls:{thumbnail:'https://example.test/t.webp',medium:'https://example.test/m.webp',large:'https://example.test/l.webp'},mimeType:'image/webp',width:1600,height:1000,fileSize:300000,sourceFileSize:2000000,originalFilename:'warga.jpg',caption:null,altText:'Kegiatan warga',sourceModule:'gallery',isPublic:false,uploadedBy:'u1',uploadedAt:'2026-08-10T00:00:00Z',updatedAt:'2026-08-10T00:00:00Z',referenceCount:1}
const uploadedMedia: MediaAsset = {
  ...media,
  id: 'm-uploaded',
  storagePath: 'u/gallery/uploaded/large.webp',
  variantPaths: {
    thumbnail: 'u/gallery/uploaded/thumbnail.webp',
    medium: 'u/gallery/uploaded/medium.webp',
    large: 'u/gallery/uploaded/large.webp',
  },
  referenceCount: 0,
}
const discardedUploadedMedia: MediaAsset = {
  ...uploadedMedia,
  id: 'm-discarded',
  storagePath: 'u/gallery/discarded/large.webp',
  variantPaths: {
    thumbnail: 'u/gallery/discarded/thumbnail.webp',
    medium: 'u/gallery/discarded/medium.webp',
    large: 'u/gallery/discarded/large.webp',
  },
  altText: 'Foto dilepas',
}

function fixture() {
  const snapshot: GallerySnapshot = { agendas:[],albums:[{id:'a1',agendaId:null,title:'Kerja Bakti',slug:'kerja-bakti',description:'Dokumentasi kerja bakti.',coverMediaId:'m1',visibility:'public',maxPhotos:null,publishedAt:'2026-08-10T00:00:00Z',createdAt:'2026-08-10T00:00:00Z',updatedAt:'2026-08-10T00:00:00Z',items:[{id:'i1',albumId:'a1',mediaId:'m1',caption:'Pagi bersama',sortOrder:0,media}]}] }
  const service: GalleryService = {loadSnapshot:vi.fn(async()=>snapshot),saveAlbum:vi.fn(async()=>undefined),softDeleteAlbum:vi.fn(async()=>undefined),setVisibilityBulk:vi.fn(async()=>undefined),uploadPhotos:vi.fn(async()=>[media]),discardUploadedAsset:vi.fn(async()=>undefined)}
  return {service}
}

describe('GalleryAdminPage', () => {
  it('closes only the top confirmation on Escape and restores focus to the editor', async () => {
    const { service } = fixture()
    render(<GalleryAdminPage service={service} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Buat album' }))
    const editor = screen.getByRole('dialog', { name: 'Buat album baru' })
    fireEvent.change(within(editor).getByLabelText('Judul album'), { target: { value: 'Rapat Warga' } })
    const reviewButton = within(editor).getByRole('button', { name: 'Tinjau & simpan' })
    reviewButton.focus()
    fireEvent.click(reviewButton)

    expect(screen.getByRole('dialog', { name: 'Simpan perubahan album?' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog', { name: 'Simpan perubahan album?' })).not.toBeInTheDocument()
    expect(editor).toBeInTheDocument()
    expect(reviewButton).toHaveFocus()
  })

  it('reviews a new album before writing it', async () => {
    const {service}=fixture(); render(<GalleryAdminPage service={service}/>)
    fireEvent.click(await screen.findByRole('button',{name:'Buat album'}))
    const editor=screen.getByRole('dialog',{name:'Buat album baru'})
    fireEvent.change(within(editor).getByLabelText('Judul album'),{target:{value:'Rapat Warga'}})
    fireEvent.click(within(editor).getByRole('button',{name:'Tinjau & simpan'}))
    expect(service.saveAlbum).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button',{name:'Ya, simpan'}))
    await waitFor(()=>expect(service.saveAlbum).toHaveBeenCalledWith(null,expect.objectContaining({title:'Rapat Warga',slug:'rapat-warga',visibility:'draft'})))
  })

  it('does not clean session photos after a successful album save', async () => {
    const { service } = fixture()
    vi.mocked(service.uploadPhotos).mockResolvedValue([uploadedMedia])
    const { container } = render(<GalleryAdminPage service={service} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Buat album' }))
    const editor = screen.getByRole('dialog', { name: 'Buat album baru' })
    fireEvent.change(within(editor).getByLabelText('Judul album'), { target: { value: 'Rapat Warga' } })
    const fileInput = container.querySelector<HTMLInputElement>('.gallery-editor input[type="file"]')
    fireEvent.change(fileInput!, { target: { files: [new File(['foto'], 'baru.jpg', { type: 'image/jpeg' })] } })
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Unggah 1 media?' })).getByRole('button', { name: 'Ya, unggah' }))
    await within(editor).findByRole('img', { name: 'Kegiatan warga' })

    fireEvent.click(within(editor).getByRole('button', { name: 'Tinjau & simpan' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ya, simpan' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buat album baru' })).not.toBeInTheDocument())
    expect(service.discardUploadedAsset).not.toHaveBeenCalled()
  })

  it('confirms soft deletion of an album', async () => {
    const {service}=fixture(); render(<GalleryAdminPage service={service}/>)
    fireEvent.click(await screen.findByRole('button',{name:'Trash'}))
    const alert=screen.getByRole('alertdialog',{name:'Pindahkan album ke Trash?'})
    fireEvent.click(within(alert).getByRole('button',{name:'Ya, pindahkan'}))
    await waitFor(()=>expect(service.softDeleteAlbum).toHaveBeenCalledWith('a1'))
  })

  it('confirms bulk publication state before updating selected albums', async () => {
    const {service}=fixture()
    const snapshot = await service.loadSnapshot()
    vi.mocked(service.loadSnapshot).mockResolvedValue({ ...snapshot, albums: [...snapshot.albums, { ...snapshot.albums[0], id: 'a2', title: 'Posyandu', slug: 'posyandu', visibility: 'draft', publishedAt: null }] })
    render(<GalleryAdminPage service={service}/> )
    fireEvent.click(await screen.findByRole('checkbox',{name:'Pilih semua album'}))
    fireEvent.click(screen.getByRole('button',{name:'Publikasikan'}))
    expect(service.setVisibilityBulk).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('alertdialog',{name:'Publikasikan 2 album?'})).getByRole('button',{name:'Ya, publikasikan'}))
    await waitFor(()=>expect(service.setVisibilityBulk).toHaveBeenCalledWith(['a1','a2'],'public'))
  })

  it('keeps successful photos linked to the draft when a later upload fails', async () => {
    const { service } = fixture()
    vi.mocked(service.uploadPhotos).mockRejectedValue(new MediaUploadBatchError(
      'Format gambar kedua tidak didukung.',
      [media],
      'rusak.gif',
      2,
    ))
    const { container } = render(<GalleryAdminPage service={service} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Buat album' }))
    const editor = screen.getByRole('dialog', { name: 'Buat album baru' })
    fireEvent.change(within(editor).getByLabelText('Judul album'), { target: { value: 'Rapat Warga' } })
    const fileInput = container.querySelector<HTMLInputElement>('.gallery-editor input[type="file"]')
    expect(fileInput).not.toBeNull()
    fireEvent.change(fileInput!, { target: { files: [
      new File(['foto'], 'warga.jpg', { type: 'image/jpeg' }),
      new File(['rusak'], 'rusak.gif', { type: 'image/gif' }),
    ] } })

    expect(service.uploadPhotos).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Unggah 2 media?' })).getByRole('button', { name: 'Ya, unggah' }))

    expect(await within(editor).findByText('1 dari 2 foto berhasil ditambahkan. Upload berhenti pada rusak.gif: Format gambar kedua tidak didukung.')).toBeInTheDocument()
    expect(within(editor).getByRole('img', { name: 'Kegiatan warga' })).toHaveAttribute('src', media.urls.thumbnail)
    expect(within(editor).getByText('1 foto')).toBeInTheDocument()

    fireEvent.click(within(editor).getByRole('button', { name: 'Tinjau & simpan' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ya, simpan' }))
    await waitFor(() => expect(service.saveAlbum).toHaveBeenCalledWith(null, expect.objectContaining({
      coverMediaId: media.id,
      items: [{ mediaId: media.id, caption: '' }],
    })))
  })

  it('keeps a failed save open and cleans only session uploads when the editor is finally cancelled', async () => {
    const { service } = fixture()
    vi.mocked(service.uploadPhotos).mockResolvedValue([uploadedMedia])
    vi.mocked(service.saveAlbum).mockRejectedValueOnce(new Error('Album belum dapat disimpan.'))
    const { container } = render(<StrictMode><GalleryAdminPage service={service} /></StrictMode>)

    fireEvent.click(await screen.findByRole('button', { name: 'Buat album' }))
    const editor = screen.getByRole('dialog', { name: 'Buat album baru' })
    fireEvent.change(within(editor).getByLabelText('Judul album'), { target: { value: 'Rapat Warga' } })
    const fileInput = container.querySelector<HTMLInputElement>('.gallery-editor input[type="file"]')
    fireEvent.change(fileInput!, { target: { files: [new File(['foto'], 'baru.jpg', { type: 'image/jpeg' })] } })
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Unggah 1 media?' })).getByRole('button', { name: 'Ya, unggah' }))
    await within(editor).findByRole('img', { name: 'Kegiatan warga' })

    fireEvent.click(within(editor).getByRole('button', { name: 'Tinjau & simpan' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ya, simpan' }))

    expect(await screen.findByText('Album belum dapat disimpan.')).toBeInTheDocument()
    expect(editor).toBeInTheDocument()
    expect(service.discardUploadedAsset).not.toHaveBeenCalled()

    const failedEditor = screen.getByRole('dialog', { name: 'Buat album baru' })
    await waitFor(() => expect(within(failedEditor).getByRole('button', { name: 'Batal' })).toBeEnabled())
    fireEvent.click(within(failedEditor).getByRole('button', { name: 'Batal' }))
    await waitFor(() => expect(service.discardUploadedAsset).toHaveBeenCalledWith(uploadedMedia.id))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buat album baru' })).not.toBeInTheDocument())
  })

  it('cleans removed session photos before saving the remaining album items', async () => {
    const { service } = fixture()
    vi.mocked(service.uploadPhotos).mockResolvedValue([uploadedMedia, discardedUploadedMedia])
    let finishCleanup!: () => void
    vi.mocked(service.discardUploadedAsset).mockImplementation(() => new Promise<void>((resolve) => {
      finishCleanup = resolve
    }))
    const { container } = render(<GalleryAdminPage service={service} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Buat album' }))
    const editor = screen.getByRole('dialog', { name: 'Buat album baru' })
    fireEvent.change(within(editor).getByLabelText('Judul album'), { target: { value: 'Rapat Warga' } })
    const fileInput = container.querySelector<HTMLInputElement>('.gallery-editor input[type="file"]')
    fireEvent.change(fileInput!, { target: { files: [
      new File(['satu'], 'satu.jpg', { type: 'image/jpeg' }),
      new File(['dua'], 'dua.jpg', { type: 'image/jpeg' }),
    ] } })
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Unggah 2 media?' })).getByRole('button', { name: 'Ya, unggah' }))

    const discardedImage = await within(editor).findByRole('img', { name: 'Foto dilepas' })
    fireEvent.click(within(discardedImage.closest('article') as HTMLElement).getByRole('button', { name: 'Lepaskan foto' }))
    fireEvent.click(within(editor).getByRole('button', { name: 'Tinjau & simpan' }))

    await waitFor(() => expect(service.discardUploadedAsset).toHaveBeenCalledWith(discardedUploadedMedia.id))
    expect(editor).toHaveAttribute('inert')
    expect(service.discardUploadedAsset).not.toHaveBeenCalledWith(uploadedMedia.id)
    finishCleanup()
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Simpan perubahan album?' })).getByRole('button', { name: 'Ya, simpan' }))
    await waitFor(() => expect(service.saveAlbum).toHaveBeenCalledWith(null, expect.objectContaining({
      coverMediaId: uploadedMedia.id,
      items: [{ mediaId: uploadedMedia.id, caption: '' }],
    })))
  })

  it('does not delete media that was already attached when an edit is cancelled', async () => {
    const { service } = fixture()
    render(<GalleryAdminPage service={service} />)

    const title = await screen.findByText('Kerja Bakti')
    fireEvent.click(within(title.closest('article') as HTMLElement).getByRole('button', { name: 'Edit album' }))
    const editor = screen.getByRole('dialog', { name: 'Edit album' })
    fireEvent.click(within(editor).getByRole('button', { name: 'Batal' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit album' })).not.toBeInTheDocument())
    expect(service.discardUploadedAsset).not.toHaveBeenCalled()
  })
})
