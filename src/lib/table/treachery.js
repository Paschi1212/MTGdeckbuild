// Treachery (mtgtreachery.net) at the game table: hidden identities — Leader, Guardian, Assassin,
// Traitor — dealt at the start, unveiled during the game. Card data from the Treachery project
// (src/data/treachery-identities.json, taken over from the Rise1 app), images in public/treachery.
//
// Keeping identities secret over a broadcast channel: every player's browser makes a key pair
// (ECDH P-256) and announces the public half. The dealing browser seals each identity with a key
// only that player can derive (ECDH + AES-GCM) and puts all sealed identities into one event.
// Unveiling publishes the player's AES key, so everyone can open the sealed identity and see that
// it really is the one claimed. (The dealing browser itself knows all identities — the same trust
// as a friend dealing the cards.)
//
// Rules (Treachery Comprehensive Rules, mtgtreachery.net/rules/cr, 907.x / 702.TR01):
//   - identities without unveil (the Leader) are face up from the start, the others face down;
//   - the Leader player takes the first turn; life as in the game (no Leader bonus);
//   - unveil: any time with priority, pay the card's unveil cost (a special action);
//   - a player who leaves the game reveals their identity;
//   - Leader team loses when all Leaders are out; Assassins win when all Leaders are out and an
//     Assassin is still in; each Traitor wins alone when all opponents are out; Leader + Guardians
//     win when all Assassins and Traitors are out.

import catalog from '../../data/treachery-identities.json'

export const IDENTITIES = catalog.cards
export const identityById = (id) => IDENTITIES.find(card => card.id === Number(id)) || null
export const identityImage = (card) => (card ? `/treachery/${card.image}` : null)

export const ROLE_LABEL = { Leader: 'Leader', Guardian: 'Guardian', Assassin: 'Assassine', Traitor: 'Verräter' }
export const ROLE_COLOR = { Leader: '#c99a2e', Guardian: '#3f7fd1', Assassin: '#c13832', Traitor: '#8a4fc2' }

// Recommended identity counts per player count (907.3c).
const COUNTS = {
  4: { Leader: 1, Traitor: 1, Assassin: 2, Guardian: 0 },
  5: { Leader: 1, Traitor: 1, Assassin: 2, Guardian: 1 },
  6: { Leader: 1, Traitor: 1, Assassin: 3, Guardian: 1 },
  7: { Leader: 1, Traitor: 1, Assassin: 3, Guardian: 2 },
  8: { Leader: 1, Traitor: 2, Assassin: 3, Guardian: 2 }
}
export const roleCounts = (players) => COUNTS[players] || null
export const MIN_PLAYERS = 4
export const MAX_PLAYERS = 8

// The card text uses "|" between its paragraphs: "Undercover|Unveil {3}|When … unveiled, …".
export const textLines = (card) => String(card?.text || '').split('|').map(line => line.trim()).filter(Boolean)
// "Unveil {X}{1} (Start the game with …)" → "Unveil {X}{1}" (without the reminder text).
export const unveilCost = (card) => (textLines(card).find(line => /^Unveil\b/i.test(line)) || '').replace(/\s*\(.*\)\s*$/, '') || null
export const isUndercover = (card) => textLines(card).some(line => /^Undercover\b/i.test(line))

const random = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n
function shuffle(list) {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// ── Keys ──
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
const unb64 = (text) => Uint8Array.from(atob(text), c => c.charCodeAt(0))
const ECDH = { name: 'ECDH', namedCurve: 'P-256' }
const keyStore = (gameId, playerId) => `mtg_treachery_key:${gameId}:${playerId}`

/**
 * This player's key pair for the game (kept in the browser, so a reload can still read the
 * identity). Made once: calls at the same time get the same pair — two pairs would leave the
 * announced key and the stored one apart, and the identity could not be opened.
 */
const pairs = new Map()
export function ownKeyPair(gameId, playerId) {
  const id = keyStore(gameId, playerId)
  if (!pairs.has(id)) pairs.set(id, loadOrMakePair(gameId, playerId).catch(err => { pairs.delete(id); throw err }))
  return pairs.get(id)
}

/** Whether two public keys (JWK) are the same. */
export const sameKey = (a, b) => Boolean(a && b && a.x === b.x && a.y === b.y)

async function loadOrMakePair(gameId, playerId) {
  try {
    const saved = JSON.parse(localStorage.getItem(keyStore(gameId, playerId)) || 'null')
    if (saved) {
      return {
        publicJwk: saved.publicJwk,
        privateKey: await crypto.subtle.importKey('jwk', saved.privateJwk, ECDH, false, ['deriveKey'])
      }
    }
  } catch { /* make a new one */ }
  const pair = await crypto.subtle.generateKey(ECDH, true, ['deriveKey'])
  const publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  try { localStorage.setItem(keyStore(gameId, playerId), JSON.stringify({ publicJwk, privateJwk })) } catch { /* only this visit */ }
  return { publicJwk, privateKey: pair.privateKey }
}

const sharedKey = (privateKey, publicJwk) => crypto.subtle.importKey('jwk', publicJwk, ECDH, false, [])
  .then(publicKey => crypto.subtle.deriveKey({ name: 'ECDH', public: publicKey }, privateKey, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']))

async function seal(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value)))
  return { iv: b64(iv), ct: b64(ct) }
}

