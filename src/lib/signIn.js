// Google always sends people back to the start page. Whoever signed in from somewhere else (a link to a
// game, say) is taken back there. MTG Commander Arena (../Regeltisch) leaves the same note.
const NOTE = 'mtg:zurueck'

export function signIn() {
  const here = window.location.pathname + window.location.search
  try { if (here !== '/') sessionStorage.setItem(NOTE, here); else sessionStorage.removeItem(NOTE) } catch { /* then it is the start page */ }
  window.location.href = '/.netlify/functions/google-auth?action=login'
}

/** After signing in: → true if the page is being left for where the person came from. */
export function goBack() {
  try {
    const note = sessionStorage.getItem(NOTE)
    sessionStorage.removeItem(NOTE)
    if (window.location.pathname !== '/' || !/^\/(?![/\\])/.test(note || '')) return false
    window.location.replace(note)
    return true
  } catch { return false }
}
