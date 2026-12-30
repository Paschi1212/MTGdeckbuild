import CardImage from './CardImage'
import Icon from './Icon'
import { useDialog } from '../hooks/useDialog'

// "Folgefenster" for a commander search — a grid with real card images, so picking between
// several versions of the same character (e.g. multiple commander-eligible Vraska
// planeswalkers) doesn't come down to guessing from bare names alone.
export default function CommanderSearchResultsModal({ query, results, onSelect, onClose }) {
  const box = useDialog(onClose)
  return (
    <div className="dialog-back" onClick={onClose}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="commander-results" tabIndex={-1} className="dialog panel is-wide" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <h2 id="commander-results">{results.length ? `${results.length} Commander zu „${query}“` : `Kein Commander zu „${query}“`}</h2>
          <button type="button" onClick={onClose} className="tool" aria-label="Schließen"><Icon name="close" size={20} /></button>
        </div>
        {results.length === 0 ? (
          <p>Prüf die Schreibweise. Gesucht wird nach dem englischen Kartennamen.</p>
        ) : (
          <ul className="card-picks">
            {results.map(card => (
              <li key={card.name}>
                <button type="button" onClick={() => onSelect(card.name)}>
                  {card.image ? <CardImage name={card.name} src={card.image} alt="" loading="lazy" /> : <span className="card-noimage">{card.name}</span>}
                  <span>{card.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
