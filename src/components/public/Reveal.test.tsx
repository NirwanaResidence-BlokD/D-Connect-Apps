import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Reveal } from './Reveal'

describe('Reveal', () => {
  let observe: ReturnType<typeof vi.fn>
  let disconnect: ReturnType<typeof vi.fn>
  let intersectionCallback: IntersectionObserverCallback | undefined

  beforeEach(() => {
    observe = vi.fn()
    disconnect = vi.fn()
    intersectionCallback = undefined
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) {
        intersectionCallback = callback
      }

      observe = observe
      disconnect = disconnect
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reveals an element when it enters the viewport', () => {
    render(<Reveal>Konten section</Reveal>)
    const element = screen.getByText('Konten section')

    expect(element).not.toHaveClass('is-visible')
    expect(observe).toHaveBeenCalledWith(element)

    act(() => {
      intersectionCallback?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
    })

    expect(element).toHaveClass('is-visible')
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  it('shows content immediately when reduced motion is enabled', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))

    render(<Reveal>Konten tanpa animasi</Reveal>)

    expect(screen.getByText('Konten tanpa animasi')).toHaveClass('is-visible')
    expect(observe).not.toHaveBeenCalled()
  })
})
