import { useEffect, useRef, type RefObject } from 'react'

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

type SuppressedElementState = {
  count: number
  hadInert: boolean
  ariaHidden: string | null
}

type Options = {
  onClose: () => void
  closeDisabled?: boolean
}

const suppressedElements = new WeakMap<HTMLElement, SuppressedElementState>()
const modalStack: HTMLElement[] = []
let scrollLockCount = 0
let previousBodyOverflow = ''

function suppressElement(element: HTMLElement) {
  const current = suppressedElements.get(element)
  if (current) {
    current.count += 1
    return
  }

  suppressedElements.set(element, {
    count: 1,
    hadInert: element.hasAttribute('inert'),
    ariaHidden: element.getAttribute('aria-hidden'),
  })
  element.setAttribute('inert', '')
  element.setAttribute('aria-hidden', 'true')
}

function restoreElement(element: HTMLElement) {
  const state = suppressedElements.get(element)
  if (!state) return
  state.count -= 1
  if (state.count > 0) return

  if (!state.hadInert) element.removeAttribute('inert')
  if (state.ariaHidden === null) element.removeAttribute('aria-hidden')
  else element.setAttribute('aria-hidden', state.ariaHidden)
  suppressedElements.delete(element)
}

function suppressOutsideInteraction(modalRoot: HTMLElement) {
  const suppressed: HTMLElement[] = []
  let branch: HTMLElement | null = modalRoot

  while (branch?.parentElement) {
    const parent: HTMLElement = branch.parentElement
    for (const sibling of Array.from(parent.children)) {
      if (sibling === branch || !(sibling instanceof HTMLElement)) continue
      suppressElement(sibling)
      suppressed.push(sibling)
    }
    if (parent === document.body) break
    branch = parent
  }

  return () => suppressed.forEach(restoreElement)
}

function lockBodyScroll() {
  if (scrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  scrollLockCount += 1

  return () => {
    scrollLockCount = Math.max(0, scrollLockCount - 1)
    if (scrollLockCount === 0) document.body.style.overflow = previousBodyOverflow
  }
}

function getFocusableElements(dialog: HTMLElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector))
    .filter((element) => !element.closest('[hidden], [aria-hidden="true"], [inert]'))
}

/** Applies keyboard focus containment and background isolation to a mounted modal. */
export function useModalAccessibility<T extends HTMLElement>({ onClose, closeDisabled = false }: Options): RefObject<T | null> {
  const dialogRef = useRef<T>(null)
  const onCloseRef = useRef(onClose)
  const closeDisabledRef = useRef(closeDisabled)

  useEffect(() => {
    onCloseRef.current = onClose
    closeDisabledRef.current = closeDisabled
  }, [closeDisabled, onClose])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const modalRoot = dialog.closest<HTMLElement>('[data-modal-root]') ?? dialog
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const restoreOutsideInteraction = suppressOutsideInteraction(modalRoot)
    const restoreBodyScroll = lockBodyScroll()
    modalStack.push(dialog)

    const initialFocus = dialog.querySelector<HTMLElement>('[data-dialog-initial-focus]')
      ?? getFocusableElements(dialog)[0]
      ?? dialog
    initialFocus.focus()

    const isTopmostModal = () => modalStack.at(-1) === dialog
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTopmostModal()) return
      if (event.key === 'Escape' && !closeDisabledRef.current) {
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return

      const focusableElements = getFocusableElements(dialog)
      if (focusableElements.length === 0) {
        event.preventDefault()
        dialog.focus()
        return
      }

      const first = focusableElements[0]
      const last = focusableElements[focusableElements.length - 1]
      const activeElement = document.activeElement
      if (event.shiftKey && (activeElement === first || !dialog.contains(activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (activeElement === last || !dialog.contains(activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }

    const containFocus = (event: FocusEvent) => {
      if (!isTopmostModal() || dialog.contains(event.target as Node)) return
      initialFocus.focus()
    }

    document.addEventListener('keydown', handleKeyDown, true)
    document.addEventListener('focusin', containFocus, true)

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true)
      document.removeEventListener('focusin', containFocus, true)
      const stackIndex = modalStack.lastIndexOf(dialog)
      if (stackIndex >= 0) modalStack.splice(stackIndex, 1)
      restoreOutsideInteraction()
      restoreBodyScroll()
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
    }
  }, [])

  return dialogRef
}
