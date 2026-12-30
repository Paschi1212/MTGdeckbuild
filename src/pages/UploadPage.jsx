import { useState } from 'react'
import { Link } from 'react-router-dom'
import CollectionDrop from '../components/home/CollectionDrop'
import FileDrop from '../components/FileDrop'
import { loadCollection, parseCollectionCsv } from '../lib/collection'
import { loadSecondaryCollections, addSecondaryCollection, removeSecondaryCollection } from '../lib/secondaryCollections'
import { formatCards, formatEuro } from '../lib/format'

/** What the loaded collection holds, and where to go from here. */
function Loaded({ collection, fresh }) {
  return (
    <section className="upload-part" aria-live="polite">
      <h2>{fresh ? 'Sammlung eingelesen' : 'Deine Sammlung'}</h2>
      <p>
        {formatCards(collection.totalCards)} im Wert von {formatEuro(collection.totalValue)}, davon {formatCards(collection.unsortedCount)} in keinem Deck.
        {' '}Stand: {new Date(collection.uploadedAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}.
      </p>
      <p className="upload-next">
        <Link className="text-link" to="/collection">Karten ansehen</Link>
        <Link className="text-link" to="/karten-pruefen">Neue Karten einordnen</Link>
      </p>
      {collection.decks.length > 0 && (
        <>
          <h3>{collection.decks.length === 1 ? 'Ein Deck erkannt' : `${collection.decks.length} Decks erkannt`}</h3>
          <ul className="plain-list">
            {collection.decks.map(deck => (
              <li key={deck.name}><Link to={`/decks/${encodeURIComponent(deck.name)}`}><span>{deck.name}</span><span>{formatCards(deck.cardCount)}</span></Link></li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function FriendCollections() {
  const [collections, setCollections] = useState(loadSecondaryCollections)
  const [name, setName] = useState('')
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const choose = (chosen) => {
    setError('')
    if (!chosen) return
    if (/\.csv$/i.test(chosen.name)) setFile(chosen)
    else setError(`„${chosen.name}“ ist keine CSV-Datei. In ManaBox: Sammlung, Exportieren, CSV.`)
  }
  const add = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const entry = addSecondaryCollection(name.trim(), await parseCollectionCsv(file))
      setCollections(previous => [...previous, entry])
      setFile(null)
      setName('')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }
  const remove = (entry) => {
    if (!window.confirm(`Die Sammlung von ${entry.label} hier entfernen?`)) return
    removeSecondaryCollection(entry.id)
    setCollections(previous => previous.filter(other => other.id !== entry.id))
  }

  return (
    <section className="upload-part">
      <h2>Sammlung eines Freundes</h2>
      <p>Bleibt ganz von deiner getrennt. Auf der Einkaufsliste siehst du dann, welche fehlende Karte ein Freund schon hat.</p>
      {collections.length > 0 && (
        <ul className="plain-list">
          {collections.map(entry => (
            <li key={entry.id}>
              <div>
                <span>{entry.label}</span>
                <span>{formatCards(entry.totalCards)}</span>
                <button type="button" className="text-link" onClick={() => remove(entry)} aria-label={`Sammlung von ${entry.label} entfernen`}>Entfernen</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="friend-form">
        <label htmlFor="friend-name">Name</label>
        <input id="friend-name" type="text" className="text-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="z. B. Marco" />
        <FileDrop onFile={choose} busy={busy} label={file ? file.name : 'ManaBox-CSV wählen'} />
        <button type="submit" className="btn-secondary" disabled={!file || !name.trim() || busy}>{busy ? 'Lese die Datei …' : 'Hinzufügen'}</button>
      </form>
      {file && !name.trim() && <p>Trag noch ein, wem die Sammlung gehört.</p>}
      {error && <p role="alert" className="job-error">{error}</p>}
    </section>
  )
}

export default function UploadPage() {
  const [collection, setCollection] = useState(loadCollection)
  const [fresh, setFresh] = useState(false)
  return (
    <div className="page upload max-w-3xl mx-auto">
      <h1>{collection ? 'Sammlung aktualisieren' : 'Sammlung hochladen'}</h1>
      <p>In ManaBox: Sammlung, Exportieren, CSV. {collection ? 'Die neue Datei ersetzt die bisherige Sammlung mitsamt ihren Decks.' : 'Danach weiß jeder Vorschlag, was du schon besitzt und wo es liegt.'}</p>
      <CollectionDrop area primary onSaved={() => { setCollection(loadCollection()); setFresh(true) }} />
      {collection && <Loaded collection={collection} fresh={fresh} />}
      <FriendCollections />
    </div>
  )
}
