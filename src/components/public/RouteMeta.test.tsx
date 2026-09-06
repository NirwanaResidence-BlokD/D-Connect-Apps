import { render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { RouteMeta } from './RouteMeta'
import { usePageMeta } from './pageMeta'

function DynamicMeta({ title }: { title: string | null }) {
  usePageMeta(title ? { title, description: 'Metadata detail yang berasal dari data publik.' } : null)
  return null
}

describe('RouteMeta', () => {
  it('uses dedicated metadata for system information and legal routes', async () => {
    const { unmount } = render(<MemoryRouter initialEntries={['/system-information']}><RouteMeta /></MemoryRouter>)
    await waitFor(() => expect(document.title).toBe('System Information | D-Connect'))

    unmount()
    render(<MemoryRouter initialEntries={['/kebijakan-privasi']}><RouteMeta /></MemoryRouter>)
    await waitFor(() => expect(document.title).toBe('Kebijakan Privasi | D-Connect'))
  })

  it('uses branded not-found metadata for unknown public paths', async () => {
    render(<MemoryRouter initialEntries={['/tidak-tersedia']}><RouteMeta /></MemoryRouter>)
    await waitFor(() => expect(document.title).toBe('Halaman Tidak Ditemukan | D-Connect'))
  })

  it('allows loaded detail data to replace generic route metadata', async () => {
    const { rerender } = render(<MemoryRouter initialEntries={['/agenda/rapat-warga']}><RouteMeta /><DynamicMeta title={null} /></MemoryRouter>)
    await waitFor(() => expect(document.title).toBe('Agenda Warga | D-Connect'))

    rerender(<MemoryRouter initialEntries={['/agenda/rapat-warga']}><RouteMeta /><DynamicMeta title="Rapat Warga | Agenda D-Connect" /></MemoryRouter>)
    await waitFor(() => expect(document.title).toBe('Rapat Warga | Agenda D-Connect'))
  })
})
