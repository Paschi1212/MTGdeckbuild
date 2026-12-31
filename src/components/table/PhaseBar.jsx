import { TURN_STEPS, stepLabel } from '../../lib/table/game'
import ManualStepsToggle from './ManualStepsToggle'

// The steps of the current turn as a row; the current one stands out. The active player can
// jump to a step by clicking it (e.g. straight to combat); everyone else just sees where the turn is.
// Next to it each player's "An jeder Phase halten" switch (on tablet and phone; the rail has it on desktop).
// `steps`: this turn's steps (with additional combat / main phases).
export default function PhaseBar({ step, steps, canControl, onJump, manual, onToggleManual }) {
  const list = (steps?.length ? steps : TURN_STEPS.map(s => s.key)).map(key => ({ key, label: stepLabel(steps, key) }))
  const current = list.findIndex(s => s.key === step)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <ol className="flex flex-wrap items-center gap-1" aria-label="Phasen des Zugs">
        {list.map((s, index) => {
          const isCurrent = index === current
          const done = index < current
          return (
            <li key={s.key}>
              <button
                type="button"
                onClick={canControl && !isCurrent ? () => onJump(s.key) : undefined}
                disabled={!canControl}
                aria-current={isCurrent ? 'step' : undefined}
                className="px-2 min-h-[30px] text-xs whitespace-nowrap"
                style={{
                  background: isCurrent ? 'var(--gold)' : 'transparent',
                  color: isCurrent ? 'var(--on-gold)' : done ? 'var(--color-text-muted)' : 'var(--color-text-secondary)',
                  fontWeight: isCurrent ? 700 : 500,
                  border: `1px solid ${isCurrent ? 'var(--gold)' : 'var(--color-border)'}`,
                  borderRadius: 'var(--radius-sm)',
                  cursor: canControl && !isCurrent ? 'pointer' : 'default'
                }}
                title={canControl && !isCurrent ? `Zu „${s.label}“ springen` : s.label}
              >
                {s.label}
              </button>
            </li>
          )
        })}
      </ol>
      {onToggleManual && <ManualStepsToggle manual={manual} onToggle={onToggleManual} />}
    </div>
  )
}
