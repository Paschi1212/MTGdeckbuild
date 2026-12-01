const MODES = [
  { key: 'standard', label: 'Standard', hint: 'Alles von Hand wie am echten Tisch' },
  { key: 'arena', label: 'Arena', hint: 'Kampf mit Angreifern und Blockern, Antwortfenster für Zauber' },
  { key: 'treachery', label: 'Treachery', hint: 'Geheime Identitäten: Leader, Guardians, Assassinen, Verräter' }
]

/**
 * The game mode for everyone at the table. `treachery`: 'ok' (selectable), 'locked' (it's on and
 * the game runs) or the reason it can't be chosen; `locked`: no switching at all (Treachery running).
 */
export default function ModePicker({ mode, onChange, treachery, locked }) {
  return (
    <div role="radiogroup" aria-label="Spielmodus" className="inline-flex min-h-[44px]" style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
      {MODES.map(({ key, label, hint }, index) => {
        const selected = mode === key
        const blocked = locked ? !selected : key === 'treachery' && treachery !== 'ok' && treachery !== 'locked'
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={blocked || selected}
            onClick={() => onChange(key)}
            title={blocked && key === 'treachery' && typeof treachery === 'string' && treachery !== 'ok' && treachery !== 'locked' ? treachery : locked && !selected ? 'Treachery läuft – der Modus bleibt bis zum Ende' : hint}
            className="text-sm px-3 font-semibold"
            style={{
              borderLeft: index ? '1px solid var(--color-border)' : 'none',
              background: selected ? 'var(--color-text)' : 'transparent',
              color: selected ? 'var(--color-surface)' : blocked ? 'var(--color-text-muted)' : 'var(--color-text-secondary)',
              opacity: blocked ? 0.55 : 1,
              cursor: selected ? 'default' : blocked ? 'not-allowed' : 'pointer'
            }}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}
