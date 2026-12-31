import { useCallback, useEffect, useRef, useState } from 'react'
import { loadCardData } from '../cardData'
import { safeSetItem } from '../storage'

// A player's cards at the table, like the Live Tester:
//   private (never leaves this browser): library order, hand
//   public (sent to everyone as a snapshot of this player's board): battlefield with positions
//   and tapped state, graveyard, exile, command zone — plus how many cards are in hand/library.
// Each player is the only one who changes their own cards (as at a real table), so boards never
// conflict: the newest snapshot of a player is simply that player's board.
// One browser usually runs one board; on the practice table it runs all of them.

// Battlefield coordinates are virtual (BF_W × BF_H), so every screen draws the same layout,
// just scaled — a card at the right edge on your screen is at the right edge everywhere.
export const BF_W = 1000
export const BF_H = 500
export const CARD_W = 70
export const CARD_H = 98

const clamp = (value, max) => Math.max(0, Math.min(max, value))
/**
 * The battlefield at any width and height (the table fills the screen, so its shape varies): how
 * big its cards are, where a card lies in pixels (`place`) and which virtual position a spot on
 * screen stands for (`read`). Edges stay edges in every shape.
 */
export function fieldLayout(width, height) {
  // Up to three rows: the lower one may cover the foot of the upper one, never its name and picture.
  const byHeight = Math.max(height * 0.3, Math.min(130, height * 0.36), Math.min(84, height * 0.42))
  const cardH = Math.round(Math.max(24, Math.min(byHeight, Math.max(46, width * 0.11) * 1.4, 190)))
  const cardW = cardH / 1.4
  const freeX = Math.max(1, width - cardW)
  const freeY = Math.max(1, height - cardH)
  return {
    cardW,
    place: (card) => ({
      left: clamp((card.x / (BF_W - CARD_W)) * freeX, width - (card.tapped ? cardH : cardW)),
      top: clamp((card.y / (BF_H - CARD_H)) * freeY, height - (card.tapped ? cardW : cardH))
    }),
    read: (left, top) => ({ x: (left / freeX) * (BF_W - CARD_W), y: (top / freeY) * (BF_H - CARD_H) })
  }
}

const BOARDS_PREFIX = 'mtg_table_boards:'
export const ZONES = ['library', 'hand', 'battlefield', 'graveyard', 'exile', 'command']
export const ZONE_LABEL = {
  library: 'Bibliothek', hand: 'Hand', battlefield: 'Spielfeld', graveyard: 'Friedhof', exile: 'Exil', command: 'Commandzone'
}

function shuffle(cards) {
  const result = [...cards]
  for (let i = result.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

const sameName = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase()

/** A fresh game: commander in the command zone, the rest shuffled, seven drawn. */
export function createBoard(deck, idPrefix) {
  let n = 0
  const instances = []
  let commanderPlaced = false
  for (const card of deck?.cards || []) {
    for (let i = 0; i < (card.count || 1); i++) {
      const isCommander = !commanderPlaced && sameName(card.name, deck.commander)
      if (isCommander) commanderPlaced = true
      instances.push({ iid: `${idPrefix}-${n++}`, name: card.name, scryfallId: card.scryfallId || '', image: null, commander: isCommander })
    }
  }
  // A commander that isn't in the list itself (drafts keep it apart) still gets its card.
  if (!commanderPlaced && deck?.commander) {
    instances.push({ iid: `${idPrefix}-${n++}`, name: deck.commander, scryfallId: '', image: null, commander: true })
  }
  const library = shuffle(instances.filter(card => !card.commander))
  return {
    library: library.slice(7),
    hand: library.slice(0, 7),
    battlefield: [],
    graveyard: [],
    exile: [],
    command: instances.filter(card => card.commander),
    mulligans: 0
  }
}

const publicCard = ({ iid, name, image, tapped, x, y, commander, token, counters, pt, saga, type, back, flipped, rotated, faceStats, owner, ownerName }) => ({
  iid, name, image, tapped: Boolean(tapped), x, y, commander: Boolean(commander),
  ...(type ? { type } : {}),
  // Under someone else's control: `owner` = the player it belongs to (absent = the board's player).
  ...(owner ? { owner, ownerName: ownerName || '' } : {}),
  // Double-faced: name/image are the face that's up; the other one for "Andere Seite ansehen".
  ...(back?.image ? { back: { name: back.name, image: back.image, ...(back.rotated ? { rotated: true } : {}) } } : {}),
  ...(flipped ? { flipped: true } : {}),
  ...(rotated ? { rotated: true } : {}),
  ...(faceStats ? { faceStats } : {}),
  ...(saga ? { saga } : {}),
  ...(token ? { token: true } : {}),
  ...(pt ? { pt } : {}),
  ...(counters && Object.keys(counters).length ? { counters } : {})
})

// Marks for counters on cards. Keys are stored as written; these are the usual ones.
export const CARD_COUNTERS = [
  { key: '+1/+1', label: '+1/+1' },
  { key: '-1/-1', label: '−1/−1' },
  { key: 'loyalty', label: 'Loyalität' },
  { key: 'charge', label: 'Ladung' },
  { key: 'shield', label: 'Schild' },
  { key: 'time', label: 'Zeit' },
  { key: 'lore', label: 'Kapitel' },
  { key: 'stun', label: 'Betäubung' }
]
export const counterLabel = (key) => CARD_COUNTERS.find(c => c.key === key)?.label || key

// Sagas (rule 714): they enter with a lore counter, get one more as their controller's first
// main phase begins, and are sacrificed after the final chapter. `saga` on a card = its final
// chapter number (read from the card's text), 0 = not a Saga.
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 }
export const roman = (n) => Object.keys(ROMAN).find(key => ROMAN[key] === n) || String(n)
export function sagaChapters(entry) {
  if (!/\bSaga\b/.test(entry?.typeLine || '')) return 0
  let final = 0
  for (const line of String(entry.oracleText || '').split('\n')) {
    const match = line.match(/^([IVX]+(?:\s*,\s*[IVX]+)*)\s*[—-]/)
    if (match) for (const numeral of match[1].split(/\s*,\s*/)) final = Math.max(final, ROMAN[numeral] || 0)
  }
  return final || 3
}

// Cascade (702.85): how many instances a card has — "Cascade, cascade" (Maelstrom Wanderer) = 2.
// Reminder text in parentheses doesn't count; cards that only grant cascade (Yidris) have 0.
export function cascadeCount(entry) {
  let count = 0
  for (const line of String(entry?.oracleText || '').replace(/\([^)]*\)/g, '').split(/\n| \/\/ /)) {
    const words = line.trim().split(/\s*,\s*/)
    if (words.length && words.every(word => /^cascade$/i.test(word))) count += words.length
  }
  return count
}
export const CASCADE_PICKS = ['cast', 'battlefield', 'tapped', 'hand', 'graveyard', 'exile', 'bottom']
const isLandCard = (card) => /\bLand\b/.test(String(card?.type || '').split('//')[0])
const isInstantOrSorceryCard = (card) => /\b(Instant|Sorcery)\b/.test(String(card?.type || '').split('//')[0])

