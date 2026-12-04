import { PLAYER_COUNTERS } from '../../lib/table/game'

// "What just happened" for players who weren't looking: newest first, quick taps on the same
// number merged into one line ("Tom: Leben −5 → 35" instead of five "−1" lines).

const MERGE_WINDOW_MS = 5000
const counterLabel = (key) => PLAYER_COUNTERS.find(counter => counter.key === key)?.label || key
const signed = (delta) => (delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`)

function mergeKey(entry) {
  return [entry.type, entry.by, entry.target, entry.source || '', entry.key || ''].join('|')
}

function group(log) {
  const groups = []
  for (const entry of log) {
    const last = groups[groups.length - 1]
    if (last && ['life', 'counter', 'cmd', 'tax'].includes(entry.type) && mergeKey(last) === mergeKey(entry) && entry.ts - last.ts <= MERGE_WINDOW_MS) {
      last.delta += entry.delta
      last.after = entry.after
      last.lifeAfter = entry.lifeAfter
      last.ts = entry.ts
    } else {
      groups.push({ ...entry })
    }
  }
  return groups.filter(entry => !('delta' in entry) || entry.delta !== 0)
}

function describe(entry, nameOf, commanderOf) {
  const target = nameOf(entry.target)
  const actor = entry.by && entry.by !== entry.target ? `${nameOf(entry.by)} → ` : ''
  switch (entry.type) {
    case 'life': return `${actor}${target}: Leben ${signed(entry.delta)} → ${entry.after}`
    case 'counter': return `${actor}${target}: ${counterLabel(entry.key)} ${signed(entry.delta)} → ${entry.after}`
    case 'cmd': return `${commanderOf(entry.source)} → ${target}: Commander-Schaden ${signed(entry.delta)} → ${entry.after} (Leben ${entry.lifeAfter})`
    case 'tax': return `${target}: Commander-Steuer ${signed(entry.delta)} → +${entry.after}`
    case 'out': return entry.value ? `${target} ist ausgeschieden` : `${target} ist zurück im Spiel`
    case 'monarch': return entry.target ? `${target} wird Monarch` : 'Niemand ist mehr Monarch'
    case 'turn': return entry.extra ? `Extra-Zug: ${nameOf(entry.activePlayer)} ist am Zug` : `Runde ${entry.round}: ${nameOf(entry.activePlayer)} ist am Zug`
    case 'extraTurn': return entry.by === entry.target ? `${target} bekommt einen Extra-Zug` : `${nameOf(entry.by)} gibt ${target} einen Extra-Zug`
    case 'extraTurnCancel': return `${nameOf(entry.by)} streicht den Extra-Zug von ${target}`
    case 'extraCombat': return `${nameOf(entry.by)}: zusätzliche Kampfphase${entry.withMain ? ' und Hauptphase' : ''} nach „${entry.afterLabel || 'dieser Phase'}“`
    case 'note': return `${nameOf(entry.by)} ${entry.text}`
    case 'keep': return entry.value === false ? `${target} überlegt noch einmal` : `${target} behält die Starthand`
    case 'begin': return `Das Spiel beginnt – ${nameOf(entry.first)} fängt an`
    case 'timer': return entry.mode ? `${nameOf(entry.by)} stellt den Timer: ${entry.minutes} Min. ${entry.mode === 'turn' ? 'pro Zug' : 'für die Partie'}` : `${nameOf(entry.by)} schaltet den Timer aus`
    case 'order': return `Neue Zugreihenfolge: ${(entry.order || []).map(nameOf).join(' → ')}`
    case 'arena': return entry.value ? `${nameOf(entry.by)} schaltet den Arena-Modus ein` : `${nameOf(entry.by)} schaltet den Arena-Modus aus`
    case 'mode': return `${nameOf(entry.by)} wählt den Spielmodus ${{ standard: 'Standard', arena: 'Arena', treachery: 'Treachery' }[entry.value] || entry.value}`
    case 'treset': return `${nameOf(entry.by)} lässt die Identitäten neu verteilen`
    case 'tdeal': return `${nameOf(entry.by)} verteilt die Identitäten – Leader ist ${nameOf(entry.leader?.player)}`
    case 'unveil': return `${nameOf(entry.player)} ${entry.reason === 'out' ? 'scheidet aus und deckt auf' : 'enthüllt sich'}: ${identityById(entry.identity)?.name || '?'} (${ROLE_LABEL[identityById(entry.identity)?.role] || '?'})`
    case 'attack': return `${nameOf(entry.by)} greift an: ${(entry.attackers || []).map(a => `${a.name} → ${nameOf(a.target)}`).join(', ')}`
    case 'block': {
      const blocks = Object.values(entry.blocks || {}).flat()
      return blocks.length ? `${nameOf(entry.defender)} blockt mit ${blocks.map(b => b.name).join(', ')}` : `${nameOf(entry.defender)} blockt nicht`
    }
    case 'combatDone': return `Kampfschaden: ${(entry.result?.lines || []).join(' · ') || 'kein Schaden'}`
    case 'cast': return `${nameOf(entry.owner || entry.by)} wirkt ${entry.card?.name || 'einen Zauber'}`
    case 'respond': return `${nameOf(entry.as || entry.by)} antwortet auf ${entry.card?.name || 'den Zauber'}`
    case 'countered': return `${entry.card?.name || 'Ein Zauber'} von ${nameOf(entry.caster)} wird neutralisiert`
    case 'control': {
      const card = entry.card?.name || 'eine Karte'
      const from = nameOf(entry.from)
      const to = nameOf(entry.to)
      if (entry.zone && entry.zone !== 'battlefield') {
        // A borrowed card going home to its owner.
        const where = {
          graveyard: `auf den Friedhof von ${to}`,
          exile: `ins Exil (${to})`,
          hand: `auf die Hand von ${to}`,
          library: `${entry.at === 'bottom' ? 'unter' : 'oben auf'} die Bibliothek von ${to}`,
          command: `in die Commandzone von ${to}`
        }[entry.zone]
        return `${from} legt ${card} ${where}`
      }
      if (entry.fromZone === 'graveyard' || entry.fromZone === 'exile') {
        return `${to} holt ${card} ${entry.fromZone === 'graveyard' ? 'aus dem Friedhof' : 'aus dem Exil'} von ${from} auf das eigene Spielfeld`
      }
      if (entry.by === entry.to) {
        return entry.card?.owner === entry.to ? `${to} holt sich ${card} von ${from} zurück` : `${to} übernimmt die Kontrolle über ${card} von ${from}`
      }
      return entry.card?.owner === entry.to ? `${from} gibt ${card} an ${to} zurück` : `${from} gibt ${to} die Kontrolle über ${card}`
    }
    default: return null
  }
}

import { identityById, ROLE_LABEL } from '../../lib/table/treachery'

export default function GameLog({ log, seats }) {
  const nameOf = (playerId) => seats.find(seat => seat.playerId === playerId)?.name || 'Jemand'
  const commanderOf = (playerId) => {
    const seat = seats.find(s => s.playerId === playerId)
    return seat?.deck?.commander ? `${seat.deck.commander} (${seat.name})` : nameOf(playerId)
  }
  const lines = group(log).reverse().slice(0, 80)

  return (
    <aside className="flex flex-col min-h-0" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
      <h3 className="px-3 py-2 text-sm font-semibold flex-shrink-0" style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-text)' }}>Spielverlauf</h3>
      {lines.length === 0 ? (
        <p className="px-3 py-3 text-sm" style={{ color: 'var(--color-text-muted)' }}>Noch nichts passiert. Viel Spaß!</p>
      ) : (
        <ol className="overflow-y-auto px-3 py-2 space-y-1.5 text-sm leading-snug">
          {lines.map(entry => {
            const text = describe(entry, nameOf, commanderOf)
            if (!text) return null
            return (
              <li key={entry.id} className="flex gap-2">
                <span className="tabular-nums text-xs pt-0.5 flex-shrink-0" style={{ color: 'var(--color-text-muted)' }}>
                  {new Date(entry.ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span style={{ color: 'var(--color-text-secondary)' }}>{text}</span>
              </li>
            )
          })}
        </ol>
      )}
    </aside>
  )
}
