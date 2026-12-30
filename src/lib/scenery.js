// The landscape behind the start page (components/Scenery.jsx) lights the lands of a deck's
// colours. Any component can set them: `base` = the current deck (dim), `hover` = what the
// pointer or the focus is on (bright). Colours as a string: "WBR".
const PAUSE_KEY = 'mtg_scenery_paused'
const read = () => { try { return localStorage.getItem(PAUSE_KEY) === '1' } catch { return false } }

let state = { base: '', hover: null, paused: read() }
const listeners = new Set()

export const getScenery = () => state
export function subscribeScenery(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function set(patch) {
  state = { ...state, ...patch }
  for (const listener of listeners) listener(state)
}

export const lightBase = (colors) => set({ base: colors })
export const lightHover = (colors) => set({ hover: colors })
export function pauseScenery(paused) {
  try { localStorage.setItem(PAUSE_KEY, paused ? '1' : '0') } catch { /* applies for this visit */ }
  set({ paused })
}

/** Props for anything that stands for a deck or colours: pointing at it lights its lands. */
export const lights = (colors) => ({
  onPointerEnter: () => lightHover(colors),
  onPointerLeave: () => lightHover(null),
  onFocus: () => lightHover(colors),
  onBlur: () => lightHover(null)
})
