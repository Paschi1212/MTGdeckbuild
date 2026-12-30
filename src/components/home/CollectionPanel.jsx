import { useState } from 'react'
import { Link } from 'react-router-dom'
import CardTile from '../CardTile'
import { getPricedCardNames } from '../../lib/collection'
import { formatCards, formatEuro } from '../../lib/format'

// A large collection (observed live: 2790 unique priced cards) blew straight through the
// function's 30s budget in one request — each chunk of ~400 names stays comfortably inside that
// budget, so the page asks for one chunk after the other and merges the results.
const CHUNK = 400
const FOUND = 50
const FIRST = 14 // two rows on a desktop screen; the rest on request

/** The collection in one line, and the search for cards that gained value since they were bought. */
export default function CollectionPanel({ collection }) {
  const [gainers, setGainers] = useState(null)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')
  const [all, setAll] = useState(false)

  const scan = async () => {
    const priced = getPricedCardNames(collection)
    setError('')
    setGainers(null)
    setAll(false)
    if (!priced.length) {
      setError('In deiner Sammlung stehen keine Kaufpreise. ManaBox exportiert sie nur, wenn du sie dort eingetragen hast.')
      return
    }
    const parts = Math.ceil(priced.length / CHUNK)
    let found = []
    try {
      for (let i = 0; i < parts; i++) {
        setProgress({ current: i + 1, total: parts })
        const response = await fetch('/.netlify/functions/get-price-gainers', { method: 'POST', body: JSON.stringify({ cards: priced.slice(i * CHUNK, (i + 1) * CHUNK) }) })
        if (!response.ok) throw new Error('part')
        found = found.concat((await response.json()).gainers || [])
      }
    } catch {
      setError(`Die Preissuche ist unterbrochen worden.${found.length ? ' Bis dahin gefundene Karten stehen unten.' : ' Versuche es in ein paar Minuten noch einmal.'}`)
    }
    setProgress(null)
    setGainers(found.sort((a, b) => b.gain - a.gain).slice(0, FOUND))
  }

  const uploaded = collection.uploadedAt && new Date(collection.uploadedAt).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <section className="panel stock" aria-labelledby="stock-title">
      <div className="stock-head">
        <div>
          <h2 id="stock-title">Meine Sammlung</h2>
          <p>{formatCards(collection.totalCards)}, Kaufwert {formatEuro(collection.totalValue)}{uploaded && `, Stand ${uploaded}`}</p>
          <p className="job-foot"><Link className="text-link" to="/collection">Karten ansehen</Link></p>
        </div>
        <div>
          <h2>Preisgewinner</h2>
          <p>Welche Karten ab 2 € sind heute mehr wert, als du bezahlt hast?</p>
        </div>
        <button type="button" className="btn-secondary" disabled={Boolean(progress)} onClick={scan}>
          {progress ? `Teil ${progress.current} von ${progress.total} …` : gainers ? 'Noch einmal suchen' : 'Preise vergleichen'}
        </button>
      </div>
      <div aria-live="polite">
        {error && <p role="alert" className="job-error">{error}</p>}
        {gainers && !error && !gainers.length && <p className="panel-empty">Keine Karte ab 2 € ist seit dem Kauf gestiegen.</p>}
      </div>
      {gainers?.length > 0 && (
        <ul className="gainers">
          {(all ? gainers : gainers.slice(0, FIRST)).map(card => (
            <li key={card.name}>
              <CardTile card={{ name: card.name, image: card.image }} />
              <p><strong>+{formatEuro(card.gain)}</strong><br />von {formatEuro(card.purchasePrice)} auf {formatEuro(card.currentPrice)}</p>
            </li>
          ))}
        </ul>
      )}
      {!all && gainers?.length > FIRST && (
        <button type="button" className="btn-secondary gainers-more" onClick={() => setAll(true)}>Alle {gainers.length} anzeigen</button>
      )}
    </section>
  )
}
