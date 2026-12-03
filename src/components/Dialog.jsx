import { useEffect, useRef } from 'react'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/**
 * Vindu over siden med riktig tastaturoppførsel (WCAG 2.1.2, 2.4.3): fokus flyttes inn når det åpnes,
 * Tab og Shift+Tab blir inni, Escape lukker (om `canClose`), og fokus går tilbake til det som var valgt før.
 * Trykk utenfor vinduet lukker også. `aria` er aria-label eller aria-labelledby.
 */
export default function Dialog({ onClose, canClose = true, className = 'modal', children, ...aria }) {
  const ref = useRef(null)
  const latest = useRef({ onClose, canClose })
  latest.current = { onClose, canClose }

  useEffect(() => {
    const node = ref.current
    const previous = document.activeElement
    const focusable = () => [...node.querySelectorAll(FOCUSABLE)].filter((e) => e.getClientRects().length)
    ;(focusable()[0] ?? node).focus()
    function onKey(event) {
      if (event.key === 'Escape' && latest.current.canClose) { event.preventDefault(); latest.current.onClose(); return }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (!items.length) { event.preventDefault(); return }
      const first = items[0]
      const last = items[items.length - 1]
      if (!node.contains(document.activeElement)) { event.preventDefault(); first.focus() }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (previous?.isConnected && typeof previous.focus === 'function') previous.focus()
    }
  }, [])

  return <div className="modal-backdrop" onClick={() => latest.current.onClose()}>
    <div className={className} role="dialog" aria-modal="true" tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()} {...aria}>{children}</div>
  </div>
}
