import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { loadCollection } from '../lib/collection'
import { loadDraftDecks } from '../lib/draftDecks'
import { listDecks } from '../lib/deckOverview'
import { guessCommander, identityOf } from '../lib/guessCommander'
import { lightBase, lightHover } from '../lib/scenery'
import { firstName } from '../lib/table/players'
import { useCardInfo } from '../hooks/useCardInfo'
import { COLORS } from '../components/LandStone'
import CurrentDeck from '../components/home/CurrentDeck'
import DeckTable, { ROWS } from '../components/home/DeckTable'
import Jobs from '../components/home/Jobs'
import CollectionDrop from '../components/home/CollectionDrop'
import CollectionPanel from '../components/home/CollectionPanel'

function LoginGate() {
  return (
    <section className="welcome">
      <h1>MTG Deck Builder</h1>
      <p>Bau Commander-Decks aus den Karten, die du wirklich besitzt, und spiel sie mit Freunden am Tisch.</p>
      <div className="acts">
        <button type="button" className="btn-primary" onClick={() => { window.location.href = '/.netlify/functions/google-auth?action=login' }}>Mit Google anmelden</button>
      </div>
      <p className="welcome-note"><Link className="text-link" to="/privacy">Datenschutzerklärung</Link></p>
    </section>
  )
}

function FirstRun({ user, onSaved }) {
  const name = user.name && firstName(user.name)
  return (
    <section className="welcome">
      <h1>{name ? `Willkommen, ${name}` : 'Willkommen'}</h1>
      <p>Lies deine Sammlung ein, dann weiß jeder Vorschlag, was du schon besitzt und wo es liegt. In ManaBox: Sammlung, Exportieren, CSV.</p>
      <div className="acts">
        <CollectionDrop primary onSaved={onSaved} />
        <Link className="btn-secondary" to="/select-commander">Ohne Sammlung beginnen</Link>
      </div>
    </section>
  )
}

function Workbench({ user }) {
  const navigate = useNavigate()
  const [collection, setCollection] = useState(loadCollection)
  const [drafts] = useState(loadDraftDecks)
  const listed = useMemo(() => listDecks(collection, drafts), [collection, drafts])
  const commanders = useMemo(() => [...new Set(listed.map(deck => deck.commander).filter(Boolean))].map(name => ({ name })), [listed])
  const { infoOf, ready } = useCardInfo(commanders)

  // Decks nobody has named a commander for: the likely one, read from the cards of the decks
  // on this page, so the row shows its art and colours — marked as a guess.
  const unnamed = useMemo(() => listed.slice(0, ROWS + 1).filter(deck => !deck.commander).flatMap(deck => deck.cards), [listed])
  const cards = useCardInfo(unnamed)
  const decks = useMemo(() => (cards.ready
    ? listed.map((deck, i) => {
      const guess = !deck.commander && i <= ROWS && guessCommander(deck.cards, cards.infoOf, deck.name)
      return guess ? { ...deck, commander: guess, guessed: true, leader: cards.infoOf(deck.cards.find(card => card.name === guess)) } : deck
    })
    : listed.map((deck, i) => (!deck.commander && i <= ROWS ? { ...deck, reading: true } : deck))), [listed, cards.ready, cards.infoOf])
  const [current, ...others] = decks

  const leaderOf = (deck) => deck.leader || (deck.commander ? infoOf({ name: deck.commander }) : null)
  // The colour identity of a deck, "WBR" — null while it isn't known.
  const colorsOf = (deck) => {
    const leader = deck && leaderOf(deck)
    return leader ? COLORS.filter(color => identityOf(leader).includes(color)).join('') : null
  }
  const colors = colorsOf(current)
  useEffect(() => {
    lightBase(colors || '')
    return () => { lightBase(''); lightHover(null) }
  }, [colors])

  return (
    <>
      {current
        ? <CurrentDeck key={current.key} deck={current} leader={leaderOf(current)} colors={colors} />
        : <FirstRun user={user} onSaved={(saved) => { setCollection(loadCollection()); if (!saved.decks.length) navigate('/select-commander') }} />}
      <div className="board" aria-busy={!ready}>
        <DeckTable decks={others} leaderOf={leaderOf} colorsOf={colorsOf} hasCollection={Boolean(collection)} onlyOne={Boolean(current)} />
        <Jobs user={user} deck={current} hasCollection={Boolean(collection)} />
      </div>
      {collection && <CollectionPanel collection={collection} />}
    </>
  )
}

export default function HomePage({ user }) {
  return user ? <Workbench user={user} /> : <LoginGate />
}
