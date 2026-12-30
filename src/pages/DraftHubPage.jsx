import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useOpenLobbies } from '../lib/table/lobby'
import { firstName } from '../lib/table/players'
import { MODES } from '../lib/draft/packs'
import Notice from '../components/Notice'
import DraftSetup from '../components/draft/DraftSetup'

// "Draft": open drafts of everyone on the site, live — join one or open your own.
export default function DraftHubPage({ user }) {
  const navigate = useNavigate()
  const me = useMemo(() => ({ playerId: user.playerId, name: firstName(user.name) }), [user])
  const { lobbies, status } = useOpenLobbies(me)
  const drafts = lobbies.filter(lobby => lobby.kind === 'draft')

  const connection = status === 'SUBSCRIBED' ? null : status === 'connecting' ? 'Suche offene Drafts …' : 'Offene Drafts sind gerade nicht erreichbar. Lade die Seite neu.'

  return (
    <div className="page">
      <h1>Draft</h1>
      {!user.playerId && <Notice>Melde dich einmal ab und wieder an, dann kannst du Drafts öffnen. Deine Anmeldung ist älter als der Spieltisch.</Notice>}
      <div className="ways is-uneven">
        <div className="panel"><DraftSetup me={me} disabled={!user.playerId} /></div>

        <section aria-labelledby="open-drafts">
          <h2 id="open-drafts">Offene Drafts</h2>
          {drafts.length === 0 ? (
            <p role="status">{connection || 'Gerade ist kein Draft offen. Deiner erscheint hier sofort bei allen.'}</p>
          ) : (
            <ul className="game-rows">
              {drafts.map(lobby => {
                const players = lobby.players || []
                const full = players.length >= lobby.maxPlayers
                const sets = [...new Set(lobby.setNames || [])]
                return (
                  <li key={lobby.id}>
                    <span>
                      <strong>{lobby.name}</strong>
                      <span>
                        {[MODES[lobby.mode]?.label || 'Draft', ...sets].join(', ')}<br />
                        {players.length} von {lobby.maxPlayers} Spielern{players.length > 0 && `: ${players.map(player => player.name).join(', ')}`}
                      </span>
                    </span>
                    <button type="button" onClick={() => navigate(`/draft/${lobby.id}`)} disabled={full} className="btn-secondary">{full ? 'Voll' : 'Beitreten'}</button>
                  </li>
                )
              })}
            </ul>
          )}
          <h2 className="ways-next">So läuft ein Draft</h2>
          <p>Jeder öffnet einen Booster, behält eine Karte und reicht den Rest weiter. Nach drei Boostern baust du aus deinen Karten ein Deck, und ihr geht direkt damit an den Spieltisch.</p>
        </section>
      </div>
    </div>
  )
}
