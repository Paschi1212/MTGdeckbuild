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
    <section className="mb-6">
      <h2 className="text-lg font-bold mb-2">Deine Partien</h2>
      <ul className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {games.map(({ id, record }) => (
          <li key={id} className="card flex flex-wrap items-center gap-x-4 gap-y-2" style={{ padding: '0.75rem 1rem' }}>
            <div className="min-w-0 flex-1 basis-48">
              <p className="m-0 text-xs" style={{ color: 'var(--color-text-muted)' }}>{kind(record)} · zuletzt {when(record.savedAt)}</p>
              <p className="m-0 text-sm font-semibold text-fg">{record.seats.map(seat => seat.name).join(', ')}</p>
            </div>
            <button type="button" onClick={() => onOpen(id)} className="btn-primary text-sm px-3 min-h-[40px]">Weiterspielen</button>
            <button type="button" onClick={() => forget(id)} className="text-xs underline" style={{ color: 'var(--color-text-muted)' }} title="Aus dieser Liste entfernen">Entfernen</button>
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

  return (
    <div className="max-w-5xl mx-auto">
      <h1>Spieltisch</h1>
      <p className="mb-8 leading-relaxed max-w-3xl" style={{ color: 'var(--color-text-secondary)' }}>
        Commander mit Freunden wie am Küchentisch: Lobby öffnen oder beitreten, jeder bringt ein Deck mit,
        Lebenspunkte, Zähler und Commander-Schaden laufen live für alle mit. Die Regeln wendet ihr selbst an –
        sprechen könnt ihr nebenher z. B. über Discord.
      </p>

      {!user.playerId && (
        <div className="card mb-6" style={{ borderLeft: '4px solid var(--gold)' }}>
          <p className="text-sm text-fg">Bitte einmal ab- und wieder anmelden – deine Anmeldung ist von vor dem Spieltisch.</p>
        </div>
      )}

      {own.decks.length === 0 && (
        <div className="card mb-6" style={{ borderLeft: '4px solid var(--gold)' }}>
          <p className="text-sm text-fg leading-relaxed">
            Du hast noch kein eigenes Deck hier. Lade deine Sammlung hoch (<a href="/upload" className="underline">Sammlung</a>) –
            oder spiel ein Deck eines Mitspielers: Sobald ihr zusammen in einer Lobby seid, stehen seine Decks dort zur Wahl.
          </p>
        </div>
      )}

      <RunningGames onOpen={(id) => navigate(`/spieltisch/${id}`)} />

      <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
        <section>
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="text-lg font-bold">Offene Lobbys</h2>
            <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              {status === 'SUBSCRIBED' ? 'live' : status === 'connecting' ? 'verbinde …' : 'Verbindung gestört – Seite neu laden'}
            </span>
          </div>

          {lobbies.length === 0 ? (
            <div className="card">
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
                Gerade ist keine Lobby offen. Öffne rechts eine – sie erscheint hier sofort bei allen.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {lobbies.map(lobby => {
                const players = lobby.players || []
                const full = players.length >= lobby.maxPlayers
                return (
                  <li key={lobby.id} className="card flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-fg">{lobby.name}</div>
                      <div className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                        Gastgeber {lobby.hostName} · <span className="tabular-nums">{players.length}/{lobby.maxPlayers}</span> Spieler
                        {lobby.gameMode && lobby.gameMode !== 'standard' && <> · <strong className="font-semibold" style={{ color: 'var(--color-text-secondary)' }}>{modeLabel(lobby.gameMode)}</strong></>}
                      </div>
                      {players.length > 0 && (
                        <div className="text-sm mt-2 leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>
                          {players.map(player => `${player.name}${player.commander ? ` (${player.commander})` : ''}`).join(' · ')}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/spieltisch/${lobby.id}`)}
                      disabled={full}
                      className="btn-primary text-sm px-5 min-h-[44px] flex-shrink-0"
                    >
                      {full ? 'Voll' : 'Beitreten'}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <div className="flex flex-col gap-6">
        <form onSubmit={createLobby} className="card space-y-4">
          <h2 className="text-lg font-bold">Lobby öffnen</h2>
          <label className="block">
            <span className="text-sm block mb-1" style={{ color: 'var(--color-text-secondary)' }}>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="w-full text-fg rounded-xl p-2.5 text-sm" />
          </label>
          <div>
            <span className="text-sm block mb-1" style={{ color: 'var(--color-text-secondary)' }}>Spielmodus</span>
            <ModePicker value={gameMode} onChange={chooseMode} />
          </div>
          <div>
            <span className="text-sm block mb-1" style={{ color: 'var(--color-text-secondary)' }}>Spieler</span>
            <div className="flex gap-2">
              {playerChoices.map(n => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setMaxPlayers(n)}
                  className="flex-1 min-h-[40px] text-sm font-semibold tabular-nums"
                  aria-pressed={maxPlayers === n}
                  style={{
                    background: maxPlayers === n ? 'var(--color-accent)' : 'var(--color-surface)',
                    color: maxPlayers === n ? 'var(--color-bg)' : 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)'
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-start gap-2 text-sm cursor-pointer" style={{ color: 'var(--color-text-secondary)' }}>
            <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} className="mt-1" />
            <span>Privat – nicht in der Liste, nur per Link</span>
          </label>
          <button type="submit" className="btn-primary w-full min-h-[44px]" disabled={!user.playerId}>Lobby öffnen</button>
        </form>
        <PracticeSetup decks={practiceDecks} />
        {/* Own project (../Regeltisch), served as finished files from public/regeltisch. */}
        <section className="card space-y-3">
          <h2 className="text-lg font-bold">MTG Commander Arena</h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>
            Probetisch, der die Regeln kennt: Mana und Kosten, Stapel, Priorität, Kampf und die meisten Karten laufen
            automatisch. Mit denselben Decks. Was die Engine nicht versteht, führst du von Hand aus.
          </p>
          <a href="/regeltisch/index.html" className="btn-primary w-full min-h-[44px] inline-flex items-center justify-center">Zur MTG Commander Arena</a>
        </section>
        <DeckLocksPanel decks={own.decks} />
        </div>
      </div>
    </div>
  )
}
