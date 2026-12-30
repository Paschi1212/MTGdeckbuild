import { getCardsForBinder } from './collection'
import { getCommanderOverride } from './commanderOverrides'
import { deckKey, draftKey, loadRecentDecks } from './recentDecks'

// A Commander deck: 100 cards, the commander among them.
export const DECK_SIZE = 100

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0)
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Decks and drafts in one shape, the one opened or changed last first:
 * { key, kind: 'deck' | 'draft', name, commander, cards: [{ name, count, scryfallId }], size,
 *   toBuy, value, touched, draft }
 * `size` counts the commander, `toBuy` the copies the player doesn't own (decks taken over from a draft).
 */
export function listDecks(collection, drafts) {
  const recent = loadRecentDecks()
  const decks = (collection?.decks || []).map(deck => {
    const cards = getCardsForBinder(collection, deck.name).map(card => ({ name: card.name, count: card.quantity || 1, scryfallId: card.scryfallId || '' }))
    return {
      key: deckKey(deck.name),
      kind: 'deck',
      name: deck.name,
      commander: getCommanderOverride(deck.name).trim(),
      cards,
      size: sum(cards, card => card.count),
      toBuy: deck.missingCount || 0,
      value: deck.totalValue || 0,
      touched: recent[deckKey(deck.name)] || 0
    }
  })
  const proposals = drafts.map(draft => {
    const commander = (draft.commander || '').trim()
    const main = (draft.cards || []).filter(card => card.name && !card.side)
    const cards = main.map(card => ({ name: card.name, count: card.count || 1, scryfallId: card.scryfallId || '' }))
    if (commander && !cards.some(card => sameName(card.name, commander))) cards.unshift({ name: commander, count: 1, scryfallId: '' })
    return {
      key: draftKey(draft.id),
      kind: 'draft',
      name: draft.name || commander || 'Unbenannter Entwurf',
      commander,
      cards,
      size: sum(cards, card => card.count),
      toBuy: 0,
      value: sum(main, card => (card.count || 1) * (card.price || 0)),
      touched: Math.max(recent[draftKey(draft.id)] || 0, new Date(draft.updatedAt).getTime() || 0),
      draft
    }
  })
  return [...decks, ...proposals].sort((a, b) => b.touched - a.touched)
}

/** What still separates the deck from being playable: { text, open } — "4 fehlen", "komplett". */
export function deckState({ size, toBuy }) {
  if (size > DECK_SIZE) return { text: `${size - DECK_SIZE} zu viel`, open: true }
  if (size < DECK_SIZE) return { text: size === DECK_SIZE - 1 ? '1 fehlt' : `${DECK_SIZE - size} fehlen`, open: true }
  if (toBuy) return { text: `${toBuy} zu kaufen`, open: true }
  return { text: 'komplett', open: false }
}

/** Router target of a deck: the deck itself, or with `edit` straight into the editor. */
export function deckLink(deck, { edit = false } = {}) {
  if (deck.kind === 'draft') {
    const { id, commander, cards, strategyNote } = deck.draft
    return { to: '/edit-deck', state: { draftId: id, commander, cards, strategyNote } }
  }
  return { to: `/decks/${encodeURIComponent(deck.name)}`, state: edit ? { tab: 'editor' } : undefined }
}

export const analysisLink = (deck) => (deck.kind === 'draft'
  ? { to: `/drafts/${deck.draft.id}/analyse` }
  : { to: `/decks/${encodeURIComponent(deck.name)}`, state: { tab: 'analyse' } })

const PARTS = [
  ['W', 'Weiß'], ['U', 'Blau'], ['B', 'Schwarz'], ['R', 'Rot'], ['G', 'Grün'],
  ['M', 'Mehrfarbig'], ['C', 'Farblos'], ['L', 'Länder'], ['X', 'Noch nicht erkannt']
]

/** The deck by card colour, lands apart: [{ id, label, count }], only what occurs. */
export function colorParts(cards, infoOf) {
  const counts = {}
  for (const card of cards) {
    const info = infoOf(card)
    const colors = [].concat(info?.colors || []).join(' ').split(/[\s,]+/).filter(Boolean)
    const id = !info ? 'X'
      : /Land/.test(String(info.typeLine || '').split('//')[0]) ? 'L'
        : colors.length > 1 ? 'M' : colors[0] || 'C'
    counts[id] = (counts[id] || 0) + card.count
  }
  return PARTS.filter(([id]) => counts[id]).map(([id, label]) => ({ id, label, count: counts[id] }))
}

/**
 * Who leads the deck, as shown next to its name. `guessed`: read from the cards, not confirmed;
 * `reading`: those cards are still loading.
 */
export function leaderLabel({ commander, guessed, reading }) {
  if (commander) return guessed ? `vermutlich ${commander}` : commander
  return reading ? 'Lese Karten …' : 'Commander noch nicht festgelegt'
}
