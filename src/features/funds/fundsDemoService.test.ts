import { describe, expect, it } from 'vitest'
import { demoFundsService } from './fundsDemoService'

describe('demoFundsService general public fund', () => {
  it('creates one public general fund and records both sides of the transfer', async () => {
    const before = await demoFundsService.loadSnapshot()
    const source = before.activities.find((activity) => activity.kind === 'activity' && activity.balance > 0)
    expect(source).toBeDefined()

    await demoFundsService.transferBalance({
      sourceActivityId: source!.id,
      destination: { kind: 'general_public' },
      amount: 100_000,
      transactionAt: '2026-08-11T02:00:00.000Z',
      note: 'Sisa kegiatan',
    })

    const after = await demoFundsService.loadSnapshot()
    const generalFunds = after.activities.filter((activity) => activity.kind === 'general_public')
    expect(generalFunds).toHaveLength(1)
    expect(generalFunds[0]).toMatchObject({ title: 'Kas Umum Publik', isPublic: true, balance: 100_000 })
    expect(after.activities.find((activity) => activity.id === source!.id)?.balance).toBe(source!.balance - 100_000)
    expect(after.transactions.filter((transaction) => transaction.publicSourceCategory === 'Transfer ke kas umum publik')).toHaveLength(2)
  })
})