/**
 * Cascade: exile from the top until a nonland card with mana value below `mv` (a card whose mana
 * value isn't known also stops it — the player checks). → { board, note } with `board.cascade` =
 * { mv, left, source, iids, hit } while the player decides.
 */
function revealCascade(board, mv, left, source) {
  const exiled = []
  let hit = null
  for (const card of board.library) {
    exiled.push(card)
    if (!isLandCard(card) && (typeof card.mv !== 'number' || card.mv < mv)) { hit = card; break }
  }
  const label = `Kaskade${source ? ` (${source})` : ''}, Manawert unter ${mv}`
  if (!exiled.length) return { board: { ...board, cascade: null }, note: `${label}: die Bibliothek ist leer` }
  const misses = exiled.filter(card => card !== hit)
  return {
    board: {
      ...board,
      library: board.library.slice(exiled.length),
      exile: [...board.exile, ...exiled],
      cascade: { mv, left, source: source || null, iids: exiled.map(card => card.iid), hit: hit?.iid || null }
    },
    note: `${label}: ${misses.length ? `schickt ${misses.map(c => c.name).join(', ')} ins Exil${hit ? ' und ' : ''}` : ''}${hit ? `trifft ${hit.name}` : ' – keine passende Karte'}`
  }
}

/**
 * Double-faced cards: `name`, `image`, `type` are always the face that's up, `back` the other one
 * ({ name, image, type, power, toughness, rotated }), `flipped` = the back face is up. So everything
 * that shows or names a card — also an older version of the table at someone else's — just works.
 * `faceStats`: printed power/toughness of the face that's up when it isn't the front (combat).
 */
export function turnOver(card) {
  const { back } = card
  if (!back?.image) return card
  const { faceStats, rotated, ...rest } = card
  const backStats = back.power != null || back.toughness != null ? { faceStats: { power: back.power, toughness: back.toughness } } : {}
  return {
    ...rest,
    name: back.name,
    image: back.image,
    type: back.type ?? card.type,
    ...(back.rotated ? { rotated: true } : {}),
    ...(card.flipped ? {} : backStats),
    back: { name: card.name, image: card.image, type: card.type, power: faceStats?.power ?? null, toughness: faceStats?.toughness ?? null, ...(rotated ? { rotated: true } : {}) },
    flipped: !card.flipped
  }
}
// Outside the battlefield a double-faced card is front face up again (rule 711.8).
export const frontUp = (card) => (card.flipped ? turnOver(card) : card)

let tokenSerial = 0
const tokenId = () => `tok-${Date.now().toString(36)}-${(tokenSerial++).toString(36)}`

// Hand and library stay secret — except cards the player reveals (`board.revealed`: iids, until
// hidden again or the card leaves) and, while `board.topOpen` (Future Sight & co.), the top card.
export function publicSnapshot(board) {
  const revealed = new Set(board.revealed || [])
  return {
    battlefield: board.battlefield.map(publicCard),
    graveyard: board.graveyard.map(publicCard),
    exile: board.exile.map(publicCard),
    command: board.command.map(publicCard),
    hand: board.hand.length,
    library: board.library.length,
    mulligans: board.mulligans || 0,
    revealed: [
      ...board.hand.filter(card => revealed.has(card.iid)).map(card => ({ ...publicCard(card), from: 'hand' })),
      ...board.library.filter(card => revealed.has(card.iid)).map(card => ({ ...publicCard(card), from: 'library' }))
    ],
    libraryTop: board.topOpen && board.library[0] ? publicCard(board.library[0]) : null
  }
}

