import { cn } from '../../lib/utils'
import type { ReactNode } from 'react'

type BrandMarkProps = {
  compact?: boolean
  inverse?: boolean
  className?: string
  logo?: ReactNode
  name?: string
  subtitle?: string
}

export function BrandMark({
  compact = false,
  inverse = false,
  className,
  logo,
  name = 'D-Connect',
  subtitle = 'Blok D Nirwana Residence',
}: BrandMarkProps) {
  return (
    <span className={cn('brand-mark', inverse && 'brand-mark--inverse', className)}>
      {logo ?? <img src="/brand/d-connect-icon.webp" alt="" width="56" height="56" />}
      {!compact && (
        <span className="brand-mark__copy">
          <strong>{name}</strong>
          <small>{subtitle}</small>
        </span>
      )}
    </span>
  )
}
