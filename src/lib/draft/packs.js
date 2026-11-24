// Boosters from a set's cards (see netlify/functions/draft-data.js for the card shape).
//
//   normal    — 15 cards, like a draft booster: 1 rare or mythic (about 1 in 8 is mythic),
//               3 uncommons, 10 commons, 1 basic land (no special sheets or foils)
//   commander — 20 cards like Commander Legends: 2 legendary creatures (from the set, or
//               from all of Magic when the set has too few), 1 rare/mythic, 3 uncommons, 14 commons

export const MODES = {
  normal: { label: 'Draft', packSize: 15, picksPerTurn: 1, minDeck: 40, life: 20 },
  commander: { label: 'Commander-Draft', packSize: 20, picksPerTurn: 2, minDeck: 60, life: 40 }
}
export const ROUNDS = 3

// Special prints (borderless, showcase, extended art, full art, serialized) — the same card with
// another picture, chosen per draft. The chances are this app's own, not Wizards' pack odds:
//   rare   — the pack's rare/mythic comes as a special print (if the set has one of it)
//   other  — each other card
//   basic  — the basic land as a full-art print
//   serial — the rare slot becomes one of the set's serialized cards (a jackpot)
export const SPECIALS = {
  off: { label: 'Aus', hint: 'Nur die normalen Drucke.' },
  some: { label: 'Gelegentlich', hint: 'Etwa jeder 4. Booster mit Sonderdruck-Rare, selten bei Commons/Uncommons; Serialized ca. 1 in 300 Boostern.', rare: 0.25, other: 0.03, basic: 0.5, serial: 1 / 300 },
  many: { label: 'Collector-Feeling', hint: 'Meist eine Sonderdruck-Rare, öfter auch bei den anderen Karten; Serialized ca. 1 in 40 Boostern.', rare: 0.75, other: 0.15, basic: 1, serial: 1 / 40 }
}

