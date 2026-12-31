// The map behind every page (components/Backdrop.jsx) takes the light of a deck: its artwork
// behind the page head, its colours in the lines. Any component can set them: `base` = the deck
// this page is about, `hover` = what the pointer or the focus is on.
// A light is { colors: "WBR", art: url }; both may be missing.
const PAUSE_KEY = 'mtg_scenery_paused'
const read = () => { try { return localStorage.getItem(PAUSE_KEY) === '1' } catch { return false } }

let state = { base: null, hover: null, paused: read() }
const listeners = new Set()

export const getBackdrop = () => state
export function subscribeBackdrop(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function set(patch) {
  state = { ...state, ...patch }
  for (const listener of listeners) listener(state)
}

export const lightBase = (light) => set({ base: light })
export const lightHover = (light) => set({ hover: light })
export function pauseBackdrop(paused) {
  try { localStorage.setItem(PAUSE_KEY, paused ? '1' : '0') } catch { /* applies for this visit */ }
  set({ paused })
}

/** Props for anything that stands for a deck or colours: pointing at it brings its light. */
export const lights = (colors, art) => {
  const on = () => lightHover({ colors: colors || '', art })
  const off = () => lightHover(null)
  return { onPointerEnter: on, onPointerLeave: off, onFocus: on, onBlur: off }
}
