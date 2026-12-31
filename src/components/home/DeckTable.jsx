import { Link } from 'react-router-dom'
import { Stones } from '../LandStone'
import { artCrop } from '../../lib/table/decks'
import { deckLink, deckState, leaderLabel } from '../../lib/deckOverview'
import { formatCards, formatEuro } from '../../lib/format'
import { lights } from '../../lib/backdrop'

export const ROWS = 6

function DeckRow({ deck, leader, colors }) {
  const { to, state: linkState } = deckLink(deck)
  const state = deckState(deck)
  const art = artCrop(leader?.image)
  const note = [deck.kind === 'draft' && 'Entwurf', leaderLabel(deck)].filter(Boolean).join(', ')
  return (
    <li>
      <Link className="deck-row" to={to} state={linkState} {...lights(colors, art)}>
        <span className="deck-art">{art && <img src={art} alt="" loading="lazy" />}</span>
        <span className="deck-name">
          <strong>{deck.name}</strong>
          <span>{note}</span>
        </span>
        <Stones colors={colors} slots />
        <span className="deck-count">{formatCards(deck.size)}</span>
        <span className={`deck-state ${state.open ? 'is-open' : ''}`}>{state.text}</span>
        <span className="deck-value" title={deck.kind === 'deck' ? 'Summe deiner Kaufpreise aus ManaBox' : 'Summe der Kartenpreise'}>{formatEuro(deck.value)}</span>
      </Link>
    </li>
  )
}

export default function DeckTable({ decks, leaderOf, colorsOf, hasCollection, onlyOne }) {
  const shown = decks.slice(0, ROWS)
  const more = decks.length - shown.length
  return (
    <section className="panel" aria-labelledby="decks-title">
      <div className="panel-head">
        <h2 id="decks-title">{onlyOne ? 'Weitere Decks' : 'Meine Decks'}</h2>
        <Link className="text-link" to="/decks" state={{ import: true }}>Deck importieren</Link>
      </div>
      {shown.length ? (
        <ul className="deck-list">
          {shown.map(deck => <DeckRow key={deck.key} deck={deck} leader={leaderOf(deck)} colors={colorsOf(deck)} />)}
        </ul>
      ) : (
        <p className="panel-empty">
          {onlyOne
            ? 'Hier stehen deine weiteren Decks und Entwürfe, sobald es sie gibt.'
            : hasCollection
              ? 'In deiner Sammlung ist noch kein Deck. Decks aus ManaBox erscheinen hier, sobald sie dort als „Deck“ angelegt sind.'
              : 'Hier stehen deine Decks, sobald du deine Sammlung eingelesen oder ein Deck begonnen hast.'}
        </p>
      )}
      {more > 0 && <p className="panel-foot"><Link className="text-link" to="/decks">Alle Decks ansehen ({more} weitere)</Link></p>}
    </section>
  )
}
