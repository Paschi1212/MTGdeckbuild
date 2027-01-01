import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useOpenLobbies, rememberHosting, MAX_PLAYERS_CHOICES } from '../lib/table/lobby'
import { randomId } from '../lib/table/realtime'
import { firstName } from '../lib/table/players'
import { loadOwnDecks, fetchBorrowedDecks } from '../lib/table/decks'
import { listGameRecords, forgetGameRecord } from '../lib/table/game'
import PracticeSetup from '../components/table/PracticeSetup'
import DeckLocksPanel from '../components/table/DeckLocksPanel'
import ModePicker, { modeLabel } from '../components/table/ModePicker'
import Icon from '../components/Icon'
import Notice from '../components/Notice'
import Segmented from '../components/Segmented'

// "Spieltisch": open lobbies of everyone on the site, live — join one or open your own.
// Games kept in this browser (closed by accident, or to continue later): back with one click —
// the game picks up where it was, including what the others did meanwhile.
function RunningGames({ onOpen }) {
  const [games, setGames] = useState(() => listGameRecords().slice(0, 6))
  if (!games.length) return null
  const kind = (record) => (record.solo ? 'Live Tester' : record.practice ? 'Probetisch' : 'Partie')
  const when = (time) => (time ? new Date(time).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
  const forget = (id) => { forgetGameRecord(id); setGames(prev => prev.filter(game => game.id !== id)) }
  return (
    <section className="page-part is-first" aria-labelledby="games-title">
      <h2 id="games-title">Deine Partien</h2>
      <ul className="game-rows">
        {games.map(({ id, record }) => (
          <li key={id}>
            <span><strong>{record.seats.map(seat => seat.name).join(', ')}</strong> <span>{kind(record)}, zuletzt {when(record.savedAt)}</span></span>
            <button type="button" className="tool" onClick={() => forget(id)} aria-label="Aus dieser Liste entfernen" title="Aus dieser Liste entfernen"><Icon name="close" size={17} /></button>
            <button type="button" onClick={() => onOpen(id)} className="btn-secondary">Weiterspielen</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function TablePage({ user }) {
  const navigate = useNavigate()
  const me = useMemo(() => ({ playerId: user.playerId, name: firstName(user.name) }), [user])
  // Drafts have their own page (/draft) — here only game lobbies.
  const { lobbies: allLobbies, status } = useOpenLobbies(me)
  const lobbies = allLobbies.filter(lobby => lobby.kind !== 'draft')
  const [name, setName] = useState(`Runde von ${me.name}`)
  const [maxPlayers, setMaxPlayers] = useState(4)
  const [isPrivate, setIsPrivate] = useState(false)
  const [gameMode, setGameMode] = useState('standard')
  // Treachery is played with 4 to 8.
  const playerChoices = gameMode === 'treachery' ? [4, 5, 6, 7, 8] : MAX_PLAYERS_CHOICES
  const chooseMode = (mode) => {
    setGameMode(mode)
    if (mode === 'treachery') setMaxPlayers(n => Math.max(n, 4))
    else setMaxPlayers(n => Math.min(n, MAX_PLAYERS_CHOICES[MAX_PLAYERS_CHOICES.length - 1]))
  }
  const own = useMemo(() => loadOwnDecks(), [])
  // Friends' decks — playable at the practice table too.
  const [friendsDecks, setFriendsDecks] = useState([])
  const practiceDecks = useMemo(() => [...own.decks, ...friendsDecks], [own, friendsDecks])
  useEffect(() => { fetchBorrowedDecks().then(setFriendsDecks) }, [])

  const createLobby = (event) => {
    event.preventDefault()
    const lobbyId = randomId()
    rememberHosting(lobbyId, { name: name.trim() || `Runde von ${me.name}`, maxPlayers, private: isPrivate, gameMode, createdAt: Date.now() })
    navigate(`/spieltisch/${lobbyId}`)
  }

  const connection = status === 'SUBSCRIBED' ? null : status === 'connecting' ? 'Suche offene Lobbys …' : 'Offene Lobbys sind gerade nicht erreichbar. Lade die Seite neu.'

  return (
    <div className="page">
      <h1>Spieltisch</h1>
      {!user.playerId && <Notice>Melde dich einmal ab und wieder an, dann kannst du Lobbys öffnen. Deine Anmeldung ist älter als der Spieltisch.</Notice>}

      <RunningGames onOpen={(id) => navigate(`/spieltisch/${id}`)} />

      <div className="ways">
        <section className="panel" aria-labelledby="play-friends">
          <h2 id="play-friends">Mit Freunden</h2>
          <p>Jeder bringt sein Deck mit. Leben, Zähler und Karten seht ihr alle live, die Regeln wendet ihr selbst an.</p>
          <ul className="way-list">
            <li>
              <a href="/regeltisch/index.html?online">
                <span><strong>Mit automatischen Regeln</strong>In der MTG Commander Arena online spielen, Einladung per Link.</span>
                <Icon name="arrow" />
              </a>
            </li>
          </ul>

          {lobbies.length > 0 ? (
            <ul className="game-rows">
              {lobbies.map(lobby => {
                const players = lobby.players || []
                const full = players.length >= lobby.maxPlayers
                return (
                  <li key={lobby.id}>
                    <span>
                      <strong>{lobby.name}</strong>
                      <span>
                        {players.length} von {lobby.maxPlayers} Spielern{lobby.gameMode && lobby.gameMode !== 'standard' ? `, ${modeLabel(lobby.gameMode)}` : ''}
                        {players.length > 0 && `: ${players.map(player => `${player.name}${player.commander ? ` mit ${player.commander}` : ''}`).join(', ')}`}
                      </span>
                    </span>
                    <button type="button" onClick={() => navigate(`/spieltisch/${lobby.id}`)} disabled={full} className="btn-primary">{full ? 'Voll' : 'Beitreten'}</button>
                  </li>
                )
              })}
            </ul>
          ) : <p className="ways-note" role="status">{connection || 'Gerade ist keine Lobby offen.'}</p>}

          <form onSubmit={createLobby} className="setup-form">
            <h3>Lobby öffnen</h3>
            <ModePicker value={gameMode} onChange={chooseMode} />
            <div>
              <span className="setup-label">Höchstens so viele Spieler</span>
              <Segmented label="Höchstens so viele Spieler" value={maxPlayers} options={playerChoices.map(n => [n, n])} onChange={setMaxPlayers} />
            </div>
            <label>
              <span className="setup-label">Name der Lobby</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="text-input" />
            </label>
            <label className="check">
              <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
              <span>Privat: nur wer den Link hat, findet sie</span>
            </label>
            <button type="submit" className={lobbies.length ? 'btn-secondary' : 'btn-primary'} disabled={!user.playerId}>Lobby öffnen</button>
          </form>
        </section>

        <section className="panel" aria-labelledby="play-alone">
          <h2 id="play-alone">Allein</h2>
          <ul className="way-list">
            <li>
              {/* Own project (../Regeltisch), served as finished files from public/regeltisch. */}
              <a href="/regeltisch/index.html">
                <span><strong>MTG Commander Arena</strong>Kennt die Regeln: Mana, Stapel, Kampf und die meisten Karten laufen von selbst.</span>
                <Icon name="arrow" />
              </a>
            </li>
          </ul>
          <PracticeSetup decks={practiceDecks} />
        </section>
      </div>

      <DeckLocksPanel decks={own.decks} />
    </div>
  )
}
