import { scheduleCloudPush } from './cloudSync'

// Decks taken over from a draft ("In meine Decks übernehmen") — real decks in this app without
// being in ManaBox. They live apart from the uploaded collection (a new ManaBox upload never
// touches them) and are laid over it when the collection is loaded (applyAppDecks):
//   - free copies the player owns move from their binders into the deck — the collection's
//     totals stay the same, but those copies count as built in from now on;
//   - copies the player doesn't own stay listed as missing.
// Once a ManaBox deck of the same name exists (the deck was built there), that one counts.

const STORAGE_KEY = 'mtg_app_decks'

export function loadAppDecks() {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function persist(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  scheduleCloudPush()
}

export function getAppDeck(name) {
  return loadAppDecks().find(deck => deck.name === name) || null
}

/** A name no ManaBox deck or app deck has yet ("Name", "Name (2)", …). */
export function freeDeckName(name, takenNames) {
  const taken = new Set([...takenNames, ...loadAppDecks().map(deck => deck.name)])
  const base = String(name || 'Deck').trim() || 'Deck'
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) if (!taken.has(`${base} (${n})`)) return `${base} (${n})`
}

/** cards: [{ name, count, scryfallId?, price? }] — the deck only, no sideboard. */
export function addAppDeck({ name, commander, cards }) {
  const deck = {
    name,
    commander: commander || '',
    cards: cards.filter(card => card?.name).map(card => ({
      name: card.name,
      count: Math.max(1, card.count || 1),
      scryfallId: card.scryfallId || '',
      price: card.price || 0
    })),
    createdAt: new Date().toISOString()
  }
  persist([...loadAppDecks().filter(d => d.name !== name), deck])
  return deck
}

export function removeAppDeck(name) {
  persist(loadAppDecks().filter(deck => deck.name !== name))
}

/**
 * The collection with the app decks built in (see above). Pure: returns a new object, the
 * stored collection stays as uploaded. Missing copies are in collection.appDeckMissing[name].
 */
export function applyAppDecks(collection, appDecks = loadAppDecks()) {
  if (!appDecks.length) return collection
  const base = collection || { cards: [], decks: [], totalCards: 0, totalValue: 0, uniqueCardNames: [], unsortedCount: 0 }
  const realDecks = new Set((base.decks || []).map(deck => deck.name))
  const cards = (base.cards || []).map(card => ({ ...card }))
  const decks = [...(base.decks || [])]
  const appDeckMissing = {}
  let unsortedCount = base.unsortedCount || 0

  for (const deck of appDecks) {
    if (!deck?.name || realDecks.has(deck.name)) continue
    const built = []
    const missing = []
    for (const wanted of deck.cards || []) {
      let need = wanted.count || 1
      // Free copies first from the binders (not from other decks).
      for (const row of cards) {
        if (need <= 0) break
        if (row.name !== wanted.name || row.binderType === 'deck' || !(row.quantity > 0)) continue
        const take = Math.min(need, row.quantity)
        row.quantity -= take
        need -= take
        unsortedCount -= take
        built.push({ ...row, quantity: take, binderName: deck.name, binderType: 'deck', appDeck: true })
      }
      if (need > 0) missing.push({ name: wanted.name, quantity: need, scryfallId: wanted.scryfallId || '', purchasePrice: wanted.price || 0 })
    }
    cards.push(...built)
    appDeckMissing[deck.name] = missing
    decks.push({
      name: deck.name,
      appDeck: true,
      cardCount: built.reduce((sum, row) => sum + row.quantity, 0),
      missingCount: missing.reduce((sum, card) => sum + card.quantity, 0),
      totalValue: Math.round(built.reduce((sum, row) => sum + (row.purchasePrice || 0) * row.quantity, 0) * 100) / 100
    })
  }

  return { ...base, cards: cards.filter(card => card.quantity > 0), decks, unsortedCount, appDeckMissing }
}
