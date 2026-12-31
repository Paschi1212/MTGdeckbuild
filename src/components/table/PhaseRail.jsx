import { TURN_STEPS, stepLabel } from '../../lib/table/game'
import { artCrop } from '../../lib/table/decks'
import ManualStepsToggle from './ManualStepsToggle'

// The turn at a glance, along the left edge of the table: whose turn, which round, every step
// of the turn with a gold marker that moves on to the next step. The active player can click a
// step to jump there and has "Weiter" / "Zug abgeben" at the foot; every player at the table
// chooses at the bottom whether their turns run on by themselves up to main phase 1.
// `steps`: this turn's steps (with additional combat / main phases); `extraTurn`: this is an extra turn.
// `start`: { label, onClick, primary } while the game is being set up. `place`: what stands before the
// round ("Probetisch"), `order`: the button for the turn order, `notes`: what else matters right now.
export default function PhaseRail({ setup, start, place, round, order, notes = [], activeSeat, isYou = false, step, steps, extraTurn = false, canControl, onJump, advanceLabel, onAdvance, onPass, manual, onToggleManual }) {
  const list = (steps?.length ? steps : TURN_STEPS.map(s => s.key)).map(key => ({ key, label: stepLabel(steps, key) }))
  const current = Math.max(0, list.findIndex(s => s.key === step))
  // Additional phases make the list longer, never the table: the rows move closer together.
  const ROW = list.length > 11 ? 24 : list.length > 8 || window.innerHeight < 760 ? 30 : 38
  const art = artCrop(activeSeat?.deck?.commanderImage)

  return (
    <nav
      aria-label="Zugablauf"
      className="flex flex-col flex-1 min-h-0"
      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}
    >
      {/* Whose turn: their commander, always dark behind white text */}
      <div className="relative px-3 py-2.5 flex-shrink-0" style={{ background: '#1d1f24', color: '#fff', borderRadius: 'var(--radius-md) var(--radius-md) 0 0' }}>
        {art && <img src={art} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ opacity: 0.35, borderRadius: 'inherit' }} />}
        <div className="absolute right-1 top-1 z-10">{order}</div>
        <div className="relative">
          <div className="text-xs pr-3.5" style={{ color: 'rgba(255,255,255,0.78)' }}>{place}{setup ? 'Vorbereitung' : <>Runde&nbsp;<span className="tabular-nums">{round}</span></>}</div>
          <div className="text-sm font-bold leading-tight break-words">{setup ? 'Starthände prüfen' : isYou ? 'Du bist am Zug' : `${activeSeat?.name || '–'} ist am Zug`}</div>
          {extraTurn && !setup && <div className="text-xs mt-0.5" style={{ color: '#f2cc60' }}>Extra-Zug</div>}
          {notes.map(note => <div key={note} className="text-xs leading-snug mt-0.5" style={{ color: '#f2cc60' }}>{note}</div>)}
        </div>
      </div>

      {setup ? (
        <p className="px-3 py-3 m-0 flex-1 text-xs leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>
          Die Phasen beginnen, sobald das Spiel gestartet ist.
        </p>
      ) : (
        <ol className="relative py-2 flex-1 min-h-0 overflow-y-auto">
          {/* The marker that moves on — the "jump" you see when the next step starts */}
          <span
            aria-hidden="true"
            className="absolute left-1.5 right-1.5 phase-rail-marker"
            style={{
              top: 8,
              height: ROW,
              transform: `translateY(${current * ROW}px)`,
              background: 'var(--gold)',
              borderRadius: 'var(--radius-sm)'
            }}
          />
          {list.map((s, index) => {
            const isCurrent = index === current
            const done = index < current
            return (
              <li key={s.key} className="relative" style={{ height: ROW }}>
                <button
                  type="button"
                  onClick={canControl && !isCurrent ? () => onJump(s.key) : undefined}
                  disabled={!canControl || isCurrent}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="w-full h-full flex items-center gap-2 px-3 text-left text-sm"
                  style={{
                    color: isCurrent ? 'var(--on-gold)' : done ? 'var(--color-text-muted)' : 'var(--color-text)',
                    fontWeight: isCurrent ? 700 : 500,
                    cursor: canControl && !isCurrent ? 'pointer' : 'default'
                  }}
                  title={canControl && !isCurrent ? `Zu „${s.label}“ springen` : s.label}
                >
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ background: isCurrent ? 'var(--on-gold)' : done ? 'var(--color-text-muted)' : 'transparent', border: `1.5px solid ${isCurrent ? 'var(--on-gold)' : 'var(--color-text-muted)'}` }}
                  />
                  <span className="truncate">{s.label}</span>
                </button>
              </li>
            )
          })}
        </ol>
      )}

      {onToggleManual && !setup && (
        <div className="px-3 py-1.5" style={{ borderTop: '1px solid var(--color-border)' }}>
          <ManualStepsToggle manual={manual} onToggle={onToggleManual} className="w-full" />
        </div>
      )}

      {setup && start && (
        <div className="p-2" style={{ borderTop: '1px solid var(--color-border)' }}>
          <button type="button" onClick={start.onClick} className={`${start.primary ? 'btn-primary' : 'btn-secondary'} w-full text-sm min-h-[52px] px-2 leading-tight`} title={start.title}>{start.label}</button>
        </div>
      )}
      {!setup && canControl && (
        <div className="flex flex-col gap-2 p-2" style={{ borderTop: '1px solid var(--color-border)' }}>
          {onPass && <button type="button" onClick={onPass} className="btn-secondary text-xs min-h-[36px] px-2">Zug abgeben</button>}
          <button type="button" onClick={onAdvance} className="btn-primary text-sm min-h-[52px] px-2 leading-tight" title="Auch mit der Leertaste">{advanceLabel}</button>
        </div>
      )}
    </nav>
  )
}
