import { describe, expect, it } from 'vitest'
import { isCacheablePublicMedia, publicMediaCacheKey } from './publicMediaCache'

describe('public media cache boundary', () => {
  it('accepts only public-facing buckets and safe object paths', () => {
    expect(isCacheablePublicMedia('dconnect-public', 'user/gallery/id/large.webp')).toBe(true)
    expect(isCacheablePublicMedia('dconnect-system', 'user/settings/id/large.webp')).toBe(true)
    expect(isCacheablePublicMedia('dconnect-private', 'user/funds/id/large.webp')).toBe(false)
    expect(isCacheablePublicMedia('dconnect-public', '../private.webp')).toBe(false)
  })

  it('uses bucket and immutable storage path as a stable cache identity', () => {
    const first = publicMediaCacheKey('dconnect-public', 'user/gallery/id/large.webp')
    const second = publicMediaCacheKey('dconnect-public', 'user/gallery/id/large.webp')
    expect(first).toBe(second)
    expect(first).toContain('bucket=dconnect-public')
    expect(first).toContain('path=user%2Fgallery%2Fid%2Flarge.webp')
    expect(first).not.toContain('token=')
  })
})

