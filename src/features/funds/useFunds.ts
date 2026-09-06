import { useCallback, useEffect, useState } from 'react'
import { fundsService } from './fundsService'
import type {
  FundActivityInput,
  FundsDataService,
  FundsSnapshot,
  FundTransactionInput,
  FundTransferInput,
} from './types'

const emptySnapshot: FundsSnapshot = { activities: [], transactions: [] }

function toMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Perubahan Dana Kegiatan gagal diproses.'
}

export function useFunds(service: FundsDataService = fundsService) {
  const [snapshot, setSnapshot] = useState<FundsSnapshot>(emptySnapshot)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setSnapshot(await service.loadSnapshot())
    } catch (loadError) {
      setError(toMessage(loadError))
    } finally {
      setLoading(false)
    }
  }, [service])

  useEffect(() => {
    let active = true
    service.loadSnapshot()
      .then((data) => {
        if (active) setSnapshot(data)
      })
      .catch((loadError: unknown) => {
        if (active) setError(toMessage(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [service])

  const mutate = useCallback(async (operation: () => Promise<void>, successMessage: string) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await operation()
      await load()
      setNotice(successMessage)
      return true
    } catch (mutationError) {
      setError(toMessage(mutationError))
      return false
    } finally {
      setSaving(false)
    }
  }, [load])

  return {
    snapshot,
    loading,
    saving,
    error,
    notice,
    reload: load,
    clearNotice: () => setNotice(null),
    createActivity: (input: FundActivityInput) => mutate(() => service.createActivity(input), 'Kegiatan dana berhasil dibuat.'),
    updateActivity: (activityId: string, input: FundActivityInput) => mutate(() => service.updateActivity(activityId, input), 'Kegiatan dana berhasil diperbarui.'),
    deleteActivity: (activityId: string) => mutate(() => service.softDeleteActivity(activityId), 'Kegiatan dana dipindahkan ke Trash.'),
    createTransaction: (input: FundTransactionInput) => mutate(() => service.createTransaction(input), 'Transaksi dana berhasil dicatat.'),
    updateTransaction: (transactionId: string, input: FundTransactionInput) => mutate(() => service.updateTransaction(transactionId, input), 'Transaksi dana berhasil diperbarui.'),
    deleteTransaction: (transactionId: string) => mutate(() => service.softDeleteTransaction(transactionId), 'Transaksi dana dipindahkan ke Trash.'),
    transferBalance: (input: FundTransferInput) => mutate(() => service.transferBalance(input), 'Saldo berhasil dipindahkan dan kedua transaksi tercatat.'),
  }
}
