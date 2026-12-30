import { useState } from 'react'
import CommanderAutocompleteInput from '../CommanderAutocompleteInput'
import CommanderColors from '../CommanderColors'
import Icon from '../Icon'
import { useDialog } from '../../hooks/useDialog'
import { manaboxDeckId, setDeckLocked, useDeckLocks } from '../../lib/deckLocks'

const POWER_LEVELS = [
  ['Casual', 'Thema und Spaß vor Effizienz'],
  ['Semi-Casual', 'fokussiert, aber fair'],
  ['Semi-Competitive', 'stark, Tutoren und Combos erlaubt'],
  ['Competitive', 'cEDH-nah, maximale Effizienz']
]

/** Everything about a deck that is set once: commander, power level, who may play it. */
export default function DeckSettings({ deckName, commander, remembered, cardNames, powerLevel, onCommander, onPowerLevel, onBackToDraft, onClose }) {
  const box = useDialog(onClose)
  const [name, setName] = useState(commander)
  const locks = useDeckLocks()
  const id = manaboxDeckId(deckName)
  const locked = locks.has(id)
  const typed = name.trim()
  const save = () => { if (typed) onCommander(typed) }
  return (
    <div className="dialog-back" onClick={onClose}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="deck-settings" tabIndex={-1} className="panel dialog" onClick={(event) => event.stopPropagation()}>
        <div className="dialog-head">
          <h2 id="deck-settings">Einstellungen für {deckName}</h2>
          <button type="button" className="tool" onClick={onClose} aria-label="Einstellungen schließen"><Icon name="close" /></button>
        </div>

        <section className="setting">
          <h3>Commander</h3>
          <div className="setting-row">
            <div><CommanderAutocompleteInput value={name} onChange={setName} onSubmit={save} cardNames={cardNames} placeholder="z. B. Wrexial, the Risen Deep" label="Commander" className="text-input" /></div>
            <button type="button" className="btn-secondary" onClick={save} disabled={!typed || typed === remembered}>{typed && typed === remembered ? 'Gemerkt' : 'Merken'}</button>
          </div>
          <CommanderColors name={name} />
          {!remembered && commander && typed === commander && <p>Das ist eine Schätzung aus den Karten des Decks.</p>}
        </section>

        <fieldset className="setting">
          <legend>Power-Level</legend>
          <p>Bestimmt, welche Karten die Analyse als schwach bewertet.</p>
          {POWER_LEVELS.map(([level, hint]) => (
            <label key={level} className="choice">
              <input type="radio" name="power-level" checked={powerLevel === level} onChange={() => onPowerLevel(level)} />
              <span><strong>{level}</strong> {hint}</span>
            </label>
          ))}
        </fieldset>

        <section className="setting">
          <h3>Am Spieltisch</h3>
          <label className="choice">
            <input type="checkbox" checked={!locked} onChange={() => setDeckLocked(id, !locked)} />
            <span><strong>Mitspieler dürfen dieses Deck spielen</strong> Das gilt für alle, mit denen du schon an einem Tisch warst. Sie sehen nur die Deckliste, nicht deine Sammlung.</span>
          </label>
        </section>

        {onBackToDraft && (
          <section className="setting">
            <h3>Aus einem Entwurf übernommen</h3>
            <p>Dieses Deck gibt es nur hier, nicht in ManaBox. Exportierst du es im Editor als CSV für ManaBox und legst es dort mit gleichem Namen an, zählt die ManaBox-Version.</p>
            <button type="button" className="btn-secondary" onClick={onBackToDraft}>Wieder zum Entwurf machen</button>
          </section>
        )}
      </div>
    </div>
  )
}
