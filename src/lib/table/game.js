import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { joinChannel, randomId } from './realtime'
import { sanitizeReaction, REACTION_MS, MIN_GAP_MS } from './reactions'
import { safeSetItem } from '../storage'

// A running game at the table, kitchen-table style: nobody enforces rules, everybody can
// change everybody's numbers. The state is a list of small events ("Tom: life −5") that every
// browser keeps and folds the same way — changes are deltas, so two players tapping at the
// same moment never overwrite each other. A browser that reloads or joins late asks the
// others for their events and merges them in.

export const STARTING_LIFE = 40
export const COMMANDER_DAMAGE_LETHAL = 21
// The steps of a turn. Untap and draw happen by themselves (in the active player's browser);
// the others are stops where the player clicks "Weiter".
export const TURN_STEPS = [
  { key: 'untap', label: 'Enttappen' },
  { key: 'upkeep', label: 'Versorgung' },
  { key: 'draw', label: 'Ziehen' },
  { key: 'main1', label: 'Hauptphase 1' },
  { key: 'combat', label: 'Kampf' },
  { key: 'main2', label: 'Hauptphase 2' },
  { key: 'end', label: 'Ende' }
]

const BASE_STEPS = TURN_STEPS.map(s => s.key)
// Additional phases (rule 500.8) get keys of their own: 'combat:<event id>', 'main:<event id>'.
export const isCombatStep = (key) => key === 'combat' || String(key || '').startsWith('combat:')
const isMainStep = (key) => key === 'main1' || key === 'main2' || String(key || '').startsWith('main:')
/** The label of a step in this turn: combats and main phases are counted ("Kampf 2", "Hauptphase 3"). */
export function stepLabel(steps, key) {
  const list = steps?.length ? steps : BASE_STEPS
  if (isCombatStep(key)) {
    const n = list.filter(isCombatStep).indexOf(key) + 1
    return n > 1 ? `Kampf ${n}` : 'Kampf'
  }
  if (isMainStep(key)) return `Hauptphase ${Math.max(1, list.filter(isMainStep).indexOf(key) + 1)}`
  return TURN_STEPS.find(s => s.key === key)?.label || key
}
/** Arena combat belongs to one combat phase: the first one keeps the turn's key (older versions). */
export const combatKeyOf = (turn) => (turn.step === 'combat' ? turn.key : `${turn.key}:${turn.step}`)

export const PLAYER_COUNTERS = [
  { key: 'poison', label: 'Gift', lethal: 10 },
  { key: 'energy', label: 'Energie' },
  { key: 'experience', label: 'Erfahrung' },
  { key: 'rad', label: 'Rad' }
]

const GAME_PREFIX = 'mtg_table_game:'
const KEEP_GAMES = 5
const SYNC_CHUNK = 200

// ── Local copy (per device): survives a reload in the middle of a game ────────────────────

export function loadGameRecord(gameId) {
  try { return JSON.parse(localStorage.getItem(GAME_PREFIX + gameId) || 'null') } catch { return null }
}

// Returns whether it was stored — a practice table or Live Tester can't open without it.
/** This browser's games, newest first: [{ id, record }] — to get back to the table after closing it. */
export function listGameRecords() {
  try {
    return Object.keys(localStorage)
      .filter(key => key.startsWith(GAME_PREFIX))
      .map(key => ({ id: key.slice(GAME_PREFIX.length), record: JSON.parse(localStorage.getItem(key) || 'null') }))
      .filter(entry => entry.record?.seats?.length)
      .sort((a, b) => (b.record.savedAt || 0) - (a.record.savedAt || 0))
  } catch {
    return []
  }
}

export function forgetGameRecord(gameId) {
  try {
    localStorage.removeItem(GAME_PREFIX + gameId)
    localStorage.removeItem('mtg_table_boards:' + gameId)
  } catch { /* storage blocked */ }
}

