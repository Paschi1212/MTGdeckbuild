// Arena mode: combat like MTG Arena — the attacking player declares attackers, each defender
// declares blockers, then the damage is worked out here and applied (life, commander damage,
// creatures that die). Card effects beyond the usual combat keywords stay with the players: power
// and toughness can be adjusted in the combat panel (a pump spell, an anthem …).
//
// A creature in combat: { iid, owner, name, image, power, toughness, keywords: [lower-case],
// commander, target (attackers: the defending player) }.

export const isCreature = (card) => Boolean(card) && (/Creature/.test(card.type || '') || (card.token && Boolean(card.pt)))
export const isLand = (card) => /\bLand\b/.test(String(card?.type || '').split('//')[0])
export const isInstantOrSorcery = (card) => /\b(Instant|Sorcery)\b/.test(String(card?.type || '').split('//')[0])

const num = (value) => {
  const n = parseInt(value, 10)
  return Number.isFinite(n) ? n : 0
}

// German names of the keywords the combat looks at — for hints and the summary.
export const KEYWORD_LABEL = {
  flying: 'Fliegend', reach: 'Reichweite', trample: 'Trampelschaden', deathtouch: 'Todesberührung',
  lifelink: 'Lebensverknüpfung', 'first strike': 'Erstschlag', 'double strike': 'Doppelschlag',
  vigilance: 'Wachsamkeit', menace: 'Bedrohlich', indestructible: 'Unzerstörbar'
}

/**
 * Power, toughness and keywords for creatures on the battlefield: printed values from Scryfall
 * (tokens: their own "2/2"), plus +1/+1 and −1/−1 counters. One request for all names.
 */
export async function loadCombatStats(cards) {
  // Tokens with their own "2/2" need no lookup; token copies of real cards (no pt) do.
  const names = [...new Set(cards.filter(card => !(card.token && card.pt)).map(card => card.name))]
  let info = {}
  if (names.length) {
    try {
      const response = await fetch('/.netlify/functions/get-card-price', { method: 'POST', body: JSON.stringify({ names }) })
      if (response.ok) info = await response.json()
    } catch { /* offline: printed values unknown, the players can set them */ }
  }
  const lookup = (name) => info[name] || Object.values(info).find(entry => entry?.name?.toLowerCase() === name.toLowerCase())
  return cards.map(card => {
    const entry = card.token && card.pt ? null : lookup(card.name)
    const [tokenPower, tokenToughness] = String(card.pt || '').split('/')
    const counters = card.counters || {}
    const bonus = (counters['+1/+1'] || 0) - (counters['-1/-1'] || 0)
    return {
      iid: card.iid,
      name: card.name,
      image: card.image || null,
      commander: Boolean(card.commander),
      // Under someone else's control: commander damage still counts for the commander's owner (903.10a).
      ...(card.owner ? { cardOwner: card.owner } : {}),
      // A double-faced card turned over: the printed values of that face (board.js turnOver).
      power: num(card.faceStats ? card.faceStats.power : entry ? entry.power : tokenPower) + bonus,
      toughness: num(card.faceStats ? card.faceStats.toughness : entry ? entry.toughness : tokenToughness) + bonus,
      keywords: (entry?.keywords || []).map(k => k.toLowerCase())
    }
  })
}

const has = (creature, keyword) => (creature.keywords || []).includes(keyword)

/** Can this blocker block that attacker? Returns a German reason when not (flying, menace is checked per group). */
export function blockProblem(attacker, blocker) {
  if (has(attacker, 'flying') && !has(blocker, 'flying') && !has(blocker, 'reach')) return `${attacker.name} fliegt – nur Kreaturen mit Fliegend oder Reichweite können blocken`
  return null
}

/**
 * The damage of a combat. attackers: [creature + owner + target]; blocks: { [attackerIid]:
 * [blocker creature + owner] } (blockers in damage assignment order). Returns
 * { players: [{ target, source, amount, commander }], lifegain: [{ player, amount }],
 *   deaths: [{ owner, iid, name, commander }], lines: [German summary] }.
 * Covers first strike, double strike, trample, deathtouch, lifelink and indestructible.
 */
