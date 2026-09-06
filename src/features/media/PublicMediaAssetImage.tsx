import { useEffect, useMemo, useRef, useState, type ImgHTMLAttributes, type SyntheticEvent } from 'react'
import { cachePublicMediaResponse, loadCachedPublicMediaObjectUrl } from './publicMediaCache'
import type { MediaAsset, MediaVariantKey } from './types'

type PublicMediaAssetImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  asset: Pick<MediaAsset, 'storageBucket' | 'variantPaths' | 'urls'>
  fallbackSrc?: string
  variant: MediaVariantKey
}

type CachedSource = {
  key: string
  objectUrl: string
  revoke: boolean
}

export function PublicMediaAssetImage({
  asset,
  fallbackSrc,
  onError,
  onLoad,
  variant,
  ...imageProps
}: PublicMediaAssetImageProps) {
  const path = asset.variantPaths[variant]
  const signedUrl = asset.urls[variant]
  const sourceKey = `${asset.storageBucket}:${path}:${signedUrl}`
  const [cachedSource, setCachedSource] = useState<CachedSource | null>(null)
  const attemptedFallback = useRef<string | null>(null)
  const preferredSource = signedUrl || fallbackSrc || ''
  const source = cachedSource?.key === sourceKey ? cachedSource.objectUrl : preferredSource

  useEffect(() => {
    if (signedUrl) return
    let active = true
    void loadCachedPublicMediaObjectUrl(asset.storageBucket, path).then((objectUrl) => {
      if (!objectUrl) return
      if (!active) {
        URL.revokeObjectURL(objectUrl)
        return
      }
      setCachedSource({ key: sourceKey, objectUrl, revoke: true })
    }).catch(() => undefined)
    return () => { active = false }
  }, [asset.storageBucket, path, signedUrl, sourceKey])

  useEffect(() => () => {
    if (cachedSource?.revoke && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(cachedSource.objectUrl)
  }, [cachedSource])

  const handlers = useMemo(() => ({
    load(event: SyntheticEvent<HTMLImageElement>) {
      if (signedUrl && event.currentTarget.src === signedUrl) {
        void cachePublicMediaResponse(asset.storageBucket, path, signedUrl).catch(() => undefined)
      }
      onLoad?.(event)
    },
    error(event: SyntheticEvent<HTMLImageElement>) {
      if (attemptedFallback.current === sourceKey) {
        onError?.(event)
        return
      }
      attemptedFallback.current = sourceKey
      void loadCachedPublicMediaObjectUrl(asset.storageBucket, path).then((objectUrl) => {
        if (objectUrl) setCachedSource({ key: sourceKey, objectUrl, revoke: true })
        else if (fallbackSrc && source !== fallbackSrc) setCachedSource({ key: sourceKey, objectUrl: fallbackSrc, revoke: false })
        else onError?.(event)
      }).catch(() => onError?.(event))
    },
  }), [asset.storageBucket, fallbackSrc, onError, onLoad, path, signedUrl, source, sourceKey])

  if (!source) return null
  return <img {...imageProps} onError={handlers.error} onLoad={handlers.load} src={source} />
}
