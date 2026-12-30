import { useState } from 'react'
import { DECK_SIZE } from '../lib/deckOverview'

const HEIGHTS = [3, 1, 4, 2, 5, 2, 3] // sleeves never line up perfectly

/** The deck seen from the side: one strip per card, by colour; free places stay open. */
export default function CardEdges({ parts, size, ready }) {
  const [shown, setShown] = useState(null)
  const missing = Math.max(0, DECK_SIZE - size)
  const all = missing ? [...parts, { id: 'free', label: missing === 1 ? 'Platz frei' : 'Plätze frei', count: missing }] : parts
  let n = 0
  return (
    <div className="edges-block">
      <div
        className={`edges ${shown ? 'is-sorted' : ''}`}
        role="img"
        aria-label={`${size} von ${DECK_SIZE} Karten${ready ? `: ${all.map(part => `${part.count} ${part.label}`).join(', ')}` : ''}`}
      >
        {all.flatMap(part => Array.from({ length: part.count }, (_, i) => (
          <span
            key={`${part.id}${i}`}
            className={`${part.id === 'free' ? 'is-free' : ''} ${shown === part.id ? 'is-shown' : ''}`}
            style={{ '--c': `var(--land-${part.id})`, '--h': HEIGHTS[(n++ * 5) % 7] }}
          />
        )))}
      </div>
      <ul className="edges-legend">
        {ready
          ? all.map(part => (
            <li key={part.id} className={part.id === 'free' ? 'is-free' : ''} style={{ '--c': `var(--land-${part.id})` }} onPointerEnter={() => setShown(part.id)} onPointerLeave={() => setShown(null)}>
              {part.count} {part.label}
            </li>
          ))
          : <li className="is-free">Lese die Farben von {size} Karten …</li>}
      </ul>
    </div>
  )
}
