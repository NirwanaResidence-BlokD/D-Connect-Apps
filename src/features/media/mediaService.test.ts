import { describe, expect, it, vi } from 'vitest'
import type { OptimizedMedia } from './mediaPipeline'
import { createMediaService } from './mediaService'
import { MediaUploadBatchError } from './types'

describe('mediaService upload lifecycle', () => {
  it('registers media before resolving signed URLs', async () => {
    const upload = vi.fn(async () => ({ data: {}, error: null }))
    const remove = vi.fn(async () => ({ data: {}, error: null }))
    const createSignedUrls = vi.fn(async () => ({
      data: null,
      error: { message: 'signing unavailable' },
    }))
    const rpc = vi.fn(async (name: string) => name === 'register_media_asset'
      ? {
          data: {
            id: 'media-1',
            storage_bucket: 'dconnect-public',
            storage_path: 'user-1/media/media-1/large.webp',
            variant_paths: {
              thumbnail: 'user-1/media/media-1/thumbnail.webp',
              medium: 'user-1/media/media-1/medium.webp',
              large: 'user-1/media/media-1/large.webp',
            },
            mime_type: 'image/webp',
            width: 1920,
            height: 1280,
            file_size: 20,
            source_file_size: 6,
            original_filename: 'warga.jpg',
            caption: null,
            alt_text: 'warga',
            source_module: 'media',
            is_public: true,
            uploaded_by: 'user-1',
            uploaded_at: '2026-08-11T00:00:00Z',
            updated_at: '2026-08-11T00:00:00Z',
          },
          error: null,
        }
      : { data: null, error: null })
    const client = {
      auth: {
        getUser: vi.fn(async () => ({ data: { user: { id: 'user-1' } }, error: null })),
      },
      rpc,
      storage: {
        from: vi.fn(() => ({ upload, remove, createSignedUrls })),
      },
    }
    const optimized: OptimizedMedia = {
      sourceWidth: 2400,
      sourceHeight: 1600,
      width: 1920,
      height: 1280,
      variants: {
        thumbnail: new Blob(['thumbnail'], { type: 'image/webp' }),
        medium: new Blob(['medium'], { type: 'image/webp' }),
        large: new Blob(['large'], { type: 'image/webp' }),
      },
    }
    const service = createMediaService(client, vi.fn(async () => optimized))

    await expect(service.uploadFiles(
      [new File(['source'], 'warga.jpg', { type: 'image/jpeg' })],
      { sourceModule: 'media', isPublic: true },
    )).rejects.toThrow('signing unavailable')

    expect(upload).toHaveBeenCalledTimes(3)
    expect(createSignedUrls).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('register_media_asset', expect.anything())
    // Registered objects are intentionally not removed by the client-side rollback.
    expect(remove).not.toHaveBeenCalled()
  })

  it('reports already registered assets when a later file in the batch fails', async () => {
    const upload = vi.fn(async () => ({ data: {}, error: null }))
    const remove = vi.fn(async () => ({ data: {}, error: null }))
    const createSignedUrls = vi.fn(async (paths: string[]) => ({
      data: paths.map((path) => ({ path, signedUrl: `https://example.test/${path}` })),
      error: null,
    }))
    const rpc = vi.fn(async () => ({
      data: {
        id: 'media-1',
        storage_bucket: 'dconnect-public',
        storage_path: 'user-1/gallery/media-1/large.webp',
        variant_paths: {
          thumbnail: 'user-1/gallery/media-1/thumbnail.webp',
          medium: 'user-1/gallery/media-1/medium.webp',
          large: 'user-1/gallery/media-1/large.webp',
        },
        mime_type: 'image/webp',
        width: 1920,
        height: 1280,
        file_size: 5,
        source_file_size: 6,
        original_filename: 'warga.jpg',
        caption: null,
        alt_text: 'warga',
        source_module: 'gallery',
        is_public: false,
        uploaded_by: 'user-1',
        uploaded_at: '2026-08-11T00:00:00Z',
        updated_at: '2026-08-11T00:00:00Z',
      },
      error: null,
    }))
    const client = {
      auth: {
        getUser: vi.fn(async () => ({ data: { user: { id: 'user-1' } }, error: null })),
      },
      rpc,
      storage: {
        from: vi.fn(() => ({ upload, remove, createSignedUrls })),
      },
    }
    const optimized: OptimizedMedia = {
      sourceWidth: 2400,
      sourceHeight: 1600,
      width: 1920,
      height: 1280,
      variants: {
        thumbnail: new Blob(['thumbnail'], { type: 'image/webp' }),
        medium: new Blob(['medium'], { type: 'image/webp' }),
        large: new Blob(['large'], { type: 'image/webp' }),
      },
    }
    const optimizer = vi.fn(async (file: File) => {
      if (file.name === 'rusak.gif') throw new Error('Format gambar tidak didukung.')
      return optimized
    })
    const service = createMediaService(client, optimizer)

    const failure = await service.uploadFiles([
      new File(['source'], 'warga.jpg', { type: 'image/jpeg' }),
      new File(['source'], 'rusak.gif', { type: 'image/gif' }),
    ], { sourceModule: 'gallery' }).catch((error: unknown) => error)

    expect(failure).toBeInstanceOf(MediaUploadBatchError)
    expect(failure).toMatchObject({
      message: 'Format gambar tidak didukung.',
      failedFilename: 'rusak.gif',
      totalFiles: 2,
      uploadedAssets: [expect.objectContaining({ id: 'media-1', originalFilename: 'warga.jpg' })],
    })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('register_media_asset', expect.objectContaining({
      p_file_size: 20,
      p_source_file_size: 6,
    }))
    expect(remove).not.toHaveBeenCalled()
  })
})
