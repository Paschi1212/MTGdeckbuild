const letters = (value) => [].concat(value || []).join(' ').split(/[\s,]+/).filter(Boolean)
/** The colors a card stands for: its color identity, or its own colors where only those are known. */
export const identityOf = (info) => letters(info?.colorIdentity ?? info?.colors)

/**
 * Who probably leads this deck — only a first guess until the player confirms one ("Merken").
 * The commander's colors must cover every colored card in the deck (color identity): "most
 * expensive legend" alone picked Sheoldred (black) in a blue-black Wrexial deck. Among the
 * legends that fit, one the deck is named after wins ("Mirko" → Mirko, Obsessive Theorist), then
 * the priciest; if none covers everything alone (partners), all compete.
 * `infoOf(card)`: the card's Scryfall data, or nothing while it isn't known.
 */
export function guessCommander(cards, infoOf, deckName = '') {
  const title = deckName.toLowerCase()
  const namesDeck = ({ card }) => card.name.toLowerCase().split(/[^\p{L}]+/u).some(word => word.length > 3 && title.includes(word))
  const known = cards.map(card => ({ card, info: infoOf(card) })).filter(entry => entry.info)
  const deckColors = new Set(known.filter(({ info }) => !info.typeLine?.includes('Land')).flatMap(({ info }) => identityOf(info)))
  const legends = known.filter(({ info }) => info.typeLine?.includes('Legendary') && (info.typeLine.includes('Creature') || info.typeLine.includes('Planeswalker')))
  const fitting = legends.filter(({ info }) => { const own = identityOf(info); return [...deckColors].every(color => own.includes(color)) })
  const pool = fitting.length ? fitting : legends
  pool.sort((a, b) => (namesDeck(b) - namesDeck(a)) || (b.info.eur || 0) - (a.info.eur || 0))
  return pool[0]?.card.name || ''
}
