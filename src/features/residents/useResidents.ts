import { useCallback, useEffect, useRef, useState } from 'react'
import { isSupabaseConfigured } from '../../lib/supabase'
import { demoResidents } from './residentsDemo'
import { residentsRepository } from './residentsService'
import type { ResidentImportPayloadRow } from './residentImport'
import { statusNeedsHousehold, type ResidentFormValues, type ResidentRecord, type ResidentsStatus } from './types'

function createDemoRecord(values: ResidentFormValues): ResidentRecord {
  const household = statusNeedsHousehold(values.status)
    ? {
        id: `demo-household-${crypto.randomUUID()}`,
        headName: values.headName,
        whatsapp: values.whatsapp || null,
        emergencyContact: values.emergencyContact || null,
        spouseCount: values.spouseCount,
        spouseData: values.spouseName ? [{ name: values.spouseName }] : [],
        childrenCount: values.childrenCount,
        familyData: values.familyNotes ? { notes: values.familyNotes } : {},
        activeFrom: values.activeFrom,
        activeUntil: null,
        isActive: true,
      }
    : null

  return {
    houseId: `demo-house-${crypto.randomUUID()}`,
    houseNumber: values.houseNumber,
    status: values.status,
    participatesWasteFee: values.participatesWasteFee,
    household,
    history: [],
    historyCount: 0,
    updatedAt: new Date().toISOString(),
  }
}

export function useResidents({ demo = false }: { demo?: boolean } = {}) {
  const demoRecords = useRef<ResidentRecord[]>(structuredClone(demoResidents))
  const [records, setRecords] = useState<ResidentRecord[]>([])
  const [status, setStatus] = useState<ResidentsStatus>('loading')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    if (demo) {
      setRecords([...demoRecords.current])
      setStatus('ready')
      return
    }
    if (!isSupabaseConfigured) {
      setStatus('unavailable')
      return
    }

    setStatus('loading')
    try {
      setRecords(await residentsRepository.list())
      setStatus('ready')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Data warga gagal dimuat.')
      setStatus('error')
    }
  }, [demo])

  useEffect(() => {
    let active = true
    const beginLoad = async () => {
      await Promise.resolve()
      if (active) await load()
    }
    void beginLoad()
    return () => {
      active = false
    }
  }, [load])

  const runMutation = useCallback(async <Result,>(operation: () => Promise<Result>) => {
    setSaving(true)
    setError(null)
    try {
      const data = await operation()
      return { ok: true as const, data }
    } catch (mutationError) {
      const message = mutationError instanceof Error ? mutationError.message : 'Perubahan gagal disimpan.'
      setError(message)
      return { ok: false as const, error: message }
    } finally {
      setSaving(false)
    }
  }, [])

  const createResident = useCallback(async (values: ResidentFormValues) => {
    return runMutation(async () => {
      if (demo) {
        if (demoRecords.current.some((record) => record.houseNumber === values.houseNumber)) {
          throw new Error('Nomor rumah tersebut sudah terdaftar.')
        }
        demoRecords.current = [...demoRecords.current, createDemoRecord(values)]
        setRecords([...demoRecords.current])
        return
      }
      await residentsRepository.create(values)
      await load()
    })
  }, [demo, load, runMutation])

  const updateResident = useCallback(async (record: ResidentRecord, values: ResidentFormValues) => {
    return runMutation(async () => {
      if (demo) {
        const replacement = values.recordAsReplacement && record.household
        const next = createDemoRecord(values)
        demoRecords.current = demoRecords.current.map((item) => item.houseId === record.houseId
          ? {
              ...next,
              houseId: record.houseId,
              household: next.household ? { ...next.household, id: replacement ? next.household.id : record.household?.id ?? next.household.id } : null,
              history: replacement && record.household
                ? [...record.history, { ...record.household, isActive: false, activeUntil: values.activeFrom }]
                : record.history,
              historyCount: record.historyCount + (replacement ? 1 : 0),
            }
          : item)
        setRecords([...demoRecords.current])
        return
      }
      await residentsRepository.update(record, values)
      await load()
    })
  }, [demo, load, runMutation])

  const deleteResident = useCallback(async (record: ResidentRecord) => {
    return runMutation(async () => {
      if (demo) {
        demoRecords.current = demoRecords.current.filter((item) => item.houseId !== record.houseId)
        setRecords([...demoRecords.current])
        return
      }
      await residentsRepository.softDelete(record)
      await load()
    })
  }, [demo, load, runMutation])

  const importResidents = useCallback(async (rows: ResidentImportPayloadRow[]) => {
    return runMutation(async () => {
      if (demo) throw new Error('Import massal hanya tersedia pada Supabase produksi.')
      const result = await residentsRepository.importRows(rows)
      await load()
      return result
    })
  }, [demo, load, runMutation])

  return {
    records,
    status,
    error,
    saving,
    reload: load,
    createResident,
    updateResident,
    deleteResident,
    importResidents,
  }
}
