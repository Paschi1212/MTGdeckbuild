import { useCallback, useMemo, useState } from 'react'
import { useCardInfo } from './useCardInfo'
import { canBeCommander } from '../lib/cardType'
import { guessCommander } from '../lib/guessCommander'
import { setCommanderOverride } from '../lib/commanderOverrides'
import { getDraftDeck, saveDraftDeck } from '../lib/draftDecks'

/** Keeps the commander with the deck itself. A friend's deck is theirs: there it holds for this visit only. */
function rememberCommander(deck, name) {
  if (deck.source === 'manabox') setCommanderOverride(deck.label, name)
  else if (deck.source === 'draft') {
    const draft = getDraftDeck(deck.key.replace(/^draft:/, ''))
    if (draft) saveDraftDeck({ ...draft, commander: name })
  }
}

/**
 * Decks (lib/table/decks.js shape) nobody has named a commander for get the likely one, read from
 * their cards — so no deck is ever locked out for it. Returns { decks, choose(key, name) }; a deck
 * without a named commander carries
 *   guessed: true (the commander is a guess) · reading: true (its cards are still loading) ·
 *   leaders: [names in the deck that could lead it].
 * `decks` must be memoised by the caller.
 */
export function useDeckLeaders(decks) {
  const [chosen, setChosen] = useState({})
  const unnamed = useMemo(() => decks.filter(deck => !deck.commander).flatMap(deck => deck.cards), [decks])
  const { infoOf, ready } = useCardInfo(unnamed)

  const led = useMemo(() => decks.map(deck => {
    if (deck.commander) return deck
    if (chosen[deck.key]) return { ...deck, commander: chosen[deck.key] }
    if (!ready) return { ...deck, reading: true }
    const leaders = [...new Set(deck.cards.filter(card => canBeCommander(infoOf(card))).map(card => card.name))].sort((a, b) => a.localeCompare(b))
    const guess = guessCommander(deck.cards, infoOf, deck.label) || leaders[0]
    return guess ? { ...deck, commander: guess, guessed: true, leaders } : { ...deck, leaders }
  }), [decks, chosen, ready, infoOf])

  const choose = useCallback((key, name) => {
    const deck = decks.find(entry => entry.key === key)
    if (!deck || !name) return
    rememberCommander(deck, name)
    setChosen(previous => ({ ...previous, [key]: name }))
  }, [decks])

  return { decks: led, choose }
}
