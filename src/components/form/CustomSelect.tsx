import { ChevronDown } from 'lucide-react'
import { forwardRef, type SelectHTMLAttributes } from 'react'

/**
 * Consistent select chrome without replacing the native control. Keeping the
 * native element preserves keyboard, touch, form-library, and screen-reader
 * behaviour while the wrapper owns the visual arrow and spacing.
 */
export const CustomSelect = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function CustomSelect(
  { className, children, ...props },
  ref,
) {
  return (
    <span className="dconnect-select">
      <select {...props} className={className} ref={ref}>
        {children}
      </select>
      <ChevronDown aria-hidden="true" className="dconnect-select__arrow" size={16} strokeWidth={2} />
    </span>
  )
})