export function saveGameRecord(gameId, record) {
  // Room is made if needed (old games, boards and drafts go first — src/lib/storage.js).
  const saved = safeSetItem(GAME_PREFIX + gameId, JSON.stringify({ ...record, savedAt: Date.now() }))
  try {
    // Only the last few games are kept.
    const games = Object.keys(localStorage)
      .filter(key => key.startsWith(GAME_PREFIX))
      .map(key => ({ key, savedAt: JSON.parse(localStorage.getItem(key) || '{}').savedAt || 0 }))
      .sort((a, b) => b.savedAt - a.savedAt)
    for (const old of games.slice(KEEP_GAMES)) {
      localStorage.removeItem(old.key)
      localStorage.removeItem('mtg_table_boards:' + old.key.slice(GAME_PREFIX.length))
    }
  } catch {
    // Storage blocked — nothing to tidy.
  }
  return saved
}

// ── Folding events into the table state ───────────────────────────────────────────────────

const byTime = (a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)

/**
 * Table state + a log with the value after each change.
 *   phase  – 'setup' (opening hands, mulligans, turn order) until someone starts the game
 *   order  – turn order (player ids); starts as the seating, cards may change it
 *   turn   – { player, round, startedAt }: whose turn it is, since when
 *   timer  – optional clock: { mode: 'turn' | 'game', minutes } or null; startedAt – game start
 *   mode   – 'standard' | 'arena' | 'treachery' (arena: combat + response window; treachery: hidden identities)
 *   arena  – Arena mode on (mode 'arena')
 *   treachery – { keys: { player: publicJwk }, deal: { epk, sealed, leader, counts, by }, unveiled: { player: { identity, key } } }
 *   combat – this turn's combat (Arena mode): { id, turnKey, attacker, attackers, blocks, done, stats, result }
 *   stack  – spells cast in Arena mode, newest last: { id, by, card, passed, responding, countered, ts }
 *   transfers – cards changing hands, oldest first: { id, ts, by, from, to, fromZone, zone, at, card, ownerName }
 *            (each board applies them itself — lib/table/board.js applyTransfer)
 */
