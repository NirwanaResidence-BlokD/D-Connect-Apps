import { useCallback, useEffect, useState } from 'react'
import { duesService } from './duesService'
import type { DuesBulkPaymentInput, DuesDataService, DuesPaymentBatchInput, DuesRateInput, DuesSnapshot } from './types'

const emptySnapshot: DuesSnapshot = {
  categories: [],
  rates: [],
  houses: [],
  contacts: [],
  payments: [],
}

function toMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak diketahui.'
}

export function useDues(service: DuesDataService = duesService) {
  const [snapshot, setSnapshot] = useState<DuesSnapshot>(emptySnapshot)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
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

  const markPaid = useCallback(async (input: DuesPaymentBatchInput) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await service.markPaid(input)
      await load()
      setNotice(`${input.periods.length} periode pembayaran berhasil dicatat.`)
      return true
    } catch (saveError) {
      setError(toMessage(saveError))
      return false
    } finally {
      setSaving(false)
    }
  }, [load, service])

  const correctPayment = useCallback(async (paymentId: string) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await service.correctPayment(paymentId)
      await load()
      setNotice('Status lunas berhasil dikoreksi menjadi belum bayar.')
      return true
    } catch (saveError) {
      setError(toMessage(saveError))
      return false
    } finally {
      setSaving(false)
    }
  }, [load, service])

  const markPaidBulk = useCallback(async (input: DuesBulkPaymentInput) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await service.markPaidBulk(input)
      await load()
      setNotice(`${input.houseIds.length} rumah berhasil ditandai lunas untuk periode terpilih.`)
      return true
    } catch (saveError) {
      setError(toMessage(saveError))
      return false
    } finally {
      setSaving(false)
    }
  }, [load, service])

  const setPeriodRate = useCallback(async (input: DuesRateInput) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await service.setPeriodRate(input)
      await load()
      setNotice('Nominal periode berhasil diperbarui tanpa mengubah histori pembayaran lama.')
      return true
    } catch (saveError) {
      setError(toMessage(saveError))
      return false
    } finally {
      setSaving(false)
    }
  }, [load, service])

  return {
    snapshot,
    loading,
    saving,
    error,
    notice,
    reload: load,
    markPaid,
    markPaidBulk,
    correctPayment,
    setPeriodRate,
    clearNotice: () => setNotice(null),
  }
}