async function open(key, sealed) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, key, unb64(sealed.ct))
  return JSON.parse(new TextDecoder().decode(plain))
}

/**
 * Deals the identities: `keys` = { playerId: publicJwk } of everyone at the table. Returns the
 * event fields { epk, sealed: { playerId: { iv, ct } }, leader: { player, identity }, counts }.
 */
export async function dealIdentities(keys) {
  const players = Object.keys(keys)
  const counts = roleCounts(players.length)
  if (!counts) throw new Error(`Treachery braucht ${MIN_PLAYERS} bis ${MAX_PLAYERS} Spieler.`)
  const pool = Object.entries(counts).flatMap(([role, n]) => shuffle(IDENTITIES.filter(card => card.role === role)).slice(0, n))
  const dealt = shuffle(pool)
  const ephemeral = await crypto.subtle.generateKey(ECDH, true, ['deriveKey'])
  const sealed = {}
  let leader = null
  for (const [index, player] of players.entries()) {
    const card = dealt[index]
    const key = await sharedKey(ephemeral.privateKey, keys[player])
    sealed[player] = await seal(key, { identity: card.id, nonce: b64(crypto.getRandomValues(new Uint8Array(8))) })
    if (card.role === 'Leader') leader = { player, identity: card.id }
  }
  return { epk: await crypto.subtle.exportKey('jwk', ephemeral.publicKey), sealed, leader, counts }
}

/** Opens this player's own identity → { identity, key (base64, for unveiling) } or null. */
export async function readOwnIdentity(deal, gameId, playerId) {
  if (!deal?.sealed?.[playerId]) return null
  const { privateKey } = await ownKeyPair(gameId, playerId)
  const key = await sharedKey(privateKey, deal.epk)
  const { identity } = await open(key, deal.sealed[playerId])
  return { identity, key: b64(await crypto.subtle.exportKey('raw', key)) }
}

/** Checks an unveil: does the published key open this player's sealed identity to the claimed one? */
export async function verifyUnveil(deal, playerId, unveil) {
  try {
    const key = await crypto.subtle.importKey('raw', unb64(unveil.key), { name: 'AES-GCM' }, false, ['decrypt'])
    const { identity } = await open(key, deal.sealed[playerId])
    return identity === Number(unveil.identity)
  } catch {
    return false
  }
}

/**
 * Who is known as what (public): the Leader from the start, everyone else once unveiled.
 * Returns { [playerId]: identity card | null }.
 */
export function knownIdentities(treachery) {
  const known = {}
  for (const player of Object.keys(treachery?.deal?.sealed || {})) known[player] = null
  if (treachery?.deal?.leader) known[treachery.deal.leader.player] = identityById(treachery.deal.leader.identity)
  for (const [player, unveil] of Object.entries(treachery?.unveiled || {})) known[player] = identityById(unveil.identity)
  return known
}

/**
 * The outcome so far, from public facts (players who left reveal their identity, so the number
 * of Assassins/Traitors still in is known). → { winner: 'leader' | 'assassins' | 'traitor', text } or null.
 */
export function treacheryOutcome(state) {
  const deal = state.treachery?.deal
  if (!deal?.counts) return null
  const known = knownIdentities(state.treachery)
  const players = Object.keys(deal.sealed)
  const inGame = players.filter(id => !state.players[id]?.out)
  const outRoles = players.filter(id => state.players[id]?.out).map(id => known[id]?.role).filter(Boolean)
  const outCount = (role) => outRoles.filter(r => r === role).length
  const leaderOut = outCount('Leader') >= deal.counts.Leader
  const assassinsIn = deal.counts.Assassin - outCount('Assassin')
  const traitorsIn = deal.counts.Traitor - outCount('Traitor')
  if (leaderOut && assassinsIn > 0) return { winner: 'assassins', text: 'Die Assassinen gewinnen – der Leader ist gefallen.' }
  if (!leaderOut && assassinsIn === 0 && traitorsIn === 0) return { winner: 'leader', text: 'Leader und Guardians gewinnen – alle Assassinen und Verräter sind raus.' }
  if (inGame.length === 1 && traitorsIn > 0) return { winner: 'traitor', text: 'Ein Verräter gewinnt – als Letzter am Tisch.' }
  return null
}