export function foldGame(seats, events, startingLife = STARTING_LIFE, initialMode = 'standard') {
  const players = Object.fromEntries((seats || []).map(seat => [seat.playerId, {
    life: startingLife, counters: {}, commanderDamage: {}, tax: 0, out: false, kept: false
  }]))
  const ids = (seats || []).map(seat => seat.playerId)
  let monarch = null
  let order = ids
  // key: id of the event that began this turn (automation runs once per key and step);
  // auto: turns begun with phases (older games had none — nothing happens by itself there).
  // base: whose place in the turn order this turn stands for (an extra turn keeps the one before);
  // steps: the steps of this turn, with additional combat / main phases inserted.
  let turn = { player: ids[0] || null, round: 1, step: 'main1', key: null, auto: false, firstTurn: false, base: ids[0] || null, extra: false, steps: BASE_STEPS }
  // Extra turns still to come (rule 500.7), oldest first — the newest is taken first.
  let extraTurns = []
  // Games from before the setup phase existed have no 'begin' — they are already running.
  let phase = events.some(event => event.type === 'turn') ? 'playing' : 'setup'
  let timer = null
  let startedAt = null
  // Chosen before the game (lobby / practice table); older games switched it with events.
  let mode = ['standard', 'arena', 'treachery'].includes(initialMode) ? initialMode : 'standard'
  let treachery = { keys: {}, deal: null, unveiled: {} }
  let combat = null
  let stack = []
  const transfers = []
  const log = []

  for (const event of [...events].sort(byTime)) {
    const player = players[event.target]
    const entry = { ...event }
    switch (event.type) {
      case 'life':
        if (!player) continue
        player.life += event.delta
        entry.after = player.life
        break
      case 'counter':
        if (!player) continue
        player.counters[event.key] = Math.max(0, (player.counters[event.key] || 0) + event.delta)
        entry.after = player.counters[event.key]
        break
      case 'cmd':
        // Commander damage is damage: it also costs life, as at the table.
        if (!player || !players[event.source]) continue
        player.commanderDamage[event.source] = Math.max(0, (player.commanderDamage[event.source] || 0) + event.delta)
        player.life -= event.delta
        entry.after = player.commanderDamage[event.source]
        entry.lifeAfter = player.life
        break
      case 'tax':
        if (!player) continue
        player.tax = Math.max(0, player.tax + event.delta)
        entry.after = player.tax
        break
      case 'out':
        if (!player) continue
        player.out = Boolean(event.value)
        // A player who leaves the game loses the extra turns still to come.
        if (player.out) extraTurns = extraTurns.filter(item => item.target !== event.target)
        break
      case 'keep':
        if (!player) continue
        player.kept = event.value !== false
        break
      case 'monarch':
        monarch = event.target || null
        break
      case 'order': {
        // Only known players, each once; anyone missing keeps their place at the end.
        const next = (event.order || []).filter((id, index, list) => ids.includes(id) && list.indexOf(id) === index)
        order = [...next, ...ids.filter(id => !next.includes(id))]
        break
      }
      case 'begin':
        phase = 'playing'
        startedAt = event.ts
        turn = { player: event.first || order[0], round: 1, step: event.phases ? 'untap' : 'main1', key: event.id, auto: Boolean(event.phases), firstTurn: true, startedAt: event.ts, base: event.first || order[0], extra: false, steps: BASE_STEPS }
        break
      case 'turn':
        phase = 'playing'
        // Older events name the seat index instead of the player.
        startedAt ??= event.ts
        {
          const active = event.activePlayer || ids[event.seat] || ids[0]
          // An extra turn: taken off the list; the turn order goes on from the turn before it.
          if (event.extra) extraTurns = extraTurns.filter(item => item.id !== event.extra)
          turn = { player: active, round: event.round, step: event.phases ? 'untap' : 'main1', key: event.id, auto: Boolean(event.phases), firstTurn: false, startedAt: event.ts, base: event.extra ? (turn.base || turn.player) : active, extra: Boolean(event.extra), steps: BASE_STEPS }
        }
        break
      case 'extraTurn':
        // { target } — that player takes an extra turn after this one.
        if (!player) continue
        extraTurns = [...extraTurns, { id: event.id, target: event.target, by: event.by }]
        break
      case 'extraTurnCancel': {
        // { extraId } — added by mistake.
        const gone = extraTurns.find(item => item.id === event.extraId)
        if (!gone) continue
        extraTurns = extraTurns.filter(item => item !== gone)
        entry.target = gone.target
        break
      }
      case 'extraCombat': {
        // { turnKey, after, withMain } — an additional combat phase (and main phase) directly after
        // the step `after` of this turn; the newest comes first (rule 500.8).
        if (event.turnKey !== turn.key) continue
        const at = turn.steps.indexOf(event.after)
        if (at === -1) continue
        const added = [`combat:${event.id}`, ...(event.withMain ? [`main:${event.id}`] : [])]
        turn = { ...turn, steps: [...turn.steps.slice(0, at + 1), ...added, ...turn.steps.slice(at + 1)] }
        entry.afterLabel = stepLabel(turn.steps, event.after)
        break
      }
      case 'timer':
        // An optional clock for everyone: per turn or for the whole game (null = off).
        timer = event.mode === 'turn' || event.mode === 'game' ? { mode: event.mode, minutes: Math.max(1, Math.min(600, Number(event.minutes) || 0)) } : null
        break
      case 'step':
        // Moving through the steps of the current turn — shown in the turn bar, not logged.
        if (!event.turnKey || event.turnKey === turn.key) turn = { ...turn, step: event.step }
        continue
      case 'note':
        // What a player did with their cards ("spielt Sol Ring") — log only.
        break
      case 'arena':
        // Older games switched only the Arena mode on and off.
        mode = event.value ? 'arena' : 'standard'
        break
      case 'mode':
        // Treachery is chosen before the game starts; Standard and Arena can be switched any time.
        if (!['standard', 'arena', 'treachery'].includes(event.value)) continue
        if ((event.value === 'treachery' || mode === 'treachery') && phase !== 'setup') continue
        mode = event.value
        break
      case 'tkey':
        // A player's public key for the sealed identities (lib/table/treachery.js) — not logged.
        if (event.player && event.jwk) treachery = { ...treachery, keys: { ...treachery.keys, [event.player]: event.jwk } }
        continue
      case 'tdeal':
        // The identities, sealed per player; the Leader face up. The first deal counts.
        if (treachery.deal || !event.sealed) continue
        treachery = { ...treachery, deal: { epk: event.epk, sealed: event.sealed, leader: event.leader, counts: event.counts, by: event.by } }
        break
      case 'treset':
        // Deal again (before the start only) — e.g. someone couldn't open their identity.
        if (!treachery.deal || phase !== 'setup') continue
        treachery = { ...treachery, deal: null, unveiled: {} }
        break
      case 'unveil':
        // { player, identity, key } — the key lets everyone check the claim against the sealed identity.
        if (!treachery.deal || !event.player || treachery.unveiled[event.player]) continue
        treachery = { ...treachery, unveiled: { ...treachery.unveiled, [event.player]: { identity: event.identity, key: event.key, reason: event.reason || null } } }
        break
      case 'attack':
        // { turnKey, attackers: [creature + owner + target] } — an empty list: no attack this turn.
        combat = { id: event.id, turnKey: event.turnKey, attacker: event.by, attackers: event.attackers || [], blocks: {}, done: {}, stats: {}, result: null }
        if (!combat.attackers.length) continue
        break
      case 'block':
        // { combatId, defender, blocks: { attackerIid: [blocker creatures] } }
        if (!combat || combat.id !== event.combatId) continue
        combat = { ...combat, blocks: { ...combat.blocks, ...(event.blocks || {}) }, done: { ...combat.done, [event.defender]: true } }
        break
      case 'combatStat':
        // { combatId, iid, power, toughness } — a pump spell, an anthem … set by the players.
        if (!combat || combat.id !== event.combatId) continue
        combat = { ...combat, stats: { ...combat.stats, [event.iid]: { power: event.power, toughness: event.toughness } } }
        continue
      case 'combatDone':
        // { combatId, result } — the damage was dealt (its life changes are their own events).
        if (!combat || combat.id !== event.combatId) continue
        combat = { ...combat, result: event.result || {} }
        break
      case 'cast':
        // { card: { iid, name, image }, owner } — a spell on the stack; the others may respond.
        stack = [...stack, { id: event.id, by: event.owner || event.by, card: event.card || {}, passed: {}, responding: {}, countered: false, ts: event.ts }]
        break
      case 'pass':
      case 'respond':
      case 'countered': {
        const index = stack.findIndex(item => item.id === event.castId)
        if (index === -1) continue
        const item = stack[index]
        const who = event.as || event.by
        const next = event.type === 'pass'
          ? { ...item, passed: { ...item.passed, [who]: true } }
          : event.type === 'respond'
            ? { ...item, responding: { ...item.responding, [who]: true } }
            : { ...item, countered: true }
        stack = stack.map((entry, i) => (i === index ? next : entry))
        if (event.type === 'pass') continue
        entry.card = item.card
        entry.caster = item.by
        break
      }
      case 'control': {
        // A card moving from one board to another: gaining control (from the battlefield, or from a
        // graveyard / exile onto the battlefield), giving it back or away, or a borrowed card going
        // home to its owner's graveyard, exile, hand, library or command zone.
        if (!players[event.from] || !players[event.to] || event.from === event.to || !event.card?.iid) continue
        const zone = ['battlefield', 'graveyard', 'exile', 'hand', 'library', 'command'].includes(event.zone) ? event.zone : 'battlefield'
        const fromZone = ['battlefield', 'graveyard', 'exile'].includes(event.fromZone) ? event.fromZone : 'battlefield'
        transfers.push({ id: event.id, ts: event.ts, by: event.by, from: event.from, to: event.to, fromZone, zone, at: event.at, card: event.card, ownerName: event.ownerName })
        break
      }
      default:
        continue // unknown types (newer version) are skipped, never fatal
    }
    log.push(entry)
  }
  // Combat belongs to the turn it was declared in (extra combats: '<turn key>:<step>').
  if (combat && combat.turnKey !== turn.key && !String(combat.turnKey).startsWith(`${turn.key}:`)) combat = null
  // Extra turns of players who are out are never taken.
  extraTurns = extraTurns.filter(item => !players[item.target]?.out)
  return { players, monarch, order, turn, phase, log, timer, startedAt, mode, arena: mode === 'arena', treachery, combat, stack, transfers, extraTurns }
}

