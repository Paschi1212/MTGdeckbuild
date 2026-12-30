import { Link } from 'react-router-dom'
import Icon from './Icon'

/**
 * The commander under a deck's name. Nobody named one: the likely one with "Stimmt", and every
 * other card of the deck that could lead it — settled right here instead of on another page.
 * `deck` comes from useDeckLeaders.
 */
export default function DeckLeader({ deck, onChoose }) {
  if (deck.reading) return <span className="leader">Lese Karten …</span>
  if (deck.commander && !deck.guessed) return <span className="leader">{deck.commander}</span>
  if (!deck.guessed) {
    return (
      <span className="leader">
        Keine Karte darin kann Commander sein.
        {deck.source === 'manabox' && <> <Link to={`/decks/${encodeURIComponent(deck.label)}`} className="underline underline-offset-2">Deck ansehen</Link></>}
      </span>
    )
  }
  return (
    <span className="leader leader-guess">
      {deck.leaders.length > 1 ? (
        <select value={deck.commander} onChange={(event) => onChoose(deck.key, event.target.value)} aria-label={`Commander von ${deck.label}`}>
          {[...new Set([deck.commander, ...deck.leaders])].map(name => <option key={name} value={name}>{name === deck.commander ? `vermutlich ${name}` : name}</option>)}
        </select>
      ) : <span>vermutlich {deck.commander}</span>}
      <button type="button" onClick={() => onChoose(deck.key, deck.commander)} aria-label={`${deck.commander} als Commander von ${deck.label} merken`}>
        <Icon name="check" size={15} />Stimmt
      </button>
    </span>
  )
}