// Next free spot on the battlefield for a card played without dragging it somewhere.
function freeSpot(battlefield) {
  for (let y = 10; y <= BF_H - CARD_H; y += 196) {
    for (let x = 20; x <= BF_W - CARD_W; x += CARD_W + 14) {
      if (!battlefield.some(card => Math.abs(card.x - x) < CARD_W * 0.6 && Math.abs(card.y - y) < CARD_H * 0.6)) return { x, y }
    }
  }
  return { x: 20 + (battlefield.length % 10) * 8, y: 20 + (battlefield.length % 10) * 8 }
}

export const clampPos = (x, y, tapped) => ({
  x: Math.round(Math.max(0, Math.min(BF_W - (tapped ? CARD_H : CARD_W), x))),
  y: Math.round(Math.max(0, Math.min(BF_H - (tapped ? CARD_W : CARD_H), y)))
})

export function findCard(board, iid) {
  for (const zone of ZONES) {
    const card = board[zone].find(c => c.iid === iid)
    if (card) return { zone, card }
  }
  return null
}

/**
 * One action on a board → { board, note, castCommander }. `note`: the line for the table's
 * log (cards from hidden zones stay hidden where it matters), null if nothing to tell.
 */
export function applyAction(board, action) {
  switch (action.type) {
    case 'move': {
      const found = findCard(board, action.iid)
      if (!found) return { board, note: null }
      const { zone: from, card } = found
      const { to, at } = action
      if (from === to && to !== 'battlefield') return { board, note: null }
      const next = { ...board, [from]: board[from].filter(c => c.iid !== action.iid), revealed: (board.revealed || []).filter(iid => iid !== action.iid) }
      if (card.token && to !== 'battlefield') {
        return { board: next, note: `${card.name} (Spielmarke) verschwindet` }
      }
      // Someone else's card (you control it): off the battlefield it goes to its owner's zone —
      // the table hands it over (a 'control' event, see applyTransfer).
      if (card.owner && to !== 'battlefield') {
        return { board: next, note: null, handOff: { to: card.owner, zone: to, at: to === 'library' ? (at === 'bottom' ? 'bottom' : 'top') : undefined, card: transferCard(card) } }
      }
      if (to === 'battlefield') {
        const tapped = from === 'battlefield' ? card.tapped : false
        const spot = at && typeof at === 'object' ? at : (from === 'battlefield' ? { x: card.x, y: card.y } : freeSpot(next.battlefield))
        // A Saga enters with a lore counter (714.3a).
        const entering = from !== 'battlefield' && card.saga ? { counters: { ...(card.counters || {}), lore: 1 } } : {}
        next.battlefield = [...next.battlefield, { ...card, ...entering, tapped, ...clampPos(spot.x, spot.y, tapped) }] // last = on top
      } else {
        const { x, y, tapped, counters, ...rest } = frontUp(card)
        next[to] = to === 'library' ? (at === 'bottom' ? [...next[to], rest] : [rest, ...next[to]]) : [...next[to], rest]
      }
      const name = card.name
      let note = null
      if (from === to) note = null
      else if (to === 'battlefield') note = (from === 'command' ? `wirkt den Commander ${name}` : from === 'hand' ? `spielt ${name}` : `bringt ${name} aus ${ZONE_LABEL[from]} aufs Spielfeld`) + (card.saga ? ' – Kapitel I' : '')
      else if (to === 'graveyard') note = `legt ${name} ${from === 'library' ? 'aus der Bibliothek ' : from === 'hand' ? 'von der Hand ' : ''}auf den Friedhof`
      else if (to === 'exile') note = `schickt ${name} ${from === 'library' ? 'aus der Bibliothek ' : from === 'hand' ? 'von der Hand ' : ''}ins Exil`
      else if (to === 'hand') note = from === 'library' ? 'nimmt eine Karte aus der Bibliothek auf die Hand' : `nimmt ${name} auf die Hand`
      else if (to === 'library') note = `legt ${from === 'hand' ? 'eine Karte' : name} ${at === 'bottom' ? 'unter' : 'oben auf'} die Bibliothek`
      else if (to === 'command') note = `bringt ${name} zurück in die Commandzone`
      return { board: next, note, castCommander: from === 'command' && to === 'battlefield' }
    }
    case 'cascade': {
      // { mv, count, source } — a spell with cascade was cast (count: its instances of cascade).
      if (board.cascade) return { board, note: null }
      const mv = Math.max(0, Math.floor(Number(action.mv) || 0))
      return revealCascade(board, mv, Math.max(0, (action.count || 1) - 1), action.source)
    }
    case 'cascadeResolve': {
      // { cast, picks } — cast the hit for free (or not); everything else exiled by this cascade
      // goes to the bottom of the library in a random order. Then the next instance, if any.
      // `picks` ({ iid: where }) overrides that per card for the exceptions the table can't know
      // (Averna puts a land onto the battlefield tapped, a different card is cast, …):
      // 'cast' | 'battlefield' | 'tapped' | 'hand' | 'graveyard' | 'exile' | 'bottom'.
      const current = board.cascade
      if (!current) return { board, note: null }
      const exiled = board.exile.filter(card => current.iids.includes(card.iid))
      const picks = action.picks && typeof action.picks === 'object' ? action.picks : (action.cast && current.hit ? { [current.hit]: 'cast' } : {})
      const where = (card) => (CASCADE_PICKS.includes(picks[card.iid]) ? picks[card.iid] : 'bottom')
      // Only one spell is cast for free — the first one picked.
      const hit = exiled.find(card => where(card) === 'cast') || null
      const placed = exiled.filter(card => card !== hit && where(card) !== 'bottom' && where(card) !== 'cast')
      const rest = shuffle(exiled.filter(card => card !== hit && !placed.includes(card)))
      const stays = new Set(placed.filter(card => where(card) === 'exile').map(card => card.iid))
      let next = { ...board, exile: board.exile.filter(card => !current.iids.includes(card.iid) || stays.has(card.iid)), library: [...board.library, ...rest], cascade: null }
      const parts = []
      const toField = (card, tapped) => {
        const spot = freeSpot(next.battlefield)
        next.battlefield = [...next.battlefield, { ...card, tapped, ...(card.saga ? { counters: { lore: 1 } } : {}), ...clampPos(spot.x, spot.y, tapped) }]
      }
      if (hit) {
        if (isInstantOrSorceryCard(hit)) next.graveyard = [...next.graveyard, hit]
        else toField(hit, false)
        parts.push(`wirkt ${hit.name} kostenlos (Kaskade)`)
      } else if (current.hit && !placed.some(card => card.iid === current.hit)) {
        parts.push(`wirkt ${exiled.find(card => card.iid === current.hit)?.name || 'die Karte'} nicht`)
      }
      for (const card of placed) {
        const to = where(card)
        if (to === 'battlefield' || to === 'tapped') { toField(card, to === 'tapped'); parts.push(`bringt ${card.name} ${to === 'tapped' ? 'getappt ' : ''}aufs Spielfeld`) }
        else if (to === 'hand') { next.hand = [...next.hand, card]; parts.push(`nimmt ${card.name} auf die Hand`) }
        else if (to === 'graveyard') { next.graveyard = [...next.graveyard, card]; parts.push(`legt ${card.name} auf den Friedhof`) }
        else if (to === 'exile') parts.push(`lässt ${card.name} im Exil`)
      }
      if (rest.length) parts.push(`legt ${rest.length === 1 ? 'eine Karte' : `${rest.length} Karten in zufälliger Reihenfolge`} unter die Bibliothek`)
      let note = parts.join(' · ')
      if (current.left > 0) {
        const again = revealCascade(next, current.mv, current.left - 1, current.source)
        next = again.board
        note = [note, again.note].filter(Boolean).join(' · ')
      }
      return { board: next, note, castFree: hit ? { iid: hit.iid, name: hit.name, image: hit.image || null } : null }
    }
    case 'loreTick': {
      // As the first main phase begins: a lore counter on each own Saga (714.3b).
      const notes = []
      const battlefield = board.battlefield.map(card => {
        if (!card.saga) return card
        const lore = (card.counters?.lore || 0) + 1
        notes.push(`${card.name} → Kapitel ${roman(lore)}${lore >= card.saga ? ' (letztes Kapitel – danach opfern)' : ''}`)
        return { ...card, counters: { ...(card.counters || {}), lore } }
      })
      if (!notes.length) return { board, note: null }
      return { board: { ...board, battlefield }, note: `Kapitelmarke: ${notes.join('; ')}` }
    }
    case 'discard': {
      // { iids, reason } → these hand cards onto the graveyard at once ('cleanup': discarding
      // down to the maximum hand size at the end of the turn — rule 514.1).
      const chosen = board.hand.filter(card => (action.iids || []).includes(card.iid))
      if (!chosen.length) return { board, note: null }
      const names = chosen.map(card => card.name).join(', ')
      const count = chosen.length === 1 ? 'eine Karte' : `${chosen.length} Karten`
      return {
        board: { ...board, hand: board.hand.filter(card => !chosen.includes(card)), graveyard: [...board.graveyard, ...chosen.map(frontUp)] },
        note: action.reason === 'cleanup' ? `wirft beim Aufräumen ${count} ab: ${names}` : `wirft ${names} ab`
      }
    }
    case 'token': {
      // { tokens: [{ name, image, pt }], count } → new tokens on the battlefield, untapped.
      const created = []
      let battlefield = [...board.battlefield]
      for (const template of action.tokens || []) {
        for (let i = 0; i < Math.max(1, Math.min(50, action.count || 1)); i++) {
          const spot = freeSpot(battlefield)
          const token = { iid: tokenId(), name: template.name, image: template.image || null, pt: template.pt || null, token: true, tapped: false, ...clampPos(spot.x, spot.y, false) }
          battlefield = [...battlefield, token]
          created.push(token)
        }
      }
      if (!created.length) return { board, note: null }
      const name = created[0].name
      return { board: { ...board, battlefield }, note: `erschafft ${created.length > 1 ? `${created.length}× ` : ''}${name}${created[0].pt ? ` ${created[0].pt}` : ''} (Spielmarke)` }
    }
    case 'copy': {
      // A token copy of a card on the battlefield, right beside it (left of it at the right edge)
      // — never on top, where it would hide the original's counters.
      // `action.card`: a card from another player's board — the copy goes to a free spot here.
      const original = action.card || board.battlefield.find(c => c.iid === action.iid)
      if (!original) return { board, note: null }
      const width = original.tapped ? CARD_H : CARD_W
      const besideX = original.x + width + 8 <= BF_W - CARD_W ? original.x + width + 8 : original.x - CARD_W - 8
      const spot = action.card ? freeSpot(board.battlefield) : { x: besideX, y: original.y }
      const copy = {
        iid: tokenId(), name: original.name, image: original.image, pt: original.pt || null, token: true, tapped: false,
        ...(original.type ? { type: original.type } : {}),
        ...(original.faceStats ? { faceStats: original.faceStats } : {}),
        ...clampPos(spot.x, spot.y, false)
      }
      return { board: { ...board, battlefield: [...board.battlefield, copy] }, note: `erschafft eine Kopie von ${original.name}${action.card && action.from ? ` (von ${action.from})` : ''} (Spielmarke)` }
    }
    case 'flip': {
      // Turn a double-faced card over (battlefield, hand, command zone).
      const found = findCard(board, action.iid)
      if (!found?.card.back?.image) return { board, note: null }
      const { zone, card } = found
      const turned = turnOver(card)
      const told = zone === 'battlefield' || zone === 'command'
      return {
        board: { ...board, [zone]: board[zone].map(c => (c.iid === card.iid ? turned : c)) },
        note: told ? `dreht ${card.name.split(' // ')[0]} um: ${turned.name.split(' // ')[0]}` : null
      }
    }
    case 'counter': {
      // { iid, key, delta } — +1/+1 and −1/−1 counters cancel each other out (rule 704.5q).
      const card = board.battlefield.find(c => c.iid === action.iid)
      if (!card) return { board, note: null }
      const counters = { ...(card.counters || {}) }
      counters[action.key] = Math.max(0, (counters[action.key] || 0) + action.delta)
      const plus = counters['+1/+1'] || 0
      const minus = counters['-1/-1'] || 0
      if (plus && minus) {
        const cancel = Math.min(plus, minus)
        counters['+1/+1'] = plus - cancel
        counters['-1/-1'] = minus - cancel
      }
      for (const key of Object.keys(counters)) if (!counters[key]) delete counters[key]
      const value = counters[action.key] || 0
      return {
        board: { ...board, battlefield: board.battlefield.map(c => (c.iid === action.iid ? { ...c, counters } : c)) },
        note: `${counterLabel(action.key)}-Marke ${action.delta > 0 ? '+' : '−'}${Math.abs(action.delta)} auf ${card.name} (jetzt ${value})`
      }
    }
    case 'tap':
      return {
        board: { ...board, battlefield: board.battlefield.map(c => (c.iid === action.iid ? { ...c, tapped: !c.tapped, ...clampPos(c.x, c.y, !c.tapped) } : c)) },
        note: null
      }
    case 'position':
      return {
        board: { ...board, battlefield: [...board.battlefield.filter(c => c.iid !== action.iid), ...board.battlefield.filter(c => c.iid === action.iid).map(c => ({ ...c, ...clampPos(action.x, action.y, c.tapped) }))] },
        note: null
      }
    case 'untapAll': {
      // A tapped permanent with a stun counter stays tapped and loses one counter instead (122.1d).
      const stunned = []
      const battlefield = board.battlefield.map(c => {
        if (c.tapped && (c.counters?.stun || 0) > 0) {
          stunned.push(c.name)
          const counters = { ...c.counters, stun: c.counters.stun - 1 }
          if (!counters.stun) delete counters.stun
          return { ...c, counters }
        }
        return c.tapped ? { ...c, tapped: false, ...clampPos(c.x, c.y, false) } : c
      })
      const stunNote = stunned.length ? `${stunned.join(', ')} ${stunned.length === 1 ? 'bleibt' : 'bleiben'} getappt (Betäubungsmarke entfernt)` : null
      // `silent`: the automatic untap at the start of each turn needs no line — only stun news.
      return { board: { ...board, battlefield }, note: action.silent ? stunNote : ['enttappt alles', stunNote].filter(Boolean).join(' · ') }
    }
    case 'untapCreatures': {
      // An additional combat that untaps the creatures (Aggravated Assault, Aurelia, Moraug …).
      const isCreatureCard = (c) => /Creature/.test(String(c.type || '')) || (c.token && Boolean(c.pt))
      if (!board.battlefield.some(c => c.tapped && isCreatureCard(c))) return { board, note: null }
      return {
        board: { ...board, battlefield: board.battlefield.map(c => (c.tapped && isCreatureCard(c) ? { ...c, tapped: false, ...clampPos(c.x, c.y, false) } : c)) },
        note: 'enttappt alle eigenen Kreaturen'
      }
    }
    case 'draw': {
      const drawn = board.library.slice(0, action.count || 1)
      if (!drawn.length) return { board, note: null }
      return { board: { ...board, library: board.library.slice(drawn.length), hand: [...board.hand, ...drawn] }, note: drawn.length === 1 ? 'zieht eine Karte' : `zieht ${drawn.length} Karten` }
    }
    case 'shuffle': {
      // Shuffled cards are secret again.
      const inLibrary = new Set(board.library.map(c => c.iid))
      return { board: { ...board, library: shuffle(board.library), revealed: (board.revealed || []).filter(iid => !inLibrary.has(iid)) }, note: 'mischt die Bibliothek' }
    }
    case 'mulligan': {
      const library = shuffle([...board.library, ...board.hand])
      const count = (board.mulligans || 0) + 1
      return { board: { ...board, library: library.slice(7), hand: library.slice(0, 7), mulligans: count, revealed: [] }, note: `nimmt einen Mulligan (${count}.)` }
    }
    case 'reveal': {
      // { iids } from hand or library → everyone sees them until hidden or the card moves on.
      const cards = [...board.hand, ...board.library].filter(card => (action.iids || []).includes(card.iid))
      if (!cards.length) return { board, note: null }
      const fromHand = cards.every(card => board.hand.includes(card))
      const all = fromHand && cards.length === board.hand.length && cards.length > 1
      return {
        board: { ...board, revealed: [...new Set([...(board.revealed || []), ...cards.map(card => card.iid)])] },
        note: all ? `zeigt die ganze Hand: ${cards.map(c => c.name).join(', ')}` : `zeigt ${cards.map(c => c.name).join(', ')} ${fromHand ? 'von der Hand' : 'aus der Bibliothek'}`
      }
    }
    case 'revealTop': {
      // { count } → the top cards of the library, face up for everyone.
      const cards = board.library.slice(0, Math.max(1, action.count || 1))
      if (!cards.length) return { board, note: null }
      return {
        board: { ...board, revealed: [...new Set([...(board.revealed || []), ...cards.map(card => card.iid)])] },
        note: cards.length === 1 ? `deckt die oberste Karte der Bibliothek auf: ${cards[0].name}` : `deckt die obersten ${cards.length} Karten auf: ${cards.map(c => c.name).join(', ')}`
      }
    }
    case 'hideRevealed': {
      // { iids? } → hide these again (all without iids).
      if (!(board.revealed || []).length) return { board, note: null }
      const revealed = action.iids ? board.revealed.filter(iid => !action.iids.includes(iid)) : []
      return { board: { ...board, revealed }, note: null }
    }
    case 'topOpen':
      // Playing with the top card of the library revealed (Future Sight, Courser of Kruphix …).
      return { board: { ...board, topOpen: !board.topOpen }, note: board.topOpen ? 'spielt nicht mehr mit offener oberster Karte' : 'spielt mit offener oberster Karte der Bibliothek' }
    case 'mill': {
      const milled = board.library.slice(0, action.count || 1)
      if (!milled.length) return { board, note: null }
      return { board: { ...board, library: board.library.slice(milled.length), graveyard: [...board.graveyard, ...milled] }, note: `fräst ${milled.length}: ${milled.map(c => c.name).join(', ')}` }
    }
    case 'arrangeTop': {
      // After looking at (or revealing) the top cards: `keep` (in this order) back on top, `bottom`
      // below (in this order), `grave` / `exile` / `hand` / `field` to those zones. `revealed`: the
      // cards were face up for everyone — then the log may name them, and they're hidden again.
      // Only cards still in the library count — it may have changed while the window was open (the
      // automatic draw): a card drawn meanwhile must not come back as a copy.
      const current = new Map(board.library.map(card => [card.iid, card]))
      const still = (list = []) => list.filter(card => current.has(card.iid)).map(card => current.get(card.iid))
      const keep = still(action.keep)
      const bottom = still(action.bottom)
      const grave = still(action.grave)
      const exile = still(action.exile)
      const hand = still(action.hand)
      const field = still(action.field)
      const { revealed } = action
      const touched = new Set([...keep, ...bottom, ...grave, ...exile, ...hand, ...field].map(c => c.iid))
      const rest = board.library.filter(c => !touched.has(c.iid))
      const total = touched.size
      let battlefield = board.battlefield
      for (const card of field) {
        const spot = freeSpot(battlefield)
        battlefield = [...battlefield, { ...card, tapped: false, ...(card.saga ? { counters: { lore: 1 } } : {}), ...clampPos(spot.x, spot.y, false) }]
      }
      const names = (list) => list.map(c => c.name).join(', ')
      const parts = revealed
        ? [
            keep.length && `${names(keep)} oben auf die Bibliothek`,
            bottom.length && `${names(bottom)} unter die Bibliothek`,
            hand.length && `${names(hand)} auf die Hand`,
            field.length && `${names(field)} aufs Spielfeld`,
            grave.length && `${names(grave)} auf den Friedhof`,
            exile.length && `${names(exile)} ins Exil`
          ]
        : [
            bottom.length && `${bottom.length} nach unten`,
            hand.length && `${hand.length} auf die Hand`,
            field.length && `${names(field)} aufs Spielfeld`,
            grave.length && `${names(grave)} auf den Friedhof`,
            exile.length && `${names(exile)} ins Exil`
          ]
      const told = parts.filter(Boolean).join(', ')
      return {
        board: {
          ...board,
          library: [...keep, ...rest, ...bottom],
          graveyard: [...board.graveyard, ...grave],
          exile: [...board.exile, ...exile],
          hand: [...board.hand, ...hand],
          battlefield,
          revealed: (board.revealed || []).filter(iid => !touched.has(iid))
        },
        note: revealed
          ? `legt die aufgedeckten Karten ab: ${told}`
          : `schaut sich ${total === 1 ? 'die oberste Karte' : `die obersten ${total} Karten`} an${told ? ` (${told})` : ''}`
      }
    }
    default:
      return { board, note: null }
  }
}