/**
 * A spell still waiting for answers: every other player in the game must pass (or it was countered).
 * `ids`: the players at the table.
 */
export function openSpells(state, ids) {
  return (state.stack || []).filter(item => !item.countered && ids.some(id => id !== item.by && !state.players[id]?.out && !item.passed[id]))
}

/** Who comes after the active player in the turn order (skipping those who are out). */
export function nextTurn(state) {
  const { order, turn, players } = state
  if (!order.length) return null
  // An extra turn comes first — the newest one (rule 500.7). The round stays.
  const extra = (state.extraTurns || [])[state.extraTurns?.length - 1]
  if (extra) return { activePlayer: extra.target, round: turn.round, phases: true, extra: extra.id }
  let index = Math.max(0, order.indexOf(turn.base || turn.player))
  let round = turn.round
  for (let step = 0; step < order.length; step++) {
    index = (index + 1) % order.length
    if (index === 0) round += 1
    if (!players[order[index]]?.out) break
  }
  return { activePlayer: order[index], round, phases: true }
}

export function nextStep(step, steps = BASE_STEPS) {
  const index = steps.indexOf(step)
  return steps[index + 1] || null
}

/** Who is dead by the numbers (the table still decides — this only marks it). */
export function lethalReason(player) {
  if (!player) return null
  if (player.life <= 0) return 'Leben 0'
  if ((player.counters.poison || 0) >= 10) return '10 Gift'
  if (Object.values(player.commanderDamage).some(damage => damage >= COMMANDER_DAMAGE_LETHAL)) return '21 Commander-Schaden'
  return null
}

