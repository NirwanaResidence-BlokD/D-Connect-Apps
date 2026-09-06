import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PublicHistoryPage } from './PublicHistoryPage'
import type { PublicHistoryService } from './types'

vi.mock('../../components/public/Reveal',()=>({Reveal:({children,className}:{children:ReactNode;className?:string})=><div className={className}>{children}</div>}))

const service:PublicHistoryService={load:vi.fn(async()=>({vision:'Lingkungan aman dan saling terhubung.',missions:['Menjaga transparansi bersama.'],updatedAt:'2026-08-10T00:00:00Z',timeline:[{id:'h1',month:8,year:2024,title:'Komunitas terbentuk',description:'Warga mulai menyusun kegiatan lingkungan.',mediaId:null,sortOrder:0,isPublic:true,createdAt:'2026-08-10T00:00:00Z',updatedAt:'2026-08-10T00:00:00Z',media:null}]}))}

describe('PublicHistoryPage',()=>{
  it('renders live vision, missions, and public timeline',async()=>{
    const { container } = render(<PublicHistoryPage service={service}/>)
    expect(await screen.findByText('Lingkungan aman dan saling terhubung.')).toBeInTheDocument()
    expect(screen.getByText('Menjaga transparansi bersama.')).toBeInTheDocument()
    expect(screen.getByRole('heading',{name:'Komunitas terbentuk'})).toBeInTheDocument()
    expect(container.querySelector('.history-public-timeline')).toBeInTheDocument()
  })
})
