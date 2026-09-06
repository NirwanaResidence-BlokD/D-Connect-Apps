import type { MediaVariantKey } from './types'

export const MAX_MEDIA_SOURCE_BYTES = 10 * 1024 * 1024
export const MAX_SVG_SOURCE_BYTES = 2 * 1024 * 1024
export const MAX_MEDIA_SOURCE_PIXELS = 40_000_000

const acceptedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'])

export const mediaVariantConfig: Record<MediaVariantKey, { maxSide: number; quality: number }> = {
  thumbnail: { maxSide: 480, quality: 0.72 },
  medium: { maxSide: 1080, quality: 0.78 },
  large: { maxSide: 1920, quality: 0.84 },
}

export class MediaPipelineError extends Error {
  constructor(message: string, readonly code: string) {
    super(message)
    this.name = 'MediaPipelineError'
  }
}

export function validateMediaSource(file: File) {
  if (!acceptedTypes.has(file.type)) {
    throw new MediaPipelineError('Format gambar harus JPG, PNG, WebP, atau SVG.', 'UNSUPPORTED_TYPE')
  }
  if (file.size <= 0) {
    throw new MediaPipelineError('File gambar kosong atau rusak.', 'EMPTY_FILE')
  }
  if (file.size > MAX_MEDIA_SOURCE_BYTES) {
    throw new MediaPipelineError('Ukuran file sumber maksimal 10 MB.', 'SOURCE_TOO_LARGE')
  }
  if (file.type === 'image/svg+xml' && file.size > MAX_SVG_SOURCE_BYTES) {
    throw new MediaPipelineError('Ukuran file SVG maksimal 2 MB.', 'SVG_TOO_LARGE')
  }
}

function numericDimension(value: string | null) {
  const parsed = Number.parseFloat(value ?? '')
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

export function sanitizeSvgSource(source: string) {
  if (/<!doctype|<!entity/i.test(source)) {
    throw new MediaPipelineError('SVG dengan deklarasi eksternal tidak didukung.', 'UNSAFE_SVG')
  }

  const documentNode = new DOMParser().parseFromString(source, 'image/svg+xml')
  if (documentNode.querySelector('parsererror') || documentNode.documentElement.localName !== 'svg') {
    throw new MediaPipelineError('File SVG tidak valid.', 'INVALID_SVG')
  }
  if (documentNode.querySelector('script,foreignObject,iframe,object,embed,audio,video,canvas,style')) {
    throw new MediaPipelineError('SVG mengandung elemen yang tidak aman.', 'UNSAFE_SVG')
  }

  for (const element of Array.from(documentNode.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase()
      const value = attribute.value.trim()
      if (name.startsWith('on') || name === 'style') {
        throw new MediaPipelineError('SVG mengandung atribut yang tidak aman.', 'UNSAFE_SVG')
      }
      if ((name === 'href' || name.endsWith(':href') || name === 'src') && value && !value.startsWith('#')) {
        throw new MediaPipelineError('SVG tidak boleh memuat aset eksternal.', 'UNSAFE_SVG')
      }
      if (/url\s*\(|javascript:|data:|https?:|\/\//i.test(value)) {
        throw new MediaPipelineError('SVG tidak boleh memuat referensi eksternal.', 'UNSAFE_SVG')
      }
    }
  }

  const root = documentNode.documentElement
  const viewBox = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number)
  const viewBoxWidth = viewBox.length === 4 && viewBox.every(Number.isFinite) && viewBox[2] > 0 ? viewBox[2] : null
  const viewBoxHeight = viewBox.length === 4 && viewBox.every(Number.isFinite) && viewBox[3] > 0 ? viewBox[3] : null
  const logicalWidth = numericDimension(root.getAttribute('width')) ?? viewBoxWidth ?? 1600
  const logicalHeight = numericDimension(root.getAttribute('height')) ?? viewBoxHeight ?? 900
  const aspectRatio = logicalWidth / logicalHeight
  if (aspectRatio < 1 / 12 || aspectRatio > 12) {
    throw new MediaPipelineError('Aspect ratio SVG terlalu ekstrem.', 'INVALID_ASPECT_RATIO')
  }

  const scale = mediaVariantConfig.large.maxSide / Math.max(logicalWidth, logicalHeight)
  const width = Math.max(1, Math.round(logicalWidth * scale))
  const height = Math.max(1, Math.round(logicalHeight * scale))
  root.setAttribute('width', String(width))
  root.setAttribute('height', String(height))

  return { source: new XMLSerializer().serializeToString(documentNode), width, height }
}

export function calculateVariantDimensions(width: number, height: number, maxSide: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new MediaPipelineError('Dimensi gambar tidak valid.', 'INVALID_DIMENSIONS')
  }
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new MediaPipelineError('Browser gagal membuat variant WebP.', 'ENCODE_FAILED'))
        return
      }
      resolve(blob)
    }, 'image/webp', quality)
  })
}

export type OptimizedMedia = {
  sourceWidth: number
  sourceHeight: number
  width: number
  height: number
  variants: Record<MediaVariantKey, Blob>
}

type DecodedMedia = {
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}

async function decodeMedia(file: File): Promise<DecodedMedia> {
  if (file.type !== 'image/svg+xml') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      throw new MediaPipelineError('Gambar tidak dapat dibaca. Pilih file lain.', 'DECODE_FAILED')
    }
  }

  const sanitized = sanitizeSvgSource(await file.text())
  const url = URL.createObjectURL(new Blob([sanitized.source], { type: 'image/svg+xml' }))
  const image = new Image()
  image.decoding = 'async'
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new MediaPipelineError('SVG tidak dapat dirender.', 'DECODE_FAILED'))
      image.src = url
    })
    return {
      source: image,
      width: sanitized.width,
      height: sanitized.height,
      close: () => URL.revokeObjectURL(url),
    }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

export async function optimizeMediaFile(file: File): Promise<OptimizedMedia> {
  validateMediaSource(file)

  const decoded = await decodeMedia(file)

  try {
    if (decoded.width * decoded.height > MAX_MEDIA_SOURCE_PIXELS) {
      throw new MediaPipelineError('Resolusi gambar terlalu besar untuk diproses dengan aman.', 'DIMENSIONS_TOO_LARGE')
    }

    const variants = {} as Record<MediaVariantKey, Blob>
    let largeDimensions = calculateVariantDimensions(decoded.width, decoded.height, mediaVariantConfig.large.maxSide)

    for (const key of ['thumbnail', 'medium', 'large'] as const) {
      const config = mediaVariantConfig[key]
      const dimensions = calculateVariantDimensions(decoded.width, decoded.height, config.maxSide)
      const canvas = document.createElement('canvas')
      canvas.width = dimensions.width
      canvas.height = dimensions.height
      const context = canvas.getContext('2d', { alpha: true })
      if (!context) throw new MediaPipelineError('Browser tidak mendukung pemrosesan gambar.', 'CANVAS_UNAVAILABLE')
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      context.drawImage(decoded.source, 0, 0, dimensions.width, dimensions.height)
      variants[key] = await canvasToWebp(canvas, config.quality)
      if (key === 'large') largeDimensions = dimensions
    }

    return {
      sourceWidth: decoded.width,
      sourceHeight: decoded.height,
      width: largeDimensions.width,
      height: largeDimensions.height,
      variants,
    }
  } finally {
    decoded.close()
  }
}
