import { createClient } from '@supabase/supabase-js'

// Live channels of the game table. They run on the Supabase project "Treachery" (which Rise1
// also uses) — but only as a radio: broadcast + presence channels under the "mtgtable:"
// prefix, no tables, nothing Rise1 reads. The publishable key is meant to ship in apps; it
// opens nothing beyond what the project allows anyone.
//
// Who is who comes from this site's own login (playerId, see netlify/functions/lib/player-id.js);
// channel names carry random ids, so only people who see a lobby (or got its link) find it.
const SUPABASE_URL = 'https://kncaptjyxgcolhmdgjcy.supabase.co'
const SUPABASE_KEY = 'sb_publishable_eg_SZBbH21quzoyTaYH61A_wykQQ-lI'

let client = null

function tableClient(background = false) {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 20 }, ...(background && typeof Worker !== 'undefined' ? { worker: true } : {}) }
    })
  }
  return client
}

// The service closes a channel after about five presence changes within half a minute (measured
// 2027-01-01) and never lets it back in by itself. So changes go out at once as an ordinary message,
// and the presence record, which newcomers read, follows at a pace that is allowed.
const CHANGES = 4
const WINDOW = 32_000
const STATE = '_presence'

/**
 * Joins a live channel. `presence`: what this browser announces (null = only listen).
 * `background`: keep the connection alive in a hidden tab too (the first channel of a page decides).
 * Returns { send(event, payload), track(presence), leave() }.
 */
export function joinChannel(name, { playerId, presence = null, onPresence, onBroadcast, onStatus, background = false }) {
  const client = tableClient(background)
  let channel = null
  let left = false
  let attempts = 0
  let timer = null
  let changes = [] // when the presence record was written
  let current = presence
  let stamp = Date.now()
  let waiting = false // the record is behind `current`
  const heard = new Map() // playerId → their newest announcement: { at, state }
  const known = new Set()

  /** Who is here (the record decides), each with their newest announcement. */
  const report = () => {
    if (left || !onPresence || !channel) return
    const entries = []
    for (const [key, metas] of Object.entries(channel.presenceState())) {
      // A player with two tabs counts once, the newest announcement wins.
      const meta = metas.reduce((best, next) => ((next._at || 0) >= (best?._at || 0) ? next : best), null)
      if (!meta) continue
      const said = heard.get(meta.playerId || key)
      const { _at, ...state } = meta
      if (!said || (_at || 0) >= said.at) entries.push(state)
      else if (said.state) entries.push(said.state)
    }
    onPresence(entries)
  }
  const tell = () => channel.send({ type: 'broadcast', event: STATE, payload: { playerId, at: stamp, state: current } })
  const record = async () => {
    clearTimeout(timer)
    if (left || channel.state !== 'joined') return
    const now = Date.now()
    changes = changes.filter(at => now - at < WINDOW)
    if (changes.length >= CHANGES) { timer = setTimeout(record, changes[0] + WINDOW - now); return }
    changes.push(now)
    waiting = false
    if (current) await channel.track({ ...current, _at: stamp })
    else await channel.untrack()
  }

  const open = () => {
    const mine = client.channel(`mtgtable:${name}`, {
      config: { presence: { key: playerId || 'anon' }, broadcast: { self: false } }
    })
    channel = mine
    if (onPresence) {
      mine.on('presence', { event: 'sync' }, () => {
        const ids = Object.keys(mine.presenceState())
        // Someone new has only read the record: tell them what is not in there yet.
        if (waiting && ids.some(id => id !== playerId && !known.has(id))) tell()
        known.clear()
        for (const id of ids) known.add(id)
        report()
      })
      mine.on('broadcast', { event: STATE }, ({ payload }) => {
        if (!payload?.playerId || payload.playerId === playerId || (heard.get(payload.playerId)?.at || 0) > payload.at) return
        heard.set(payload.playerId, { at: payload.at, state: payload.state })
        report()
      })
    }
    for (const [event, handler] of Object.entries(onBroadcast || {})) {
      mine.on('broadcast', { event }, ({ payload }) => handler(payload))
    }
    mine.subscribe(async (status) => {
      if (left || mine !== channel) return
      onStatus?.(status)
      if (status === 'SUBSCRIBED') {
        attempts = 0
        if (current) { changes = changes.slice(-(CHANGES - 1)); await record() }
      }
      // Thrown out by the service: come back. Broken connections are mended by the library itself.
      if (status === 'CLOSED') setTimeout(async () => {
        if (left || mine !== channel) return
        channel = null
        await client.removeChannel(mine).catch(() => {})
        if (!left) open()
      }, Math.min(15_000, 1000 * 2 ** attempts++))
    })
  }
  open()

  return {
    send: async (event, payload) => channel?.send({ type: 'broadcast', event, payload }),
    track: async (next) => {
      current = next
      stamp = Math.max(Date.now(), stamp + 1)
      heard.set(playerId, { at: stamp, state: next })
      setTimeout(report, 0)
      if (channel?.state !== 'joined') return
      waiting = true
      tell()
      await record()
    },
    leave: async () => {
      left = true
      clearTimeout(timer)
      if (channel) await client.removeChannel(channel)
    }
  }
}

/** A short random id for lobbies — unguessable enough for a friends' game night. */
export function randomId(length = 10) {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return [...bytes].map(b => alphabet[b % alphabet.length]).join('')
}
