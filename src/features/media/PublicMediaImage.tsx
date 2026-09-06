import { useEffect, useState } from 'react'
import { PublicMediaAssetImage } from './PublicMediaAssetImage'
import { getPublicMedia, type PublicMediaAsset } from './publicMediaService'

export function PublicMediaImage({
  mediaId,
  alt,
  className,
  fallbackSrc,
  loading = 'lazy',
  width,
  height,
}: {
  mediaId: string
  alt: string
  className?: string
  fallbackSrc?: string
  loading?: 'eager' | 'lazy'
  width?: number
  height?: number
}) {
  const [asset, setAsset] = useState<PublicMediaAsset | null>(null)
  useEffect(() => {
    let active = true
    void getPublicMedia(mediaId).then((value) => { if (active) setAsset(value) }).catch(() => undefined)
    return () => { active = false }
  }, [mediaId])
  return asset
    ? <PublicMediaAssetImage asset={asset} alt={asset.altText || alt} className={className} fallbackSrc={fallbackSrc} height={asset.height ?? height} loading={loading} variant="large" width={asset.width ?? width} />
    : fallbackSrc ? <img alt={alt} className={className} height={height} loading={loading} src={fallbackSrc} width={width} /> : null
}
