import { useEffect, useRef, useState } from 'react'

/**
 * Long lists in portions: only the first `step` entries exist, the next ones come shortly before
 * the player reaches the end. Returns { shown, more } — put `more` as ref on an element right
 * behind the list. Starts over whenever `list` changes.
 */
export function useMoreOnScroll(list, step = 60) {
  const [state, setState] = useState({ list, shown: step })
  const shown = state.list === list ? state.shown : step
  const more = useRef(null)
  useEffect(() => {
    if (!more.current || shown >= list.length) return undefined
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setState({ list, shown: shown + step })
    }, { rootMargin: '900px 0px' })
    observer.observe(more.current)
    return () => observer.disconnect()
  }, [list, shown, step])
  return { shown, more }
}
