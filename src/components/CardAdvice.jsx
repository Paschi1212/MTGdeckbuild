import { useState } from 'react'
import CardImage from './CardImage'
import { CardZoomModal } from './CardTile'
import { formatEuro } from '../lib/format'

/** Cards the analysis talks about, each with its reason in full. `noteOf(card)`: a line on where it is. */
export default function CardAdvice({ title, hint, cards, noteOf }) {
  const [zoomed, setZoomed] = useState(null)
  if (!cards?.length) return null
  return (
    <section className="page-part">
      <h2>{title} <span className="count">{cards.length}</span></h2>
      {hint && <p>{hint}</p>}
      <ul className="advice">
        {cards.map(card => {
          const note = noteOf?.(card)
          const price = card.eur != null ? formatEuro(card.eur) : card.estimatedCost
          return (
            <li key={card.name}>
              <button type="button" onClick={() => setZoomed(card)} aria-label={`${card.name} groß ansehen`}>
                {card.image ? <CardImage name={card.name} src={card.image} alt="" loading="lazy" /> : <span className="card-noimage">{card.name}</span>}
              </button>
              <div>
                <h3>{card.name}</h3>
                {card.reason && <p>{card.reason}</p>}
                {(price || note) && <p className="advice-note">{[price, note].filter(Boolean).join(', ')}</p>}
              </div>
            </li>
          )
        })}
      </ul>
      {zoomed && <CardZoomModal card={zoomed} onClose={() => setZoomed(null)} />}
    </section>
  )
}
