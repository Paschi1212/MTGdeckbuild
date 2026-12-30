import { useEffect, useMemo, useState } from 'react'
import { TableCard } from './TableCard'
import { isCreature, loadCombatStats, resolveCombat, blockProblem, KEYWORD_LABEL } from '../../lib/table/combat'
import { combatKeyOf } from '../../lib/table/game'

const chip = (on) => ({
  background: on ? 'var(--color-accent)' : 'var(--color-bg)',
  color: on ? 'var(--color-bg)' : 'var(--color-text)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-sm)'
})

const keywordText = (creature) => (creature.keywords || []).map(k => KEYWORD_LABEL[k]).filter(Boolean).join(', ')

// A creature in the combat panel: picture, name, power/toughness (± for its controller).
function Fighter({ creature, stats, canEdit, onStat, onHover, children }) {
  const power = stats?.power ?? creature.power
  const toughness = stats?.toughness ?? creature.toughness
  const step = (key, delta) => onStat({ power, toughness, [key]: (key === 'power' ? power : toughness) + delta })
  return (
    <div className="flex items-start gap-2 min-w-0">
      <TableCard card={{ ...creature, tapped: false, owner: undefined }} width={52} onHover={onHover} />
      <div className="min-w-0 text-xs">
        <div className="font-semibold text-fg truncate">{creature.name}</div>
        <div className="flex items-center gap-1 tabular-nums mt-0.5">
          {canEdit && <button type="button" onClick={() => step('power', -1)} className="px-1" aria-label="Stärke −1" style={{ color: 'var(--color-text-secondary)' }}>−</button>}
          <span className="font-bold text-fg">{power}</span>
          {canEdit && <button type="button" onClick={() => step('power', 1)} className="px-1" aria-label="Stärke +1" style={{ color: 'var(--color-text-secondary)' }}>+</button>}
          <span style={{ color: 'var(--color-text-muted)' }}>/</span>
          {canEdit && <button type="button" onClick={() => step('toughness', -1)} className="px-1" aria-label="Widerstand −1" style={{ color: 'var(--color-text-secondary)' }}>−</button>}
          <span className="font-bold text-fg">{toughness}</span>
          {canEdit && <button type="button" onClick={() => step('toughness', 1)} className="px-1" aria-label="Widerstand +1" style={{ color: 'var(--color-text-secondary)' }}>+</button>}
        </div>
        {keywordText(creature) && <div className="leading-snug" style={{ color: 'var(--color-text-muted)' }}>{keywordText(creature)}</div>}
        {children}
      </div>
    </div>
  )
}

/**
 * Arena mode combat (step "Kampf"): the active player declares attackers and targets, each
 * attacked player declares blockers, then the damage is dealt — life and commander damage as
 * events, creatures that die go off their owners' boards (TableRoomPage applies that).
 * `controlled`: the seats this browser plays (practice: all); `boards`: their boards;
 * `send(type, fields, as)`: an event in the name of seat `as`.
 */
