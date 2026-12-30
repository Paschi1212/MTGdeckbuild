import { useMemo } from 'react'
import { useCardInfo } from './useCardInfo'
import { COLORS } from '../components/LandStone'
import { guessCommander, identityOf } from '../lib/guessCommander'

/**
 * Who leads each deck of listDecks(), with art and colours: { decks, leaderOf, colorsOf, ready }.
 * Decks nobody has named a commander for get the likely one, read from their cards and marked
 * `guessed` (`reading` while those cards load) — for the first `limit` decks only.
 * `listed` must be memoised by the caller.
 */
export function useDeckCovers(listed, limit = Infinity) {
  const commanders = useMemo(() => [...new Set(listed.map(deck => deck.commander).filter(Boolean))].map(name => ({ name })), [listed])
  const { infoOf, ready } = useCardInfo(commanders)
  const unnamed = useMemo(() => listed.slice(0, limit).filter(deck => !deck.commander).flatMap(deck => deck.cards), [listed, limit])
  const cards = useCardInfo(unnamed)
  const decks = useMemo(() => listed.map((deck, i) => {
    if (deck.commander || i >= limit) return deck
    if (!cards.ready) return { ...deck, reading: true }
    const guess = guessCommander(deck.cards, cards.infoOf, deck.name)
    return guess ? { ...deck, commander: guess, guessed: true, leader: cards.infoOf(deck.cards.find(card => card.name === guess)) } : deck
  }), [listed, limit, cards.ready, cards.infoOf])

  const leaderOf = (deck) => deck.leader || (deck.commander ? infoOf({ name: deck.commander }) : null)
  // The colour identity of a deck, "WBR" — null while it isn't known.
  const colorsOf = (deck) => {
    const leader = deck && leaderOf(deck)
    return leader ? COLORS.filter(color => identityOf(leader).includes(color)).join('') : null
  }
  return { decks, leaderOf, colorsOf, ready }
}
