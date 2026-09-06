import type { CSSProperties, ReactNode } from 'react'

export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <div className={['reveal-block', className].filter(Boolean).join(' ')} style={{ '--reveal-delay': `${delay}s` } as CSSProperties}>
      {children}
    </div>
  )
}
