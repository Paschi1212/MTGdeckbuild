import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useOpenLobbies } from '../../lib/table/lobby'
import { firstName } from '../../lib/table/players'
import { listGameRecords } from '../../lib/table/game'
import { openSoloTable } from '../../lib/table/solo'

const when = (time) => new Date(time).toLocaleString('de-DE', { weekday: 'long', hour: '2-digit', minute: '2-digit' })
const RESUME_DAYS = 7

// Loaded after the page (the live connection is a big library): who is waiting in a lobby right
// now, the last game to go on with, and the current deck alone on the table.
export default function PlayJob({ user, deck }) {
  const me = useMemo(() => ({ playerId: user.playerId, name: firstName(user.name) }), [user])
  const { lobbies: all, status } = useOpenLobbies(me)
  const lobbies = all.filter(lobby => lobby.kind !== 'draft' && (lobby.players || []).length < lobby.maxPlayers)
  const last = useMemo(() => {
    const newest = listGameRecords()[0]
    return newest && Date.now() - (newest.record.savedAt || 0) < RESUME_DAYS * 86400000 ? newest : null
  }, [])
  const text = lobbies.length
    ? null
    : status === 'SUBSCRIBED' ? 'Gerade ist keine Lobby offen.' : status === 'connecting' ? 'Suche offene Lobbys …' : 'Offene Lobbys sind gerade nicht erreichbar.'
  return (
    <>
      {text
        ? <p>{text}</p>
        : (
          <ul className="lobbies">
            {lobbies.slice(0, 3).map(lobby => (
              <li key={lobby.id}>
                <Link className="text-link" to={`/spieltisch/${lobby.id}`}>{lobby.name}</Link>
                <span>{(lobby.players || []).length} von {lobby.maxPlayers}</span>
              </li>
            ))}
          </ul>
        )}
      <div className="pair">
        <Link className="btn-secondary" to="/spieltisch">Mit Freunden</Link>
        <button
          type="button"
          className="btn-secondary"
          disabled={!deck?.cards.length}
          title={deck ? `${deck.name} allein am Tisch testen (öffnet einen neuen Tab)` : 'Dafür brauchst du ein Deck'}
          onClick={() => openSoloTable({ label: deck.name, commander: deck.commander, cards: deck.cards.filter(card => card.name !== deck.commander) })}
        >
          Allein testen
        </button>
      </div>
      {last && <p className="job-foot"><Link className="text-link" to={`/spieltisch/${last.id}`}>Letzte Partie fortsetzen</Link> <span>{when(last.record.savedAt)}</span></p>}
    </>
  )
}
