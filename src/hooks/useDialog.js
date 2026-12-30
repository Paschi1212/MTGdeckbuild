import { useEffect, useRef } from 'react'

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex="0"]'
const visible = (element) => element.getClientRects().length > 0
const open = [] // the open windows, topmost last: only that one hears Esc and keeps the focus

/**
 * One behaviour for everything that opens on top of the page: the focus moves in (to
 * [data-autofocus] or the first control), Tab stays inside, Esc closes the topmost, and afterwards
 * the focus is back where it was. Put the returned ref on the window's box (tabIndex -1).
 * `active`: for components that stay mounted while closed.
 */
export function useDialog(onClose, active = true) {
  const box = useRef(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    if (!active) return undefined
    const opener = document.activeElement
    const group = opener?.closest?.('[data-cardgroup]')
    const entry = {}
    open.push(entry)
    const controls = () => [...(box.current?.querySelectorAll(FOCUSABLE) || [])].filter(visible)
    if (box.current && !box.current.contains(document.activeElement)) {
      (box.current.querySelector('[data-autofocus]') || controls()[0] || box.current).focus({ preventScroll: true })
    }
    const onKey = (event) => {
      if (open[open.length - 1] !== entry) return
      if (event.key === 'Escape' && close.current) {
        event.preventDefault()
        event.stopPropagation()
        close.current()
      } else if (event.key === 'Tab' && box.current) {
        const list = controls()
        if (!list.length) { event.preventDefault(); return }
        const at = list.indexOf(document.activeElement)
        if (event.shiftKey ? at <= 0 : at === -1 || at === list.length - 1) {
          event.preventDefault()
          list[event.shiftKey ? list.length - 1 : 0].focus()
        }
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      open.splice(open.indexOf(entry), 1)
      // The card that opened a menu may be gone (played, discarded): then its zone keeps the focus.
      const back = opener?.isConnected ? opener : group?.querySelector('[data-card]')
      if (back && back !== document.body) back.focus?.({ preventScroll: true })
    }
  }, [active])

  return box
}
