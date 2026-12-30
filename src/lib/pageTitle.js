// What the browser tab says, by address — so several open tabs can be told apart.
const SITE = 'MTG Deck Builder'
const TITLES = [
  [/^\/decks\/(.+)$/, (name) => decodeURIComponent(name)],
  [/^\/decks\/?$/, 'Meine Decks'],
  [/^\/karten-pruefen/, 'Neue Karten einordnen'],
  [/^\/upload/, 'Sammlung hochladen'],
  [/^\/collection/, 'Meine Sammlung'],
  [/^\/(select-commander|strategy|chat-builder)/, 'Deck bauen'],
  [/^\/edit-deck/, 'Editor'],
  [/^\/(analyze|drafts\/)/, 'Deck-Analyse'],
  [/^\/spieltisch/, 'Spieltisch'],
  [/^\/draft/, 'Draft'],
  [/^\/einstellungen/, 'Einstellungen'],
  [/^\/claude-modus/, 'KI-Modus'],
  [/^\/privacy/, 'Datenschutz']
]

export function pageTitle(pathname) {
  for (const [pattern, title] of TITLES) {
    const match = pattern.exec(pathname)
    if (match) return `${typeof title === 'function' ? title(match[1]) : title} – ${SITE}`
  }
  return SITE
}
