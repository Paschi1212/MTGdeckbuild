// When a deck was last opened on this device — the start page leads with it. Kept per device
// (a convenience, not data): on the PC you may be building another deck than on the tablet.
const KEY = 'mtg_recent_decks'
const KEEP = 40

export const deckKey = (name) => `deck:${name}`
export const draftKey = (id) => `draft:${id}`

export function loadRecentDecks() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
    return saved && typeof saved === 'object' ? saved : {}
  } catch {
    return {}
  }
}

export function rememberDeck(key) {
  try {
    const next = Object.entries({ ...loadRecentDecks(), [key]: Date.now() }).sort((a, b) => b[1] - a[1]).slice(0, KEEP)
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(next)))
  } catch { /* storage full or blocked: the start page falls back to the newest draft */ }
}
