import { useMemo, useState } from 'react'
import CardImage from '../CardImage'
import { CardZoomModal } from '../CardTile'
import { classifyType } from '../../lib/cardType'
import { formatEuro } from '../../lib/format'

const GROUPS = [
  ['Creature', 'Kreaturen'], ['Planeswalker', 'Planeswalker'], ['Battle', 'Schlachten'], ['Artifact', 'Artefakte'],
  ['Enchantment', 'Verzauberungen'], ['Instant', 'Spontanzauber'], ['Sorcery', 'Hexereien'], ['Land', 'Länder'], ['Sonstige', 'Noch nicht erkannt']
]

/** The deck's cards as pictures, by card type, cheap to expensive in mana. */
export default function DeckCards({ cards, infoOf, ready }) {
  const [zoomed, setZoomed] = useState(null)
  const groups = useMemo(() => {
    const byType = {}
    for (const card of cards) {
      const info = infoOf(card)
      const type = classifyType(String(info?.typeLine || '').split('//')[0])
      ;(byType[type] ||= []).push({ ...card, info })
    }
    return GROUPS.filter(([type]) => byType[type]).map(([type, label]) => ({
      type,
      label: type === 'Sonstige' && !ready ? 'Lese Karten …' : label,
      count: byType[type].reduce((sum, card) => sum + card.count, 0),
      cards: byType[type].sort((a, b) => (a.info?.cmc ?? 0) - (b.info?.cmc ?? 0) || a.name.localeCompare(b.name))
    }))
  }, [cards, infoOf, ready])

  return (
    <div className="deck-cards" aria-busy={!ready}>
      {groups.map(group => (
        <section key={group.type}>
          <h2>{group.label} <span>{group.count}</span></h2>
          <ul>
            {group.cards.map((card, index) => (
              <li key={`${card.scryfallId || card.name}-${index}`}>
                <button type="button" className={`deck-card ${card.missing ? 'is-missing' : ''}`} onClick={() => setZoomed(card)} aria-label={`${card.count > 1 ? `${card.count} ` : ''}${card.name}${card.missing ? ', fehlt noch' : ''}`}>
                  {card.info?.image ? <CardImage name={card.name} src={card.info.image} alt="" loading="lazy" /> : <span>{card.name}</span>}
                  {card.count > 1 && <strong>{card.count}×</strong>}
                </button>
                <p>{card.missing ? <b>fehlt noch</b> : formatEuro(card.price || card.info?.eur)}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {zoomed && <CardZoomModal card={{ name: zoomed.name, image: zoomed.info?.image, eur: zoomed.price || zoomed.info?.eur }} onClose={() => setZoomed(null)} />}
    </div>
  )
}
