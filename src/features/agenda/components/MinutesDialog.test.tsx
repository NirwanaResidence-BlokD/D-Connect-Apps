import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgendaDataService, AgendaMinutes, AgendaRecord } from '../types'
import { MinutesDialog } from './MinutesDialog'

const agenda: AgendaRecord = {
  id: 'agenda-1',
  referenceCode: 'NRBD-RAPAT-17-08-2026',
  category: 'RAPAT',
  title: 'Rapat Warga',
  slug: 'rapat-warga',
  description: 'Pembahasan lingkungan.',
  location: 'Balai Warga',
  personInCharge: 'Sekretaris',
  startAt: '2026-08-17T12:00:00.000Z',
  endAt: '2026-08-17T14:00:00.000Z',
  recurrence: null,
  isPublic: true,
  hasQrToken: false,
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
}

function savedMinutes(content: string): AgendaMinutes {
  return {
    id: 'minutes-1',
    agendaId: agenda.id,
    content: '',
    draftContent: content,
    isPublic: false,
    updatedAt: '2026-08-11T00:00:00.000Z',
  }
}

function createService(saveMinutesDraft: AgendaDataService['saveMinutesDraft']): AgendaDataService {
  return {
    loadSnapshot: vi.fn(),
    saveAgenda: vi.fn(),
    softDeleteAgenda: vi.fn(),
    saveMinutesDraft,
    publishMinutes: vi.fn(async (_agendaId, content, isPublic) => ({
      ...savedMinutes(content),
      content,
      isPublic,
    })),
    issueQrToken: vi.fn(),
  }
}

describe('MinutesDialog autosave', () => {
  afterEach(() => vi.useRealTimers())

  it('flushes an edited draft when Escape requests the accessible close flow', async () => {
    const saveMinutesDraft = vi.fn(async (_agendaId: string, content: string) => savedMinutes(content))
    const onClose = vi.fn()
    render(<MinutesDialog agenda={agenda} canManage minutes={null} onChanged={vi.fn()} onClose={onClose} service={createService(saveMinutesDraft)} />)

    fireEvent.change(screen.getByLabelText('Isi notulen'), { target: { value: 'Ditutup melalui Escape.' } })
    fireEvent.keyDown(document, { key: 'Escape' })

    await waitFor(() => expect(saveMinutesDraft).toHaveBeenCalledWith(agenda.id, 'Ditutup melalui Escape.'))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('flushes an edited draft before closing the dialog', async () => {
    let finishSave: ((value: AgendaMinutes) => void) | undefined
    const saveMinutesDraft = vi.fn((_agendaId: string, content: string) => new Promise<AgendaMinutes>((resolve) => {
      finishSave = () => resolve(savedMinutes(content))
    }))
    const onClose = vi.fn()
    render(<MinutesDialog agenda={agenda} canManage minutes={null} onChanged={vi.fn()} onClose={onClose} service={createService(saveMinutesDraft)} />)

    fireEvent.change(screen.getByLabelText('Isi notulen'), { target: { value: 'Keputusan terbaru.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }))

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Menyimpan draft...' })).toBeDisabled()
    await waitFor(() => expect(saveMinutesDraft).toHaveBeenCalledWith(agenda.id, 'Keputusan terbaru.'))

    await act(async () => finishSave?.(savedMinutes('Keputusan terbaru.')))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('serializes autosaves so an older request cannot overwrite a newer draft', async () => {
    vi.useFakeTimers()
    const pending: Array<(value: AgendaMinutes) => void> = []
    const saveMinutesDraft = vi.fn((_agendaId: string, content: string) => new Promise<AgendaMinutes>((resolve) => {
      pending.push(() => resolve(savedMinutes(content)))
    }))
    const view = render(<MinutesDialog agenda={agenda} canManage minutes={null} onChanged={vi.fn()} onClose={vi.fn()} service={createService(saveMinutesDraft)} />)

    fireEvent.change(screen.getByLabelText('Isi notulen'), { target: { value: 'Versi pertama' } })
    await act(async () => vi.advanceTimersByTime(700))
    expect(saveMinutesDraft).toHaveBeenCalledTimes(1)

    fireEvent.change(screen.getByLabelText('Isi notulen'), { target: { value: 'Versi terbaru' } })
    await act(async () => vi.advanceTimersByTime(700))
    expect(saveMinutesDraft).toHaveBeenCalledTimes(1)

    await act(async () => pending[0]?.(savedMinutes('Versi pertama')))
    expect(saveMinutesDraft).toHaveBeenCalledWith(agenda.id, 'Versi terbaru')

    await act(async () => pending[1]?.(savedMinutes('Versi terbaru')))
    expect(screen.getByText('Draft tersimpan')).toBeInTheDocument()

    view.unmount()
  })
})
