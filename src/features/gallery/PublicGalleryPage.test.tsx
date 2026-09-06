import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PublicGalleryPage } from './PublicGalleryPage'
import type { PublicGalleryAlbum, PublicGalleryService } from './types'
import type { MediaAsset } from '../media/types'

const media: MediaAsset = {id:'m1',storageBucket:'dconnect-public',storagePath:'x/large.webp',variantPaths:{thumbnail:'x/t.webp',medium:'x/m.webp',large:'x/l.webp'},urls:{thumbnail:'https://example.test/t.webp',medium:'https://example.test/m.webp',large:'https://example.test/l.webp'},mimeType:'image/webp',width:1600,height:1000,fileSize:300000,sourceFileSize:null,originalFilename:null,caption:null,altText:'Warga berkegiatan',sourceModule:'gallery',isPublic:true,uploadedBy:null,uploadedAt:'2026-08-10T00:00:00Z',updatedAt:'2026-08-10T00:00:00Z',referenceCount:0}
const album: PublicGalleryAlbum = {id:'a1',agendaId:null,title:'Kerja Bakti',slug:'kerja-bakti',description:'Pagi bersih bersama.',coverMediaId:'m1',photoCount:1,publishedAt:'2026-08-10T00:00:00Z',createdAt:'2026-08-10T00:00:00Z',updatedAt:'2026-08-10T00:00:00Z',cover:media,items:[{id:'i1',mediaId:'m1',caption:'Membersihkan taman',sortOrder:0,media}]}
const service: PublicGalleryService = {list:vi.fn(async()=>[album]),getLatest:vi.fn(async()=>album),getBySlug:vi.fn(async slug=>slug===album.slug?album:null)}

describe('PublicGalleryPage',()=>{
  it('loads live album cards from the injected public service',async()=>{
    render(<MemoryRouter initialEntries={['/galeri']}><PublicGalleryPage service={service}/></MemoryRouter>)
    expect(await screen.findByRole('heading',{name:'Kerja Bakti'})).toBeInTheDocument()
    expect(screen.getByText('1 foto')).toBeInTheDocument()
  })
  it('opens optimized detail media in an accessible modal lightbox',async()=>{
    const {container}=render(<MemoryRouter initialEntries={['/galeri/kerja-bakti']}><Routes><Route path="/galeri/:slug" element={<PublicGalleryPage detail service={service}/>}/></Routes></MemoryRouter>)
    const opener=await screen.findByRole('button',{name:'Buka foto 1 dalam lightbox'})
    opener.focus()
    fireEvent.click(opener)
    const dialog=screen.getByRole('dialog',{name:'Lightbox Kerja Bakti'})
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByRole('img',{name:'Warga berkegiatan'})).toHaveAttribute('src',media.urls.large)
    expect(within(dialog).getByRole('button',{name:'Tutup lightbox'})).toHaveFocus()
    expect(document.body).toHaveStyle({overflow:'hidden'})
    expect(container).toHaveAttribute('inert')
    expect(container).toHaveAttribute('aria-hidden','true')

    const lastButton=within(dialog).getByRole('button',{name:'Buka foto 1'})
    lastButton.focus()
    fireEvent.keyDown(lastButton,{key:'Tab'})
    expect(within(dialog).getByRole('button',{name:'Tutup lightbox'})).toHaveFocus()
    fireEvent.keyDown(document.activeElement!,{key:'Tab',shiftKey:true})
    expect(lastButton).toHaveFocus()

    fireEvent.keyDown(lastButton,{key:'Escape'})
    expect(screen.queryByRole('dialog',{name:'Lightbox Kerja Bakti'})).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
    expect(document.body.style.overflow).toBe('')
    expect(container).not.toHaveAttribute('inert')
    expect(container).not.toHaveAttribute('aria-hidden')
  })
})