export function resolveCombat(attackers, blocks) {
  const damage = {} // iid → damage marked on that creature
  const deathtouched = new Set() // got damage from a source with deathtouch
  const dead = new Set()
  const players = []
  const lifegain = {}
  const lines = []
  const lethalFor = (source, creature) => (has(source, 'deathtouch') ? 1 : Math.max(0, creature.toughness - (damage[creature.iid] || 0)))
  const mark = (source, creature, amount) => {
    if (amount <= 0) return
    damage[creature.iid] = (damage[creature.iid] || 0) + amount
    if (has(source, 'deathtouch')) deathtouched.add(creature.iid)
    if (has(source, 'lifelink')) lifegain[source.owner] = (lifegain[source.owner] || 0) + amount
  }
  const hitsPlayer = (attacker, amount) => {
    if (amount <= 0) return
    // source: whose commander it is (a stolen commander's damage counts for its owner).
    players.push({ target: attacker.target, source: attacker.commander ? attacker.cardOwner || attacker.owner : attacker.owner, amount, commander: attacker.commander })
    if (has(attacker, 'lifelink')) lifegain[attacker.owner] = (lifegain[attacker.owner] || 0) + amount
  }
  const strikesIn = (creature, firstStep) => (firstStep
    ? has(creature, 'first strike') || has(creature, 'double strike')
    : !has(creature, 'first strike') || has(creature, 'double strike'))
  const everyone = [...attackers, ...Object.values(blocks).flat()]

  // Two damage steps (first strike, then regular — 510.4). Within a step all damage is dealt at
  // the same time; who died is checked after the step.
  for (const firstStep of [true, false]) {
    const goneBefore = new Set(dead)
    for (const attacker of attackers) {
      const blockers = blocks[attacker.iid] || []
      if (!goneBefore.has(attacker.iid) && strikesIn(attacker, firstStep) && attacker.power > 0) {
        if (!blockers.length) {
          hitsPlayer(attacker, attacker.power)
        } else {
          const alive = blockers.filter(b => !goneBefore.has(b.iid))
          let left = attacker.power
          if (!alive.length) {
            // Still blocked, but every blocker is gone: only trample gets through (702.19e).
            if (has(attacker, 'trample')) hitsPlayer(attacker, left)
          } else {
            alive.forEach((blocker, index) => {
              const last = index === alive.length - 1
              const share = last && !has(attacker, 'trample') ? left : Math.min(left, lethalFor(attacker, blocker))
              mark(attacker, blocker, share)
              left -= share
            })
            if (left > 0 && has(attacker, 'trample')) hitsPlayer(attacker, left)
          }
        }
      }
      // The blockers strike back — at the same time.
      for (const blocker of blockers) {
        if (goneBefore.has(blocker.iid) || goneBefore.has(attacker.iid)) continue
        if (!strikesIn(blocker, firstStep) || blocker.power <= 0) continue
        mark(blocker, attacker, blocker.power)
      }
    }
    for (const creature of everyone) {
      if (dead.has(creature.iid) || has(creature, 'indestructible')) continue
      if (deathtouched.has(creature.iid) || (damage[creature.iid] || 0) >= creature.toughness) {
        // Only creatures that were dealt damage: unknown stats (0/0) never kill anything by themselves.
        if ((damage[creature.iid] || 0) > 0) dead.add(creature.iid)
      }
    }
  }

  const all = [...attackers, ...Object.values(blocks).flat()]
  const deaths = all.filter(creature => dead.has(creature.iid)).map(({ owner, iid, name, commander }) => ({ owner, iid, name, commander }))
  const totals = {}
  for (const hit of players) {
    const key = `${hit.source}>${hit.target}>${hit.commander ? 'c' : ''}`
    totals[key] = totals[key] ? { ...totals[key], amount: totals[key].amount + hit.amount } : { ...hit }
  }
  const merged = Object.values(totals)
  for (const attacker of attackers) {
    const blockers = blocks[attacker.iid] || []
    lines.push(blockers.length
      ? `${attacker.name} (${attacker.power}/${attacker.toughness}) wird geblockt von ${blockers.map(b => `${b.name} (${b.power}/${b.toughness})`).join(', ')}`
      : `${attacker.name} (${attacker.power}/${attacker.toughness}) ist ungeblockt`)
  }
  if (deaths.length) lines.push(`Stirbt: ${deaths.map(d => d.name).join(', ')}`)
  return {
    players: merged,
    lifegain: Object.entries(lifegain).map(([player, amount]) => ({ player, amount })),
    deaths,
    lines
  }
}
