import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PublicMediaAssetImage } from './PublicMediaAssetImage'
import type { MediaAsset } from './types'

const cache = vi.hoisted(() => ({
  store: vi.fn(async () => undefined),
  load: vi.fn(async () => null as string | null),
}))

vi.mock('./publicMediaCache', () => ({
  cachePublicMediaResponse: cache.store,
  loadCachedPublicMediaObjectUrl: cache.load,
}))

const asset = {
  storageBucket: 'dconnect-public',
  variantPaths: {
    thumbnail: 'warga/gallery/asset/thumbnail.webp',
    medium: 'warga/gallery/asset/medium.webp',
    large: 'warga/gallery/asset/large.webp',
  },
  urls: {
    thumbnail: 'https://example.test/thumbnail.webp',
    medium: 'https://example.test/medium.webp',
    large: 'https://example.test/large.webp',
  },
} satisfies Pick<MediaAsset, 'storageBucket' | 'variantPaths' | 'urls'>

describe('PublicMediaAssetImage', () => {
  beforeEach(() => {
    cache.store.mockClear()
    cache.load.mockReset()
    cache.load.mockResolvedValue(null)
  })

  it('stores a successfully displayed signed image under its stable bucket and path', () => {
    render(<PublicMediaAssetImage alt="Kegiatan warga" asset={asset} variant="medium" />)
    fireEvent.load(screen.getByRole('img', { name: 'Kegiatan warga' }))

    expect(cache.store).toHaveBeenCalledWith(
      'dconnect-public',
      'warga/gallery/asset/medium.webp',
      'https://example.test/medium.webp',
    )
  })

  it('hydrates an image from Cache Storage when signing is unavailable offline', async () => {
    cache.load.mockResolvedValue('blob:https://example.test/cached-media')
    render(<PublicMediaAssetImage
      alt="Kegiatan offline"
      asset={{ ...asset, urls: { thumbnail: '', medium: '', large: '' } }}
      fallbackSrc="/brand/d-connect-icon.webp"
      variant="large"
    />)

    await waitFor(() => expect(screen.getByRole('img', { name: 'Kegiatan offline' })).toHaveAttribute(
      'src',
      'blob:https://example.test/cached-media',
    ))
  })

  it('falls back to the cached response when an expired signed URL fails', async () => {
    cache.load.mockResolvedValue('blob:https://example.test/previous-media')
    render(<PublicMediaAssetImage alt="Kegiatan lama" asset={asset} variant="thumbnail" />)
    fireEvent.error(screen.getByRole('img', { name: 'Kegiatan lama' }))

    await waitFor(() => expect(screen.getByRole('img', { name: 'Kegiatan lama' })).toHaveAttribute(
      'src',
      'blob:https://example.test/previous-media',
    ))
  })
})

