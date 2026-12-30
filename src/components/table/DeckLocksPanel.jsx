import { setDeckLocked, useDeckLocks } from '../../lib/deckLocks'

// All your decks on the table page: free for your fellow players unless locked.
export default function DeckLocksPanel({ decks }) {
  const locks = useDeckLocks()
  if (!decks.length) return null
  const lockedCount = decks.filter(deck => locks.has(deck.key)).length

  return (
    <details className="plan locks">
      <summary>Deine Decks für Mitspieler <span>{lockedCount ? `${lockedCount} gesperrt, ${decks.length - lockedCount} frei` : 'alle frei'}</span></summary>
      <p>
        Wer schon mit dir an einem Tisch war, kann die angehakten Decks spielen. Nimm den Haken weg, dann behältst du eines für dich.
      </p>
      <ul className="lock-list">
        {decks.map(deck => {
          const locked = locks.has(deck.key)
          return (
            <li key={deck.key}>
              <label className="check">
                <input type="checkbox" checked={!locked} onChange={() => setDeckLocked(deck.key, !locked)} />
                <span><strong>{deck.label}{deck.source === 'draft' ? ' (Entwurf)' : ''}</strong>{deck.commander && <span>{deck.commander}</span>}</span>
              </label>
            </li>
          )
        })}
      </ul>
    </details>
  )
}
