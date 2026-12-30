import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { randomId } from '../../lib/table/realtime'
import { saveGameRecord } from '../../lib/table/game'
import { STORAGE_FULL } from '../../lib/table/solo'
import { loadCommanderCard, deckCardCount, groupDecksByOwner } from '../../lib/table/decks'
import { useDeckLeaders } from '../../hooks/useDeckLeaders'
import DeckLeader from '../DeckLeader'

const MAX_SEATS = 6

// "Probetisch": your decks (and your friends') at one table, you play every seat (switching
// between them like passing the table around). Runs only in this browser — for trying the table, goldfishing a
// deck against others, or showing a game to someone sitting next to you.
export default function PracticeSetup({ decks }) {
  const navigate = useNavigate()
  const { decks: led, choose } = useDeckLeaders(decks)
  const playable = led.filter(deck => deckCardCount(deck) > 0)
  const groups = groupDecksByOwner(playable)
  const [picked, setPicked] = useState([])
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState(null)

  const toggle = (key) => setPicked(prev => (prev.includes(key)
    ? prev.filter(k => k !== key)
    : prev.length < MAX_SEATS ? [...prev, key] : prev))

  const start = async () => {
    setStarting(true)
    const chosen = picked.map(key => playable.find(deck => deck.key === key)).filter(Boolean)
    const commanders = await Promise.all(chosen.map(deck => loadCommanderCard(deck.commander)))
    const seats = chosen.map((deck, index) => ({
      // Made-up seat ids, long enough for card ids ("<first 6>-<n>").
      playerId: `probe${index + 1}${randomId(8)}`,
      name: deck.label,
      deck: {
        label: deck.label,
        source: deck.source,
        commander: commanders[index]?.name || deck.commander,
        commanderImage: commanders[index]?.image || null,
        colorIdentity: commanders[index]?.colorIdentity || [],
        count: deckCardCount(deck)
      }
    }))
    const gameId = `probe-${randomId(8)}`
    const saved = saveGameRecord(gameId, {
      practice: true,
      mode: 'standard',
      seats,
      startedAt: Date.now(),
      events: [],
      decks: Object.fromEntries(seats.map((seat, index) => [seat.playerId, { label: chosen[index].label, commander: chosen[index].commander, cards: chosen[index].cards }]))
    })
    // Not stored, the table page would look for an online lobby of that name and give up.
    if (!saved) {
      setError(STORAGE_FULL)
      setStarting(false)
      return
    }
    navigate(`/spieltisch/${gameId}`)
  }

  return (
    <section className="card space-y-3">
      <h2 className="text-lg font-bold">Probetisch</h2>
      <p className="text-sm leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>
        Deine Decks oder die deiner Mitspieler an einem Tisch – du spielst alle Plätze selbst und
        wechselst zwischen ihnen. Zum Ausprobieren, ohne Mitspieler.
      </p>
      {playable.length < 2 ? (
        <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Dafür brauchst du mindestens zwei Decks. Jeder Entwurf zählt mit.
        </p>
      ) : (
        <>
          <div className="max-h-72 overflow-y-auto -mx-1 space-y-2">
            {groups.map(group => (
              <div key={group.key}>
                {groups.length > 1 && (
                  <p className="text-xs font-semibold px-1 pt-1" style={{ color: 'var(--color-text-muted)' }}>{group.label}</p>
                )}
                <ul>
                  {group.decks.map(deck => {
                    const on = picked.includes(deck.key)
                    const full = !on && picked.length >= MAX_SEATS
                    return (
                      <li key={deck.key}>
                        <div className="flex items-start gap-2 px-1 py-1.5 text-sm" style={{ opacity: full || !deck.commander ? 0.6 : 1 }}>
                          <input id={`probe-${deck.key}`} type="checkbox" checked={on} disabled={full || !deck.commander} onChange={() => toggle(deck.key)} className="mt-1" />
                          <span className="min-w-0 flex-1">
                            <label htmlFor={`probe-${deck.key}`} className="block font-medium cursor-pointer">{deck.label}</label>
                            <DeckLeader deck={deck} onChoose={choose} />
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
          <button type="button" onClick={start} disabled={picked.length < 2 || starting} className="btn-primary w-full min-h-[44px]">
            {starting ? 'Decke den Tisch …' : picked.length < 2 ? 'Mindestens 2 Decks wählen' : `Probetisch mit ${picked.length} Decks starten`}
          </button>
          {error && <p className="text-sm" style={{ color: 'var(--r)' }}>{error}</p>}
        </>
      )}
    </section>
  )
}