// ── Control changes: a card moving from one player's board to another's ───────────────────
// Each board is only ever changed by its own browser, so a card changing hands is a shared
// 'control' event { from, to, fromZone, zone, at, card } (lib/table/game.js) that both boards
// apply: the one it leaves takes it away, the one it joins puts it in. `board.transfers` keeps the
// ids already applied, so a reload or a late sync never applies one twice.
// A card under someone else's control carries `owner` (+ `ownerName`); it loses both when it
// is back with its owner. The owner's board remembers the full card while it is away
// (`board.lent`), so it comes back exactly as it was (Scryfall id, both faces).

const TRANSFER_FIELDS = ['iid', 'name', 'image', 'scryfallId', 'tapped', 'counters', 'commander', 'token', 'pt', 'saga', 'type', 'back', 'flipped', 'rotated', 'faceStats', 'owner', 'ownerName', 'mv', 'cascade']
/** The part of a card that travels with it to another board. */
export function transferCard(card) {
  const result = {}
  for (const key of TRANSFER_FIELDS) if (card?.[key] !== undefined && card[key] !== null && card[key] !== false) result[key] = card[key]
  return result
}

export const TRANSFER_ZONES = ['battlefield', 'graveyard', 'exile', 'hand', 'library', 'command']
export const TRANSFER_FROM = ['battlefield', 'graveyard', 'exile']

