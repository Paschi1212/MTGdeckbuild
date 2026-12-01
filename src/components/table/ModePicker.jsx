// The game mode, chosen before the game: when opening a lobby (the host can still change it in
// the lobby) or a practice table. At the table it only shows (ModeBadge).

export const GAME_MODES = [
  { key: 'standard', label: 'Standard', hint: 'Alles von Hand wie am echten Tisch.' },
  { key: 'arena', label: 'Arena', hint: 'Kampf mit Angreifern und Blockern, Antwortfenster für Zauber.' },
  { key: 'treachery', label: 'Treachery', hint: 'Geheime Identitäten: Leader, Guardians, Assassinen, Verräter. 4 bis 8 Spieler.' }
]
export const modeLabel = (mode) => GAME_MODES.find(m => m.key === mode)?.label || 'Standard'

/**
 * Segmented choice with the hint of the chosen mode below. `disabled`: { [mode]: reason } for
 * modes that can't be chosen here (shown as tooltip, greyed out).
 */
export default function ModePicker({ value = 'standard', onChange, disabled = {}, readOnly = false }) {
  const chosen = GAME_MODES.find(m => m.key === value) || GAME_MODES[0]
  return (
    <div>
      <div role="radiogroup" aria-label="Spielmodus" className="flex gap-2">
        {GAME_MODES.map(mode => {
          const selected = mode.key === chosen.key
          const reason = disabled[mode.key]
          return (
            <button
              key={mode.key}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={Boolean(reason) || readOnly}
              onClick={() => onChange?.(mode.key)}
              title={reason || mode.hint}
              className="flex-1 min-h-[40px] text-sm font-semibold"
              style={{
                background: selected ? 'var(--color-accent)' : 'var(--color-surface)',
                color: selected ? 'var(--color-bg)' : 'var(--color-text)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                opacity: reason && !selected ? 0.45 : 1,
                cursor: reason || readOnly ? (selected ? 'default' : 'not-allowed') : 'pointer'
              }}
            >
              {mode.label}
            </button>
          )
        })}
      </div>
      <p className="text-xs mt-1.5 m-0 leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>{chosen.hint}</p>
    </div>
  )
}

/** At the table: which mode this game is played in. */
export function ModeBadge({ mode }) {
  return (
    <span className="inline-flex items-center text-sm px-3 min-h-[44px] font-semibold" title="Spielmodus – vor dem Start gewählt" style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text-secondary)' }}>
      {modeLabel(mode)}
    </span>
  )
}
