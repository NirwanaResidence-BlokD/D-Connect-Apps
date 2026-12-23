import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { demoDuesService } from '../duesDemoService'
import { cashReceipt } from '../receipt'
import { Invoice } from './Invoice'

vi.mock('../receiptPdf', () => ({
  receiptPdf: async () => new File(['test'], 'kas.pdf', { type:'application/pdf' }),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('shares the PDF only after an explicit click', async () => {
  const data = await demoDuesService.loadSnapshot()
  const item = cashReceipt(data,data.payments[0])!
  const share = vi.fn()
  vi.stubGlobal('navigator', { ...navigator, share, canShare: () => true })
  vi.stubGlobal('fetch', async () => new Response('image'))
  render(<Invoice item={item} onClose={()=>{}} />)
  const send = screen.getByRole('button',{name:'Kirim pesan WA'})
  await waitFor(()=>expect(send).toBeEnabled())
  expect(share).not.toHaveBeenCalled()
  fireEvent.click(send)
  expect(share).toHaveBeenCalledWith({files:[expect.objectContaining({name:'kas.pdf',type:'application/pdf'})]})
})

it('keeps PDF download available without a valid WhatsApp profile', async () => {
  const data = await demoDuesService.loadSnapshot()
  const item = cashReceipt({...data, contacts:[]},data.payments[0])!
  vi.stubGlobal('fetch', async () => new Response('image'))
  render(<Invoice item={item} onClose={()=>{}} />)
  await waitFor(()=>expect(screen.getByRole('button',{name:'Unduh invoice'})).toBeEnabled())
  expect(screen.getByRole('button',{name:'Kirim pesan WA'})).toBeDisabled()
})