/** Applies one control event to the board of player `self` → the board (unchanged if not involved). */
export function applyTransfer(board, transfer, self) {
  if (!board || !transfer?.id || !transfer.card?.iid) return board
  if (transfer.from !== self && transfer.to !== self) return board
  if ((board.transfers || []).includes(transfer.id)) return board
  const iid = transfer.card.iid
  let next = { ...board, transfers: [...(board.transfers || []), transfer.id] }

  if (transfer.from === self) {
    const fromZone = TRANSFER_FROM.includes(transfer.fromZone) ? transfer.fromZone : 'battlefield'
    const card = next[fromZone].find(c => c.iid === iid)
    if (card) {
      next[fromZone] = next[fromZone].filter(c => c.iid !== iid)
      next.revealed = (next.revealed || []).filter(id => id !== iid)
      if (!card.owner && !card.token) next.lent = { ...(next.lent || {}), [iid]: card }
    }
  }

  if (transfer.to === self && !ZONES.some(zone => next[zone].some(c => c.iid === iid))) {
    const zone = TRANSFER_ZONES.includes(transfer.zone) ? transfer.zone : 'battlefield'
    const incoming = transfer.card
    const owner = incoming.owner || transfer.from
    const home = owner === self
    if (!(incoming.token && zone !== 'battlefield')) {
      let base = { ...incoming }
      const original = home ? next.lent?.[iid] : null
      if (original) {
        // Back home: the remembered card, turned the way it is now, with its tapped state and counters.
        const turned = Boolean(original.flipped) !== Boolean(incoming.flipped) ? turnOver(original) : original
        const { counters: _oldCounters, ...rest } = turned
        base = { ...rest, tapped: Boolean(incoming.tapped), ...(incoming.counters ? { counters: incoming.counters } : {}) }
        const { [iid]: _gone, ...lent } = next.lent
        next.lent = lent
      }
      const { owner: _o, ownerName: _n, x: _x, y: _y, ...card } = base
      const placed = {
        saga: 0, type: '', back: null,
        ...card,
        ...(home ? {} : { owner, ownerName: incoming.ownerName || transfer.ownerName || '' })
      }
      if (zone === 'battlefield') {
        const spot = freeSpot(next.battlefield)
        const tapped = Boolean(placed.tapped)
        next.battlefield = [...next.battlefield, { ...placed, tapped, ...clampPos(spot.x, spot.y, tapped) }]
      } else {
        const { tapped: _t, counters: _c, ...rest } = frontUp(placed)
        next[zone] = zone === 'library' ? (transfer.at === 'bottom' ? [...next.library, rest] : [rest, ...next.library]) : [...next[zone], rest]
      }
    }
  }
  return next
}

