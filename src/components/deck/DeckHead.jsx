import { useMemo, useState } from 'react'
import ArchWindow from '../ArchWindow'
import CardEdges from '../CardEdges'
import { CardZoomModal } from '../CardTile'
import Icon from '../Icon'
import { COLORS, Stones } from '../LandStone'
import { artCrop } from '../../lib/table/decks'
import { colorParts, deckState } from '../../lib/deckOverview'
import { formatCards, formatEuro } from '../../lib/format'
import { identityOf } from '../../lib/guessCommander'

const manaValue = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

/** What the deck costs to play: the average mana value of everything that isn't a land. */
function averageManaValue(cards, infoOf) {
  let count = 0
  let sum = 0
  for (const card of cards) {
    const info = infoOf(card)
    if (!info || info.cmc == null || /Land/.test(String(info.typeLine || '').split('//')[0])) continue
    count += card.count
    sum += info.cmc * card.count
  }
  return count ? sum / count : null
}

/** The deck at a glance: who leads it, how far it is, what it is made of. */
export default function DeckHead({ name, commander, guessed, reading, leader, cards, toBuy, value, infoOf, ready, onConfirm, onSettings, onTest }) {
  const [zoomed, setZoomed] = useState(false)
  const size = cards.reduce((sum, card) => sum + card.count, 0)
  const parts = useMemo(() => colorParts(cards, infoOf), [cards, infoOf])
  const average = useMemo(() => averageManaValue(cards, infoOf), [cards, infoOf])
  const state = deckState({ size, toBuy })
  const colors = leader ? COLORS.filter(color => identityOf(leader).includes(color)).join('') : null
  return (
    <section className="current deck-head" aria-labelledby="deck-name">
      <ArchWindow art={artCrop(leader?.image)} label={leader ? `${commander} groß ansehen` : 'Kein Commander'} onClick={leader ? () => setZoomed(true) : undefined} />
      <div className="current-body">
        <div className="current-title">
          <h1 id="deck-name" className={name.length > 22 ? 'is-long' : undefined}>{name}</h1>
          <p className="current-who">
            {colors != null && <Stones colors={colors} />}
            {guessed && commander ? (
              <span className="head-guess">
                <span>vermutlich {commander}</span>
                <button type="button" className="text-link" onClick={onConfirm}>Stimmt</button>
                <button type="button" className="text-link" onClick={onSettings}>Anderer</button>
              </span>
            ) : commander ? <span>{commander}</span>
              : reading ? <span>Lese Karten …</span>
                : <button type="button" className="text-link" onClick={onSettings}>Commander festlegen</button>}
            <span className={state.open ? 'is-open' : ''}>{state.text}</span>
          </p>
        </div>
        {size > 0 && <CardEdges parts={parts} size={size} ready={ready} />}
        <p className="head-figures">
          <span>{formatCards(size)}</span>
          <span>{formatEuro(value)}</span>
          {average != null && <span title="Durchschnitt aller Karten außer Ländern">Manawert im Schnitt {manaValue.format(average)}</span>}
        </p>
        <div className="acts">
          <button type="button" className="btn-secondary" onClick={onTest} disabled={!size}>Allein testen</button>
          <button type="button" className="btn-secondary" onClick={onSettings}><Icon name="settings" size={18} />Einstellungen</button>
        </div>
      </div>
      {zoomed && <CardZoomModal card={{ name: commander, image: leader.image, eur: leader.eur }} onClose={() => setZoomed(false)} />}
    </section>
  )
}