// ── Live game hook ────────────────────────────────────────────────────────────────────────

/**
 * Joins the live game. `record` = { seats, startedAt, events, myDeck? } from the lobby start or
 * the local copy; null for a spectator who gets everything from the others.
 */
export function useGame(gameId, me) {
  const [record, setRecord] = useState(() => loadGameRecord(gameId))
  const [online, setOnline] = useState([])
  // Every player's public board (latest snapshot each): see lib/table/board.js.
  const [boards, setBoards] = useState({})
  const myBoardRef = useRef(null)
  const [status, setStatus] = useState('connecting')
  const recordRef = useRef(record)
  // Reactions on screen right now (lib/table/reactions.js) — not part of the game.
  const [reactions, setReactions] = useState([])
  const lastReaction = useRef({})
  const showReactionRef = useRef(() => false)
  const channelRef = useRef(null)
  const saveTimer = useRef(null)

  const commit = useCallback((next) => {
    recordRef.current = next
    setRecord(next)
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => saveGameRecord(gameId, next), 400)
  }, [gameId])

  // Adds events not seen yet (and the seating, if this browser had none).
  const merge = useCallback((incoming = [], seats = null, startedAt = null, mode = null) => {
    const current = recordRef.current
    const known = new Set((current?.events || []).map(event => event.id))
    const fresh = incoming.filter(event => event?.id && !known.has(event.id))
    if (!fresh.length && (current || !seats)) return
    commit({
      ...(current || {}),
      seats: current?.seats || seats,
      startedAt: current?.startedAt || startedAt,
      mode: current?.mode || mode || undefined,
      events: [...(current?.events || []), ...fresh]
    })
  }, [commit])

  // The practice table runs entirely in this browser — no live channel.
  const practice = Boolean(record?.practice)

  useEffect(() => {
    if (practice) {
      setStatus('SUBSCRIBED')
      return () => { clearTimeout(saveTimer.current); if (recordRef.current) saveGameRecord(gameId, recordRef.current) }
    }
    const replyTo = (playerId) => {
      const current = recordRef.current
      if (!current?.seats) return
      const events = current.events || []
      for (let i = 0; i < Math.max(events.length, 1); i += SYNC_CHUNK) {
        channelRef.current?.send('sync-reply', { to: playerId, seats: current.seats, startedAt: current.startedAt, mode: current.mode, events: events.slice(i, i + SYNC_CHUNK) })
      }
    }
    const channel = joinChannel(`game:${gameId}`, {
      playerId: me.playerId,
      presence: { playerId: me.playerId, name: me.name },
      onPresence: setOnline,
      onStatus: (next) => {
        setStatus(next)
        // Back on the line (first connect or after a drop): catch up on what was missed.
        if (next === 'SUBSCRIBED') channelRef.current?.send('sync-request', { from: me.playerId })
      },
      onBroadcast: {
        evt: (event) => merge([event]),
        board: ({ owner, v, ...snapshot }) => setBoards(prev => (prev[owner]?.v >= v ? prev : { ...prev, [owner]: { v, ...snapshot } })),
        'sync-request': ({ from }) => {
          if (!from || from === me.playerId) return
          replyTo(from)
          // Boards are sent whole: the newcomer just needs everyone's latest one.
          if (myBoardRef.current) channelRef.current?.send('board', myBoardRef.current)
        },
        'sync-reply': ({ to, seats, startedAt, mode, events }) => { if (to === me.playerId) merge(events || [], seats, startedAt, mode) },
        react: (raw) => showReactionRef.current(raw)
      }
    })
    channelRef.current = channel
    return () => {
      channel.leave()
      clearTimeout(saveTimer.current)
      if (recordRef.current) saveGameRecord(gameId, recordRef.current)
    }
  }, [gameId, me.playerId, me.name, merge, practice])

  // A reaction pops up for a few seconds — one per sender at a time, not more often than every 2 s.
  const showReaction = useCallback((raw) => {
    const reaction = sanitizeReaction(raw, (recordRef.current?.seats || []).map(seat => seat.playerId))
    if (!reaction) return false
    const now = Date.now()
    if (now - (lastReaction.current[reaction.by] || 0) < MIN_GAP_MS) return false
    lastReaction.current[reaction.by] = now
    const item = { ...reaction, key: randomId(8) }
    setReactions(prev => [...prev.filter(r => r.by !== item.by), item])
    setTimeout(() => setReactions(prev => prev.filter(r => r.key !== item.key)), REACTION_MS)
    return true
  }, [])
  showReactionRef.current = showReaction
  /** Sends a reaction { kind, id | url } to the table (and shows it here). */
  const sendReaction = useCallback((reaction) => {
    const message = { ...reaction, by: me.playerId }
    if (showReaction(message)) channelRef.current?.send('react', message)
  }, [me.playerId, showReaction])

  // `fields.by` may name another seat on the practice table (one person plays all of them).
  const dispatch = useCallback((type, fields) => {
    const event = { id: randomId(12), ts: Date.now(), by: me.playerId, type, ...fields }
    merge([event])
    channelRef.current?.send('evt', event)
  }, [me.playerId, merge])

  /** Sends a board's public part (snapshot from lib/table/board.js) to the table. */
  const publishBoard = useCallback((owner, snapshot) => {
    const message = { owner, v: Date.now(), ...snapshot }
    if (owner === me.playerId) myBoardRef.current = message
    setBoards(prev => ({ ...prev, [owner]: message }))
    channelRef.current?.send('board', message)
  }, [me.playerId])

  // A draft game starts at 20 life (40 in a commander draft) — set by the draft (record.startingLife).
  const state = useMemo(() => foldGame(record?.seats, record?.events || [], record?.startingLife || STARTING_LIFE, record?.mode), [record])

  return { record, state, online: practice ? (record?.seats || []) : online, status, dispatch, boards, publishBoard, practice, reactions, sendReaction }
}