// Actions that leave no line in the log still need a name for "Rückgängig".
const ACTION_LABEL = { tap: 'tappen oder enttappen', position: 'Karte verschieben', flip: 'Karte umdrehen', hideRevealed: 'Karten verdecken' }

function loadBoards(gameId) {
  try { return JSON.parse(localStorage.getItem(BOARDS_PREFIX + gameId) || 'null') } catch { return null }
}

function saveBoards(gameId, boards) {
  safeSetItem(BOARDS_PREFIX + gameId, JSON.stringify(boards))
}

/**
 * The boards this browser runs: `controlled` = [{ playerId, deck }] (one seat online, all seats
 * on the practice table). `publish(owner, snapshot)` sends a board's public part to the table,
 * `onAction(owner, result)` gets each applied action's note/commander cast for the log.
 */
export function useOwnBoards(gameId, controlled, { publish, onAction }) {
  const [boards, setBoards] = useState(() => {
    const saved = loadBoards(gameId) || {}
    for (const seat of controlled) {
      if (!saved[seat.playerId] && seat.deck) saved[seat.playerId] = createBoard(seat.deck, seat.playerId.slice(0, 6))
    }
    return saved
  })
  const boardsRef = useRef(boards)
  const timers = useRef({})
  // "Rückgängig": the boards before the last actions, per player, newest last. Only in memory. What
  // reaches other boards (a borrowed card going home, control changes) or runs by itself (the turn's
  // untap, combat damage) can't be taken back from here, so it ends the list.
  const history = useRef({})
  const [undoable, setUndoable] = useState({}) // owner → what the next undo takes back
  const remember = useCallback((owner, list) => {
    history.current[owner] = list.slice(-20)
    setUndoable(prev => ({ ...prev, [owner]: list[list.length - 1]?.label || null }))
  }, [])

  const commit = useCallback((owner, board) => {
    const next = { ...boardsRef.current, [owner]: board }
    boardsRef.current = next
    setBoards(next)
    saveBoards(gameId, next)
    clearTimeout(timers.current[owner])
    timers.current[owner] = setTimeout(() => publish(owner, publicSnapshot(board)), 60)
  }, [gameId, publish])

  // Publish every board once (others may have missed the last state) and on request.
  const republish = useCallback(() => {
    for (const [owner, board] of Object.entries(boardsRef.current)) publish(owner, publicSnapshot(board))
  }, [publish])
  useEffect(() => { republish() }, [republish])

  // Card images: from the browser cache or Scryfall, filled into every copy on every board.
  useEffect(() => {
    // Tokens bring their picture along (or have none on purpose) — never looked up by name.
    const all = Object.values(boardsRef.current).flatMap(board => ZONES.flatMap(zone => board[zone])).filter(card => !card.token)
    if (all.every(card => card.image && 'saga' in card && 'type' in card && 'back' in card && 'mv' in card)) return undefined
    let cancelled = false
    loadCardData({
      ids: all.map(card => card.scryfallId).filter(Boolean),
      names: all.filter(card => !card.scryfallId).map(card => card.name),
      isCancelled: () => cancelled,
      onUpdate: ({ byId, byName }) => {
        for (const [owner, board] of Object.entries(boardsRef.current)) {
          let changed = false
          const fillAll = (from) => ({ ...from, ...Object.fromEntries(ZONES.map(zone => [zone, from[zone].map(fill)])) })
          const fill = (card) => {
            if (card.token || (card.image && 'saga' in card && 'type' in card && 'back' in card && 'mv' in card)) return card
            const entry = (card.scryfallId && byId[card.scryfallId]) || byName[card.name]
            if (!entry?.image) return card
            changed = true
            // type: the card type line — the Arena mode tells creatures, lands and instants apart by it.
            // back: the other face of a double-faced card (null: none) — only for cards not turned yet.
            const back = 'back' in card ? card.back : entry.back?.image
              ? { name: entry.back.name, image: entry.back.image, type: entry.back.typeLine || '', power: entry.back.power ?? null, toughness: entry.back.toughness ?? null, ...(entry.back.rotated ? { rotated: true } : {}) }
              : ('back' in entry ? null : undefined)
            // mv: mana value (cascade looks at it), cascade: how many instances of cascade the card has.
            const mv = 'mv' in card ? card.mv : typeof entry.cmc === 'number' ? entry.cmc : null
            const cascade = 'cascade' in card ? card.cascade : cascadeCount(entry)
            return { ...card, image: card.image || entry.image, saga: 'saga' in card ? card.saga : sagaChapters(entry), type: 'type' in card ? card.type : entry.typeLine || '', mv, ...(cascade ? { cascade } : {}), ...(back !== undefined ? { back } : {}) }
          }
          const next = fillAll(board)
          if (changed) commit(owner, next)
          // The remembered boards get their pictures too — or an undo would bring back blank cards.
          if (history.current[owner]?.length) history.current[owner] = history.current[owner].map(entry => ({ ...entry, board: fillAll(entry.board) }))
        }
      }
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId])

  // `auto`: done by the table itself, not by the player — nothing to take back.
  const act = useCallback((owner, action, { auto = false } = {}) => {
    const board = boardsRef.current[owner]
    if (!board) return
    const result = applyAction(board, action)
    if (result.board !== board) {
      commit(owner, result.board)
      if (auto || result.handOff || action.type === 'mulligan') remember(owner, [])
      else remember(owner, [...(history.current[owner] || []), { board, label: result.note || ACTION_LABEL[action.type] || 'letzte Aktion', told: Boolean(result.note), action, castCommander: Boolean(result.castCommander) }])
    }
    if (result.note || result.castCommander || result.handOff || result.castFree) onAction(owner, result)
  }, [commit, onAction, remember])

  /** Takes back the player's last action → what it was ({ label, told, action, castCommander }), or null. */
  const undo = useCallback((owner) => {
    const list = history.current[owner] || []
    const last = list[list.length - 1]
    if (!last) return null
    commit(owner, last.board)
    remember(owner, list.slice(0, -1))
    return last
  }, [commit, remember])

  // `transfers`: the table's control events (foldGame), oldest first.
  const applyTransfers = useCallback((transfers) => {
    if (!transfers?.length) return
    for (const [owner, board] of Object.entries(boardsRef.current)) {
      let next = board
      for (const transfer of transfers) next = applyTransfer(next, transfer, owner)
      if (next !== board) { commit(owner, next); remember(owner, []) }
    }
  }, [commit, remember])

  return { boards, act, undo, undoable, republish, applyTransfers }
}
