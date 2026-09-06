import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { HistoryAdminPage } from './HistoryAdminPage'
import type { HistoryService, HistoryTimelineItem } from './types'
import type { MediaAsset } from '../media/types'

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ can: () => true }) }))

const item: HistoryTimelineItem={id:'h1',month:8,year:2024,title:'Awal kebersamaan',description:'Warga mulai membangun kebersamaan lingkungan.',mediaId:null,sortOrder:0,isPublic:true,createdAt:'2026-08-10T00:00:00Z',updatedAt:'2026-08-10T00:00:00Z',media:null}
const media: MediaAsset={id:'m1',storageBucket:'dconnect-public',storagePath:'u/history/a/large.webp',variantPaths:{thumbnail:'u/history/a/thumbnail.webp',medium:'u/history/a/medium.webp',large:'u/history/a/large.webp'},urls:{thumbnail:'https://example.test/t.webp',medium:'https://example.test/m.webp',large:'https://example.test/l.webp'},mimeType:'image/webp',width:1600,height:1000,fileSize:300000,sourceFileSize:2000000,originalFilename:'sejarah.jpg',caption:null,altText:'Momen sejarah',sourceModule:'history',isPublic:false,uploadedBy:'u1',uploadedAt:'2026-08-10T00:00:00Z',updatedAt:'2026-08-10T00:00:00Z',referenceCount:0}
const replacementMedia: MediaAsset={...media,id:'m2',storagePath:'u/history/b/large.webp',variantPaths:{thumbnail:'u/history/b/thumbnail.webp',medium:'u/history/b/medium.webp',large:'u/history/b/large.webp'},altText:'Momen pengganti'}
const attachedItem: HistoryTimelineItem = { ...item, mediaId: media.id, media: { ...media, referenceCount: 1 } }
function fixture(){const service:HistoryService={load:vi.fn(async()=>[item]),save:vi.fn(async()=>undefined),reorder:vi.fn(async()=>undefined),softDelete:vi.fn(async()=>undefined),uploadVisual:vi.fn(async()=>{throw new Error('unused')}),discardUploadedAsset:vi.fn(async()=>undefined)};return{service}}