export default function ArenaCombat({ state, seats, controlled, boards, send, act, nameOf, onHover, onSkip, onDone }) {
  const { turn, players } = state
  // Each combat phase has its own combat (additional combats: a fresh one).
  const combatKey = combatKeyOf(turn)
  const combat = state.combat?.turnKey === combatKey ? state.combat : null
  const active = turn.player
  const runsActive = controlled.includes(active)
  const opponents = state.order.filter(id => id !== active && !players[id]?.out)
  const [targets, setTargets] = useState({}) // attacker iid → defender
  const [blocking, setBlocking] = useState({}) // defender → { blockerIid: attackerIid }
  const [busy, setBusy] = useState(false)

  const statsOf = (iid) => combat?.stats?.[iid]
  const sendStat = (iid, values, as) => send('combatStat', { combatId: combat.id, iid, ...values }, as)

  // ── 1. Attackers ──
  if (!combat) {
    if (!runsActive) {
      return <Panel title="Kampf">{nameOf(active)} wählt Angreifer …</Panel>
    }
    const board = boards[active]
    const ready = (board?.battlefield || []).filter(card => isCreature(card) && !card.tapped)
    const chosen = Object.keys(targets)
    const toggle = (iid) => setTargets(prev => {
      const next = { ...prev }
      if (next[iid]) delete next[iid]
      else next[iid] = opponents[0]
      return next
    })
    const attack = async () => {
      setBusy(true)
      const cards = ready.filter(card => targets[card.iid])
      const stats = await loadCombatStats(cards)
      const attackers = stats.map(s => ({ ...s, owner: active, target: targets[s.iid] }))
      send('attack', { turnKey: combatKey, attackers }, active)
      // Attacking taps the creature — not with vigilance.
      for (const attacker of attackers) if (!attacker.keywords.includes('vigilance')) act(active, { type: 'tap', iid: attacker.iid })
      setBusy(false)
    }
    return (
      <Panel title="Kampf – Angreifer wählen">
        {!ready.length ? (
          <p className="text-sm m-0" style={{ color: 'var(--color-text-secondary)' }}>Keine ungetappte Kreatur kann angreifen.</p>
        ) : (
          <ul className="flex flex-wrap gap-3 m-0 p-0 list-none">
            {ready.map(card => (
              <li key={card.iid} className="flex flex-col items-center gap-1">
                <button type="button" onClick={() => toggle(card.iid)} aria-pressed={Boolean(targets[card.iid])} className="p-1" style={{ ...chip(Boolean(targets[card.iid])), outline: targets[card.iid] ? '2px solid var(--r)' : 'none' }}>
                  <TableCard card={{ ...card, tapped: false }} width={62} onHover={onHover} />
                </button>
                {targets[card.iid] && opponents.length > 1 && (
                  <select value={targets[card.iid]} onChange={(e) => setTargets(prev => ({ ...prev, [card.iid]: e.target.value }))} className="text-xs text-fg rounded px-1 py-0.5 max-w-[100px]" aria-label={`Ziel von ${card.name}`}>
                    {opponents.map(id => <option key={id} value={id}>gegen {nameOf(id)}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2 mt-3">
          {opponents.length > 1 && chosen.length > 0 && opponents.map(id => (
            <button key={id} type="button" onClick={() => setTargets(Object.fromEntries(chosen.map(iid => [iid, id])))} className="text-xs px-2 min-h-[32px]" style={chip(false)}>alle auf {nameOf(id)}</button>
          ))}
          <button type="button" onClick={attack} disabled={!chosen.length || busy || !opponents.length} className="btn-primary text-sm px-4 min-h-[40px]">
            {busy ? 'Lädt Werte …' : chosen.length ? `Mit ${chosen.length} angreifen` : 'Angreifer antippen'}
          </button>
          <button type="button" onClick={() => { send('attack', { turnKey: combatKey, attackers: [] }, active); onSkip() }} className="btn-secondary text-sm px-4 min-h-[40px]">Nicht angreifen</button>
        </div>
      </Panel>
    )
  }

  if (!combat.attackers.length) return null

  const defenders = [...new Set(combat.attackers.map(a => a.target))]
  const allDone = defenders.every(id => combat.done[id] || players[id]?.out)
  const blockersOf = (attackerIid) => combat.blocks[attackerIid] || []

  // ── 3. Done ──
  if (combat.result) {
    return (
      <Panel title="Kampf – Ergebnis">
        <ul className="text-sm m-0 pl-4 space-y-0.5" style={{ color: 'var(--color-text-secondary)' }}>
          {(combat.result.lines || []).map((line, i) => <li key={i}>{line}</li>)}
          {(combat.result.players || []).map((hit, i) => (
            <li key={`p${i}`}>{nameOf(hit.target)} erhält {hit.amount} {hit.commander ? 'Commander-Schaden' : 'Schaden'}</li>
          ))}
          {(combat.result.lifegain || []).map((gain, i) => <li key={`g${i}`}>{nameOf(gain.player)} erhält {gain.amount} Leben</li>)}
        </ul>
        {runsActive && <button type="button" onClick={onDone} className="btn-primary text-sm px-4 min-h-[40px] mt-3">Weiter zu Hauptphase 2</button>}
      </Panel>
    )
  }

  // ── 2. Blockers, then damage ──
  const effective = (creature) => ({ ...creature, ...(statsOf(creature.iid) || {}) })
  const dealDamage = () => {
    const attackers = combat.attackers.map(effective)
    const blocks = Object.fromEntries(attackers.map(a => [a.iid, blockersOf(a.iid).map(effective)]))
    const result = resolveCombat(attackers, blocks)
    for (const hit of result.players) {
      if (hit.commander) send('cmd', { target: hit.target, source: hit.source, delta: hit.amount }, active)
      else send('life', { target: hit.target, delta: -hit.amount }, active)
    }
    for (const gain of result.lifegain) send('life', { target: gain.player, delta: gain.amount }, active)
    send('combatDone', { combatId: combat.id, result }, active)
  }

  return (
    <Panel title="Kampf">
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
        {defenders.map(defender => {
          const incoming = combat.attackers.filter(a => a.target === defender)
          const mine = controlled.includes(defender) && !combat.done[defender]
          return (
            <section key={defender} className="p-2" style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}>
              <h4 className="text-xs font-semibold mb-2" style={{ color: 'var(--color-text-muted)' }}>
                Angriff auf {nameOf(defender)} · {combat.done[defender] ? 'Blocker stehen' : mine ? 'wähle deine Blocker' : 'wählt Blocker …'}
              </h4>
              {mine
                ? <BlockPicker defender={defender} incoming={incoming.map(effective)} board={boards[defender]} assignment={blocking[defender] || {}} onAssign={(next) => setBlocking(prev => ({ ...prev, [defender]: next }))} send={send} combat={combat} onHover={onHover} />
                : (
                  <ul className="space-y-2 m-0 p-0 list-none">
                    {incoming.map(attacker => (
                      <li key={attacker.iid}>
                        <Fighter creature={attacker} stats={statsOf(attacker.iid)} canEdit={controlled.includes(attacker.owner)} onStat={(v) => sendStat(attacker.iid, v, attacker.owner)} onHover={onHover}>
                          {blockersOf(attacker.iid).length > 0 && <div style={{ color: 'var(--gold)' }}>geblockt von:</div>}
                        </Fighter>
                        {blockersOf(attacker.iid).map(blocker => (
                          <div key={blocker.iid} className="ml-8 mt-1">
                            <Fighter creature={blocker} stats={statsOf(blocker.iid)} canEdit={controlled.includes(blocker.owner)} onStat={(v) => sendStat(blocker.iid, v, blocker.owner)} onHover={onHover} />
                          </div>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}
            </section>
          )
        })}
      </div>
      {runsActive && (
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <button type="button" onClick={dealDamage} disabled={!allDone} className="btn-primary text-sm px-4 min-h-[40px]">Schaden verrechnen</button>
          {!allDone && (
            <>
              <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Warte auf die Blocker …</span>
              <button type="button" onClick={() => { if (window.confirm('Schaden jetzt verrechnen, ohne auf die übrigen Blocker zu warten?')) dealDamage() }} className="text-xs underline" style={{ color: 'var(--color-text-muted)' }}>trotzdem verrechnen</button>
            </>
          )}
        </div>
      )}
    </Panel>
  )
}

function BlockPicker({ defender, incoming, board, assignment, onAssign, send, combat, onHover }) {
  const [busy, setBusy] = useState(false)
  const ready = useMemo(() => (board?.battlefield || []).filter(card => isCreature(card) && !card.tapped), [board])
  const [statsByIid, setStatsByIid] = useState({})
  // Keywords of the possible blockers (flying/reach) for the hints — loaded once.
  const readyKey = ready.map(card => card.iid).join('|')
  useEffect(() => {
    let cancelled = false
    loadCombatStats(ready).then(list => { if (!cancelled) setStatsByIid(Object.fromEntries(list.map(s => [s.iid, s]))) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyKey])

  const assign = (blockerIid, attackerIid) => {
    const next = { ...assignment }
    if (next[blockerIid] === attackerIid) delete next[blockerIid]
    else next[blockerIid] = attackerIid
    onAssign(next)
  }
  const problems = []
  for (const attacker of incoming) {
    const group = Object.entries(assignment).filter(([, a]) => a === attacker.iid).map(([b]) => statsByIid[b]).filter(Boolean)
    for (const blocker of group) {
      const problem = blockProblem(attacker, blocker)
      if (problem) problems.push(problem)
    }
    if ((attacker.keywords || []).includes('menace') && group.length === 1) problems.push(`${attacker.name} ist bedrohlich – braucht mindestens zwei Blocker`)
  }

  const confirm = async (none = false) => {
    setBusy(true)
    const used = none ? [] : ready.filter(card => assignment[card.iid])
    const stats = used.length ? await loadCombatStats(used) : []
    const blocks = {}
    for (const blocker of stats) {
      const attackerIid = assignment[blocker.iid]
      blocks[attackerIid] = [...(blocks[attackerIid] || []), { ...blocker, owner: defender }]
    }
    send('block', { combatId: combat.id, defender, blocks }, defender)
    setBusy(false)
  }

  return (
    <div>
      <ul className="space-y-3 m-0 p-0 list-none">
        {incoming.map(attacker => (
          <li key={attacker.iid}>
            <Fighter creature={attacker} onHover={onHover} />
            <div className="flex flex-wrap gap-1 mt-1 ml-8">
              {ready.length ? ready.map(card => {
                const on = assignment[card.iid] === attacker.iid
                const elsewhere = assignment[card.iid] && !on
                return (
                  <button key={card.iid} type="button" onClick={() => assign(card.iid, attacker.iid)} aria-pressed={on} disabled={elsewhere} className="p-1 text-[13px] font-bold tabular-nums" style={{ ...chip(on), opacity: elsewhere ? 0.4 : 1 }} title={elsewhere ? 'blockt schon eine andere Kreatur' : `mit ${card.name} blocken`} aria-label={`mit ${card.name} blocken`}>
                    <TableCard card={{ ...card, tapped: false }} width={62} onHover={onHover} />
                    {statsByIid[card.iid] ? `${statsByIid[card.iid].power}/${statsByIid[card.iid].toughness}` : ' '}
                  </button>
                )
              }) : <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>keine ungetappte Kreatur</span>}
            </div>
          </li>
        ))}
      </ul>
      {problems.length > 0 && <ul className="text-[11px] mt-2 m-0 pl-4" style={{ color: 'var(--r)' }}>{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
      <div className="flex flex-wrap gap-2 mt-2">
        <button type="button" onClick={() => confirm(false)} disabled={busy || !Object.keys(assignment).length} className="btn-primary text-xs px-3 min-h-[36px]">Blocken</button>
        <button type="button" onClick={() => confirm(true)} disabled={busy} className="btn-secondary text-xs px-3 min-h-[36px]">Nicht blocken</button>
      </div>
    </div>
  )
}

function Panel({ title, children }) {
  return (
    <section className="mb-3 px-4 py-3" style={{ background: 'var(--color-surface)', border: '2px solid var(--r)', borderRadius: 'var(--radius-md)' }} aria-label={title}>
      <h3 className="text-sm font-bold mb-2" style={{ color: 'var(--r)' }}>{title}</h3>
      <div className="text-sm text-fg">{children}</div>
    </section>
  )
}
