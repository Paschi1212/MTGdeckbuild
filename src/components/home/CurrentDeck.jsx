import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import ArchWindow from '../ArchWindow'
import CardEdges from '../CardEdges'
import Icon from '../Icon'
import { Stones } from '../LandStone'
import { artCrop } from '../../lib/table/decks'
import { analysisLink, colorParts, deckLink, deckState, leaderLabel } from '../../lib/deckOverview'
import { lights } from '../../lib/scenery'
import { useCardInfo } from '../../hooks/useCardInfo'

/** The deck the player worked on last: what it is, how far it is, and on with it. */
export default function CurrentDeck({ deck, leader, colors }) {
  const { infoOf, ready } = useCardInfo(deck.cards)
  const known = ready || deck.cards.every(card => infoOf(card))
  const parts = useMemo(() => colorParts(deck.cards, infoOf), [deck, infoOf])
  const state = deckState(deck)
  const open = deckLink(deck)
  const edit = deckLink(deck, { edit: true })
  const analyse = analysisLink(deck)
  return (
    <section className="current" aria-labelledby="current-name">
      <ArchWindow art={artCrop(leader?.image)} link={open} label={`${deck.name} öffnen`} />
      <div className="current-body">
        <div className="current-title">
          <h1 id="current-name" className={deck.name.length > 22 ? 'is-long' : undefined}>{deck.name}</h1>
          <p className="current-who">
            {colors != null && <Stones colors={colors} />}
            <span>{leaderLabel(deck)}</span>
            <span className={state.open ? 'is-open' : ''}>{state.text}</span>
          </p>
        </div>
        {deck.size > 0 && <CardEdges parts={parts} size={deck.size} ready={known} />}
        <div className="acts">
          <Link className="btn-primary" to={edit.to} state={edit.state} {...lights(colors || '')}>
            Weiterbauen<Icon name="arrow" size={18} />
          </Link>
          {deck.size > 0 && <Link className="btn-secondary" to={analyse.to} state={analyse.state}>Deck analysieren</Link>}
        </div>
      </div>
    </section>
  )
}
