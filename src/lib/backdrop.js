// The background of every page (components/Backdrop.jsx): `light` = the artwork whose soft light
// lies behind the page head, `paused` = the map stands still.
const PAUSE_KEY = 'mtg_scenery_paused'
const read = () => { try { return localStorage.getItem(PAUSE_KEY) === '1' } catch { return false } }

let state = { light: null, paused: read() }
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

export const setLight = (art) => set({ light: art || null })
export function pauseBackdrop(paused) {
  try { localStorage.setItem(PAUSE_KEY, paused ? '1' : '0') } catch { /* applies for this visit */ }
  set({ paused })
}