describe('HistoryAdminPage',()=>{
  it('reviews a timeline item before saving',async()=>{
    const{service}=fixture();render(<HistoryAdminPage service={service}/>)
    fireEvent.click(await screen.findByRole('button',{name:'Tambah momen'}))
    const dialog=screen.getByRole('dialog',{name:'Tambah momen sejarah'})
    fireEvent.change(within(dialog).getByLabelText('Judul'),{target:{value:'Pos ronda pertama'}})
    fireEvent.change(within(dialog).getByLabelText(/^Deskripsi/),{target:{value:'Warga membangun pos ronda pertama secara gotong royong.'}})
    fireEvent.click(within(dialog).getByRole('button',{name:'Tinjau & simpan'}))
    expect(service.save).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button',{name:'Ya, simpan'}))
    await waitFor(()=>expect(service.save).toHaveBeenCalledWith(null,expect.objectContaining({title:'Pos ronda pertama',isPublic:true})))
  })
  it('requires confirmation before soft deletion',async()=>{
    const{service}=fixture();render(<HistoryAdminPage service={service}/>)
    const timeline=await screen.findByText('Awal kebersamaan')
    const article=timeline.closest('article') as HTMLElement
    fireEvent.click(within(article).getAllByRole('button').at(-1)!)
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button',{name:'Ya, pindahkan'}))
    await waitFor(()=>expect(service.softDelete).toHaveBeenCalledWith('h1'))
  })
  it('appends after the highest live sort order when the timeline has gaps',async()=>{
    const{service}=fixture()
    vi.mocked(service.load).mockResolvedValueOnce([
      item,
      {...item,id:'h3',title:'Momen ketiga',sortOrder:2},
    ])
    render(<HistoryAdminPage service={service}/>)
    fireEvent.click(await screen.findByRole('button',{name:'Tambah momen'}))
    const dialog=screen.getByRole('dialog',{name:'Tambah momen sejarah'})
    fireEvent.change(within(dialog).getByLabelText('Judul'),{target:{value:'Momen lanjutan'}})
    fireEvent.change(within(dialog).getByLabelText(/^Deskripsi/),{target:{value:'Timeline dilanjutkan setelah item sebelumnya dihapus.'}})
    fireEvent.click(within(dialog).getByRole('button',{name:'Tinjau & simpan'}))
    fireEvent.click(screen.getByRole('button',{name:'Ya, simpan'}))
    await waitFor(()=>expect(service.save).toHaveBeenCalledWith(null,expect.objectContaining({sortOrder:3})))
  })
  it('confirms a visual upload before writing media',async()=>{
    const{service}=fixture()
    vi.mocked(service.uploadVisual).mockResolvedValue(media)
    const{container}=render(<HistoryAdminPage service={service}/>)
    fireEvent.click(await screen.findByRole('button',{name:'Tambah momen'}))
    const fileInput=container.querySelector<HTMLInputElement>('.history-editor input[type="file"]')
    expect(fileInput).not.toBeNull()
    fireEvent.change(fileInput!,{target:{files:[new File(['foto'],'sejarah.jpg',{type:'image/jpeg'})]}})

    expect(service.uploadVisual).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('alertdialog',{name:'Unggah 1 media?'})).getByRole('button',{name:'Ya, unggah'}))

    await waitFor(()=>expect(service.uploadVisual).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('img',{name:'Momen sejarah'})).toHaveAttribute('src',media.urls.medium)
  })
  it('does not clean a session visual after a successful save',async()=>{
    const{service}=fixture()
    vi.mocked(service.uploadVisual).mockResolvedValue(media)
    const{container}=render(<HistoryAdminPage service={service}/>)

    fireEvent.click(await screen.findByRole('button',{name:'Tambah momen'}))
    const dialog=screen.getByRole('dialog',{name:'Tambah momen sejarah'})
    fireEvent.change(within(dialog).getByLabelText('Judul'),{target:{value:'Pos ronda pertama'}})
    fireEvent.change(within(dialog).getByLabelText(/^Deskripsi/),{target:{value:'Warga membangun pos ronda pertama secara gotong royong.'}})
    const fileInput=container.querySelector<HTMLInputElement>('.history-editor input[type="file"]')
    fireEvent.change(fileInput!,{target:{files:[new File(['foto'],'sejarah.jpg',{type:'image/jpeg'})]}})
    fireEvent.click(within(screen.getByRole('alertdialog',{name:'Unggah 1 media?'})).getByRole('button',{name:'Ya, unggah'}))
    await within(dialog).findByRole('img',{name:'Momen sejarah'})

    fireEvent.click(within(dialog).getByRole('button',{name:'Tinjau & simpan'}))
    fireEvent.click(screen.getByRole('button',{name:'Ya, simpan'}))
    await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Tambah momen sejarah'})).not.toBeInTheDocument())
    expect(service.discardUploadedAsset).not.toHaveBeenCalled()
  })
  it('keeps a failed save open and cleans the new visual when the editor is finally cancelled',async()=>{
    const{service}=fixture()
    vi.mocked(service.uploadVisual).mockResolvedValue(media)
    vi.mocked(service.save).mockRejectedValueOnce(new Error('Momen belum dapat disimpan.'))
    const{container}=render(<StrictMode><HistoryAdminPage service={service}/></StrictMode>)

    fireEvent.click(await screen.findByRole('button',{name:'Tambah momen'}))
    const dialog=screen.getByRole('dialog',{name:'Tambah momen sejarah'})
    fireEvent.change(within(dialog).getByLabelText('Judul'),{target:{value:'Pos ronda pertama'}})
    fireEvent.change(within(dialog).getByLabelText(/^Deskripsi/),{target:{value:'Warga membangun pos ronda pertama secara gotong royong.'}})
    const fileInput=container.querySelector<HTMLInputElement>('.history-editor input[type="file"]')
    fireEvent.change(fileInput!,{target:{files:[new File(['foto'],'sejarah.jpg',{type:'image/jpeg'})]}})
    fireEvent.click(within(screen.getByRole('alertdialog',{name:'Unggah 1 media?'})).getByRole('button',{name:'Ya, unggah'}))
    await within(dialog).findByRole('img',{name:'Momen sejarah'})

    fireEvent.click(within(dialog).getByRole('button',{name:'Tinjau & simpan'}))
    fireEvent.click(screen.getByRole('button',{name:'Ya, simpan'}))

    expect(await screen.findByText('Momen belum dapat disimpan.')).toBeInTheDocument()
    expect(dialog).toBeInTheDocument()
    expect(service.discardUploadedAsset).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button',{name:'Batal'}))
    await waitFor(()=>expect(service.discardUploadedAsset).toHaveBeenCalledWith(media.id))
    await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Tambah momen sejarah'})).not.toBeInTheDocument())
  })
  it('cleans a replaced session visual before saving the active replacement',async()=>{
    const{service}=fixture()
    vi.mocked(service.uploadVisual).mockResolvedValueOnce(media).mockResolvedValueOnce(replacementMedia)
    let finishCleanup!:()=>void
    vi.mocked(service.discardUploadedAsset).mockImplementation(()=>new Promise<void>((resolve)=>{finishCleanup=resolve}))
    const{container}=render(<HistoryAdminPage service={service}/>)

    fireEvent.click(await screen.findByRole('button',{name:'Tambah momen'}))
    const dialog=screen.getByRole('dialog',{name:'Tambah momen sejarah'})
    fireEvent.change(within(dialog).getByLabelText('Judul'),{target:{value:'Pos ronda pertama'}})
    fireEvent.change(within(dialog).getByLabelText(/^Deskripsi/),{target:{value:'Warga membangun pos ronda pertama secara gotong royong.'}})
    const fileInput=container.querySelector<HTMLInputElement>('.history-editor input[type="file"]')
    fireEvent.change(fileInput!,{target:{files:[new File(['awal'],'awal.jpg',{type:'image/jpeg'})]}})
    fireEvent.click(within(screen.getByRole('alertdialog',{name:'Unggah 1 media?'})).getByRole('button',{name:'Ya, unggah'}))
    await within(dialog).findByRole('img',{name:'Momen sejarah'})

    fireEvent.click(within(dialog).getByRole('button',{name:'Ganti visual'}))
    fireEvent.change(fileInput!,{target:{files:[new File(['baru'],'baru.jpg',{type:'image/jpeg'})]}})
    fireEvent.click(within(screen.getByRole('alertdialog',{name:'Unggah 1 media?'})).getByRole('button',{name:'Ya, unggah'}))
    await within(dialog).findByRole('img',{name:'Momen pengganti'})
    fireEvent.click(within(dialog).getByRole('button',{name:'Tinjau & simpan'}))

    await waitFor(()=>expect(service.discardUploadedAsset).toHaveBeenCalledWith(media.id))
    expect(dialog).toHaveAttribute('inert')
    expect(service.discardUploadedAsset).not.toHaveBeenCalledWith(replacementMedia.id)
    finishCleanup()
    fireEvent.click(within(await screen.findByRole('dialog',{name:'Simpan momen sejarah?'})).getByRole('button',{name:'Ya, simpan'}))
    await waitFor(()=>expect(service.save).toHaveBeenCalledWith(null,expect.objectContaining({mediaId:replacementMedia.id})))
  })
  it('does not delete an existing visual when an edit is cancelled',async()=>{
    const{service}=fixture()
    vi.mocked(service.load).mockResolvedValue([attachedItem])
    render(<HistoryAdminPage service={service}/>)

    const title=await screen.findByText('Awal kebersamaan')
    fireEvent.click(within(title.closest('article') as HTMLElement).getByRole('button',{name:'Edit'}))
    const dialog=screen.getByRole('dialog',{name:'Edit momen sejarah'})
    fireEvent.click(within(dialog).getByRole('button',{name:'Batal'}))

    await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Edit momen sejarah'})).not.toBeInTheDocument())
    expect(service.discardUploadedAsset).not.toHaveBeenCalled()
  })
})
