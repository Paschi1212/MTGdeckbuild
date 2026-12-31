import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import CommanderSearchInput from '../CommanderSearchInput'
import { COLORS, COLOR_NAMES, StoneButton } from '../LandStone'
import CollectionDrop from './CollectionDrop'
import { lightHover, lights } from '../../lib/backdrop'
const PlayJob = lazy(() => import('./PlayJob'))

function NewDeck() {
  const navigate = useNavigate()
  const [commander, setCommander] = useState('')
  const [picked, setPicked] = useState([])
  const begin = (name) => {
    sessionStorage.setItem('selectedCommander', name)
    navigate('/strategy', { state: { commander: name } })
  }
  const toggle = (color) => {
    const next = COLORS.filter(entry => (entry === color ? !picked.includes(entry) : picked.includes(entry)))
    setPicked(next)
    lightHover({ colors: next.join('') || color })
  }
  const chosen = picked.map(color => COLOR_NAMES[color]).join(', ')
  return (
    <section className="job" aria-labelledby="job-new">
      <h2 id="job-new">Neues Deck</h2>
      <CommanderSearchInput value={commander} onChange={setCommander} onPick={begin} placeholder="Commander, z. B. Atraxa" label="Commander für ein neues Deck" className="w-full" />
      <div className="pick">
        <div className="stones" role="group" aria-label="Commander nach Farben suchen">
          {COLORS.map(color => (
            <StoneButton key={color} color={color} pressed={picked.includes(color)} onClick={() => toggle(color)} {...lights([color, ...picked].join(''))} />
          ))}
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={!picked.length}
          title={picked.length ? `Commander suchen in ${chosen}` : undefined}
          onClick={() => navigate('/select-commander', { state: { step: 'questionnaire', colors: picked } })}
        >
          {picked.length ? 'Weiter' : 'Farben wählen'}
        </button>
      </div>
      <p className="job-foot"><Link className="text-link" to="/select-commander">Alle Wege zu einem neuen Deck</Link></p>
    </section>
  )
}

/** The three other things a player comes for, next to the decks. */
export default function Jobs({ user, deck, hasCollection }) {
  const navigate = useNavigate()
  return (
    <div className="panel jobs">
      <NewDeck />
      {hasCollection && (
        <section className="job" aria-labelledby="job-cards">
          <h2 id="job-cards">Neue Karten prüfen</h2>
          <p>Sieh, welche Karte welches Deck besser macht.</p>
          <CollectionDrop onSaved={() => navigate('/karten-pruefen')} />
          <p className="job-foot"><Link className="text-link" to="/karten-pruefen">Zuletzt erfasste Karten prüfen</Link></p>
        </section>
      )}
      <section className="job" aria-labelledby="job-play">
        <h2 id="job-play">Spielen</h2>
        {user.playerId ? (
          <Suspense fallback={<div className="play-waiting"><p>Suche offene Lobbys …</p></div>}><PlayJob user={user} deck={deck} /></Suspense>
        ) : (
          <p>Melde dich einmal ab und wieder an, dann kannst du mit Freunden spielen.</p>
        )}
      </section>
    </div>
  )
}
