import Segmented from '../Segmented'

// The game mode, chosen before the game: when opening a lobby (the host can still change it in
// the lobby). At the table it only shows.

export const GAME_MODES = [
  { key: 'standard', label: 'Standard', hint: 'Alles von Hand wie am echten Tisch.' },
  { key: 'treachery', label: 'Treachery', hint: 'Geheime Identitäten: Leader, Guardians, Assassinen, Verräter. 4 bis 8 Spieler.' }
]
// 'arena' can't be chosen any more (that's what MTG Commander Arena is for); running games keep it.
export const modeLabel = (mode) => (mode === 'arena' ? 'Arena' : null) || GAME_MODES.find(m => m.key === mode)?.label || 'Standard'

/** Which mode is played, with the hint of the chosen one below. */
export default function ModePicker({ value = 'standard', onChange, readOnly = false }) {
  const chosen = GAME_MODES.find(m => m.key === value) || GAME_MODES[0]
  return (
    <div>
      <Segmented label="Spielmodus" value={chosen.key} options={GAME_MODES.map(mode => [mode.key, mode.label, mode.hint])} onChange={onChange} disabled={readOnly} />
      <p className="setup-hint">{chosen.hint}</p>
    </div>
  )
}
