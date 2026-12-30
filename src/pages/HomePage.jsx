import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { loadCollection } from '../lib/collection'
import { loadDraftDecks } from '../lib/draftDecks'
import { listDecks } from '../lib/deckOverview'
import { lightBase, lightHover } from '../lib/scenery'
import { firstName } from '../lib/table/players'
import { useDeckCovers } from '../hooks/useDeckCovers'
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
  const { decks, leaderOf, colorsOf, ready } = useDeckCovers(listed, ROWS + 1)
  const [current, ...others] = decks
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
