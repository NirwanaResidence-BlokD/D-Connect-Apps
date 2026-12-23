import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { demoDuesService } from './duesDemoService'
import { cashReceipt } from './receipt'
import { receiptPdf } from './receiptPdf'

it('creates a cash receipt without putting a phone number in the message', async()=>{
  const data = await demoDuesService.loadSnapshot()
  const item = cashReceipt(data,data.payments[0])!
  expect(item.to).toBe('6281234567801')
  expect(item.message).not.toContain(item.to)
  expect(item.message).toContain('Terima kasih')
  expect(cashReceipt(data,{...data.payments[0],categoryId:'demo-waste'})).toBeNull()
  expect(cashReceipt({...data,contacts:[]},data.payments[0])?.to).toBeNull()
  const logo = new Uint8Array(readFileSync('public/icons/pwa-192.png'))
  const file = await receiptPdf(item,logo.buffer,true)
  expect(file.name).toBe(item.ref+'.pdf')
  expect(file.type).toBe('application/pdf')
  expect(file.size).toBeGreaterThan(1000)
})