let uidCounter = 0
const uid = () => `${Date.now().toString(36)}${(uidCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

function randomInt(max) {
  return crypto.getRandomValues(new Uint32Array(1))[0] % max
}

const chance = (p) => p > 0 && crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 < p

// A card swapped for one of its special prints (same name, rules and rarity, other picture).
function dress(card, variants, p) {
  if (!chance(p)) return card
  const prints = (variants || []).filter(v => v.n === card.n && !v.serial)
  return prints.length ? { ...card, ...prints[randomInt(prints.length)], r: card.r } : card
}

// `count` different cards from `list` (fewer if the list is shorter), avoiding names in `taken`.
function draw(list, count, taken) {
  const pool = list.filter(card => !taken.has(card.n))
  const picked = []
  while (picked.length < count && pool.length) {
    const card = pool.splice(randomInt(pool.length), 1)[0]
    taken.add(card.n)
    picked.push(card)
  }
  return picked
}

const MIN_SET_LEGENDS = 8

/**
 * One booster. `setCards`: the set's cards, `legends`: legendary creatures of all Magic
 * (commander mode, used when the set has fewer than 8).
 */
export function makePack(setCards, mode, legends = [], variants = [], specials = 'off') {
  const playable = setCards.filter(card => !card.basic)
  const byRarity = (r) => playable.filter(card => card.r === r)
  const commons = byRarity('c')
  const uncommons = byRarity('u')
  const rares = byRarity('r')
  const mythics = byRarity('m')
  const taken = new Set()
  const cards = []

  if (mode === 'commander') {
    const setLegends = playable.filter(card => card.leg)
    cards.push(...draw(setLegends.length >= MIN_SET_LEGENDS ? setLegends : [...setLegends, ...legends], 2, taken))
  }
  const rareSlot = mythics.length && randomInt(8) === 0 ? mythics : rares.length ? rares : mythics
  cards.push(...draw(rareSlot.length ? rareSlot : uncommons, 1, taken))
  cards.push(...draw(uncommons.length ? uncommons : commons, 3, taken))
  const size = MODES[mode].packSize
  const basics = setCards.filter(card => card.basic)
  const commonCount = size - cards.length - (mode === 'normal' && basics.length ? 1 : 0)
  cards.push(...draw(commons.length ? commons : playable, commonCount, taken))
  if (mode === 'normal' && basics.length) cards.push(...draw(basics, 1, new Set()))
  // Small or odd sets: fill up from anything left so every pack has its full size.
  if (cards.length < size) cards.push(...draw(playable, size - cards.length, taken))

  const odds = SPECIALS[specials]
  if (odds?.rare) {
    const rareIndex = cards.findIndex(card => (card.r === 'r' || card.r === 'm') && !card.leg)
    const serials = (variants || []).filter(v => v.serial && !taken.has(v.n))
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i]
      if (i === rareIndex && serials.length && chance(odds.serial)) cards[i] = serials[randomInt(serials.length)]
      else cards[i] = dress(card, variants, card.basic ? odds.basic : (card.r === 'r' || card.r === 'm') ? odds.rare : odds.other)
    }
  }

  return { id: uid(), cards: cards.map(card => ({ ...card, uid: uid() })) }
}

/** Every player's three boosters: { [playerId]: [pack, pack, pack] }. `setsByRound`: [code ×3]. */
export function makeAllPacks(playerIds, setsByRound, cardsBySet, mode, legends, variantsBySet = {}, specials = 'off') {
  return Object.fromEntries(playerIds.map(playerId => [
    playerId,
    setsByRound.map(code => makePack(cardsBySet[code] || [], mode, legends, variantsBySet[code], specials))
  ]))
}

const RARITY_ORDER = { m: 0, r: 1, u: 2, c: 3 }
export const byRarity = (a, b) => (RARITY_ORDER[a.r] ?? 4) - (RARITY_ORDER[b.r] ?? 4)

// What the timer (or a player who left) takes: in a commander draft a legend first, otherwise
// the rarest cards — a simple, predictable choice the others can live with.
export function autoPick(pack, count, mode) {
  return [...pack.cards]
    .sort((a, b) => (mode === 'commander' ? (b.leg - a.leg) : 0) || byRarity(a, b))
    .slice(0, count)
    .map(card => card.uid)
}

// ── Bots (fill empty draft seats; they draft only and don't come to the game table) ──────
export const BOT_NAMES = ['Urza', 'Mishra', 'Jaya', 'Teferi', 'Nissa', 'Chandra', 'Liliana', 'Karn']
const RARITY_SCORE = { m: 4, r: 3.5, u: 2, c: 1 }
const colorsOf = (card) => [...String(card.ci || '')]

/**
 * A bot's pick, like a sensible human: rare cards first; from the 5th pick on it stays in its
 * two strongest colors. In a commander draft it takes a legend early and then keeps to that
 * legend's colors.
 */
export function botPick(pack, pool, count, mode) {
  const weights = {}
  for (const card of pool) {
    if (/Land/.test(card.t)) continue
    for (const color of colorsOf(card)) weights[color] = (weights[color] || 0) + (RARITY_SCORE[card.r] || 1)
  }
  const top = Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([color]) => color)
  const legend = mode === 'commander' ? pool.find(card => card.leg) : null
  const identity = legend ? colorsOf(legend) : null

  const score = (card) => {
    let value = (RARITY_SCORE[card.r] || 1) + Math.random() * 0.5
    if (card.basic) return 0
    const colors = colorsOf(card)
    if (mode === 'commander') {
      if (!legend && card.leg) value += 3
      if (identity) value += colors.every(c => identity.includes(c)) ? 2.5 : -3
    } else if (pool.length >= 4 && top.length) {
      if (!colors.length) value += 0.5
      else value += colors.every(c => top.includes(c)) ? 2 : -1.5
    }
    return value
  }
  return [...pack.cards]
    .map(card => ({ uid: card.uid, value: score(card) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, count)
    .map(entry => entry.uid)
}

// Pool order: colors W U B R G, then multicolored, colorless, lands — by mana value inside.
const COLOR_ORDER = ['W', 'U', 'B', 'R', 'G']
export function sortPool(cards) {
  const colorKey = (card) => {
    const ci = String(card.ci || '')
    if (!ci) return /Land/.test(card.t) ? 7 : 6
    if (ci.length > 1) return 5
    return COLOR_ORDER.indexOf(ci)
  }
  return [...cards].sort((a, b) => colorKey(a) - colorKey(b) || (a.cmc || 0) - (b.cmc || 0) || a.n.localeCompare(b.n))
}
