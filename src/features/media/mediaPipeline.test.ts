import { describe, expect, it } from 'vitest'
import { calculateVariantDimensions, MAX_MEDIA_SOURCE_BYTES, MAX_SVG_SOURCE_BYTES, MediaPipelineError, sanitizeSvgSource, validateMediaSource } from './mediaPipeline'

describe('mediaPipeline', () => {
  it('keeps aspect ratio and never upscales optimized variants', () => {
    expect(calculateVariantDimensions(4000, 3000, 1920)).toEqual({ width: 1920, height: 1440 })
    expect(calculateVariantDimensions(800, 600, 1080)).toEqual({ width: 800, height: 600 })
    expect(calculateVariantDimensions(900, 1600, 480)).toEqual({ width: 270, height: 480 })
  })

  it('rejects unsupported, empty, and oversized source files before decoding', () => {
    expect(() => validateMediaSource(new File(['x'], 'photo.gif', { type: 'image/gif' }))).toThrow(MediaPipelineError)
    expect(() => validateMediaSource(new File([], 'empty.png', { type: 'image/png' }))).toThrow('kosong')
    const oversized = new File([new Uint8Array(MAX_MEDIA_SOURCE_BYTES + 1)], 'large.jpg', { type: 'image/jpeg' })
    expect(() => validateMediaSource(oversized)).toThrow('10 MB')
    const oversizedSvg = new File([new Uint8Array(MAX_SVG_SOURCE_BYTES + 1)], 'large.svg', { type: 'image/svg+xml' })
    expect(() => validateMediaSource(oversizedSvg)).toThrow('2 MB')
  })

  it('accepts safe SVG and normalizes it for raster variants', () => {
    const file = new File(['<svg viewBox="0 0 800 400"><path d="M0 0h800v400H0z" /></svg>'], 'history.svg', { type: 'image/svg+xml' })
    expect(() => validateMediaSource(file)).not.toThrow()
    const sanitized = sanitizeSvgSource('<svg viewBox="0 0 800 400"><path d="M0 0h800v400H0z" /></svg>')
    expect(sanitized.width).toBe(1920)
    expect(sanitized.height).toBe(960)
  })

  it('rejects scripts and external references inside SVG', () => {
    expect(() => sanitizeSvgSource('<svg><script>alert(1)</script></svg>')).toThrow('tidak aman')
    expect(() => sanitizeSvgSource('<svg><image href="https://example.test/image.png" /></svg>')).toThrow('eksternal')
  })
})
