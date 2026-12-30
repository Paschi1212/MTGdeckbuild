import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadSecondaryCollections } from '../lib/secondaryCollections'
import { loadCollection, getAvailableQuantities } from '../lib/collection'
import { loadCardData } from '../lib/cardData'
import { aiFetch, cancelAiJob, isClaudeActive, getClaudeModelLabel } from '../lib/aiMode'
import { readApiError } from '../lib/apiError'
import { BASIC_LAND_NAMES } from '../lib/cardType'
import { useAiJobProgress, describeAiProgress } from '../hooks/useAiJobProgress'
import { useCommanderColors } from './CommanderColors'
import CardImage from './CardImage'
import { CardZoomModal } from './CardTile'
import { formatCards, formatEuro } from '../lib/format'

// check-cards takes up to 400 cards per request; a big friend's binder is checked in parts.
const CHUNK = 400
const MAX_CHUNKS = 3

const storeKey = (key) => `mtg_friend_fit:${key}`
const loadLast = (key) => { try { return JSON.parse(localStorage.getItem(storeKey(key)) || 'null') } catch { return null } }

/**
 * "Bei Freunden suchen" on a deck's analysis: the friends' collections the player picks are
 * searched for cards that improve THIS deck — with the reason, what they'd replace, and who
 * has them. Cards the player owns a free copy of are left out (nothing to borrow).
 */
export default function FriendCardSearch({ commander, deckName, storageKey, deckCards, strategy, onOpenEditor }) {
  const [friends] = useState(loadSecondaryCollections)
  const [chosen, setChosen] = useState(() => new Set(friends.map(f => f.id)))
  const [last, setLast] = useState(() => loadLast(storageKey))
  const [running, setRunning] = useState(false)
  const [step, setStep] = useState('')
  const [error, setError] = useState(null)
  const [zoomed, setZoomed] = useState(null)
  const { colors: identity } = useCommanderColors(commander)
  const jobKey = `friendfit:${storageKey}`
  const progress = describeAiProgress(useAiJobProgress(jobKey))

  useEffect(() => { setLast(loadLast(storageKey)) }, [storageKey])

  if (!friends.length) {
    return (
      <section className="page-part">
        <h2>Bei Freunden suchen</h2>
        <p>Lade die ManaBox-CSV eines Freundes hoch, dann findet die Analyse dort Karten, die dieses Deck verbessern.</p>
        <Link to="/upload" className="btn-secondary">Sammlung eines Freundes hinzufügen</Link>
      </section>
    )
  }

  const toggle = (id) => setChosen(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  const run = async () => {
    cancelAiJob(jobKey)
    setRunning(true)
    setError(null)
    try {
      const picked = friends.filter(f => chosen.has(f.id))
      const own = getAvailableQuantities(loadCollection(), deckName)
      const inDeck = new Set([...(deckCards || []).map(c => c.name.toLowerCase()), ...String(commander).split(/\s*(?:\+|&&)\s*/).map(n => n.toLowerCase())])

      // Every card the chosen friends have, with who has how many.
      const owners = new Map()
      const idFor = new Map()
      const ownedNames = new Set()
      for (const friend of picked) {
        for (const row of friend.cards || []) {
          if (!row.name || BASIC_LAND_NAMES.has(row.name) || inDeck.has(row.name.toLowerCase())) continue
          if (own.get(row.name)?.available > 0) { ownedNames.add(row.name); continue }
          const list = owners.get(row.name) || []
          const hit = list.find(o => o.label === friend.label)
          if (hit) hit.quantity += row.quantity || 1
          else list.push({ label: friend.label, quantity: row.quantity || 1 })
          owners.set(row.name, list)
          if (row.scryfallId && !idFor.has(row.name)) idFor.set(row.name, row.scryfallId)
        }
      }
      let names = [...owners.keys()]

      // Sure misfits out before the AI sees them: a card's own colors outside the commander's
      // identity (the server checks the full identity once more).
      setStep(`Prüfe Farben von ${names.length} Karten …`)
      let byId = {}
      await loadCardData({ ids: names.map(n => idFor.get(n)).filter(Boolean), onUpdate: (data) => { byId = data.byId } })
      const fits = (name) => {
        const colors = String(byId[idFor.get(name)]?.colors || '').split(/\s+/).filter(Boolean)
        return !identity || colors.every(c => identity.includes(c))
      }
      names = names.filter(fits)
      // Too many for one pass: the more valuable cards first (a rough stand-in for power).
      names.sort((a, b) => (byId[idFor.get(b)]?.eur || 0) - (byId[idFor.get(a)]?.eur || 0))
      const checked = names.slice(0, CHUNK * MAX_CHUNKS)

      const deck = {
        name: deckName || storageKey || commander,
        commander,
        cards: (deckCards || []).map(c => c.name),
        strategy: strategy || ''
      }
      const picks = []
      const summaries = []
      const parts = Math.ceil(checked.length / CHUNK)
      for (let i = 0; i < parts; i += 1) {
        setStep(parts > 1 ? `Teil ${i + 1} von ${parts}: ${CHUNK} Karten …` : `Prüfe ${checked.length} Karten gegen dein Deck …`)
        const response = await aiFetch('/.netlify/functions/check-cards', {
          method: 'POST',
          body: JSON.stringify({ cards: checked.slice(i * CHUNK, (i + 1) * CHUNK).map(name => ({ name })), decks: [deck] })
        }, { jobKey, jobMeta: { commander } })
        if (!response.ok) throw new Error(await readApiError(response))
        const result = await response.json()
        if (result.summary) summaries.push(result.summary)
        for (const pick of result.results?.[0]?.picks || []) {
          if (!picks.some(p => p.card === pick.card)) picks.push({ ...pick, owners: owners.get(pick.card) || [] })
        }
      }

      const entry = {
        at: new Date().toISOString(),
        commander,
        friends: picked.map(f => f.label),
        checked: checked.length,
        dropped: names.length - checked.length,
        skippedOwned: ownedNames.size,
        summary: summaries.join(' '),
        picks
      }
      setLast(entry)
      try { localStorage.setItem(storeKey(storageKey), JSON.stringify(entry)) } catch { /* storage full: shown, not kept */ }
    } catch (err) {
      if (!err.cancelled) setError(err.message)
    } finally {
      setRunning(false)
      setStep('')
    }
  }

  const result = last && last.commander === commander ? last : null
  const adds = result?.picks.map(p => ({ name: p.card, reason: p.reason, eur: p.eur })) || []
  const cuts = result?.picks.filter(p => p.cut).map(p => ({ name: p.cut, reason: p.cutReason })) || []

  return (
    <section className="page-part">
      <h2>Bei Freunden suchen</h2>
      <p>
        Welche Karten aus den Sammlungen deiner Freunde machen dieses Deck besser? Karten, die du selbst frei hast, bleiben außen vor.
      </p>
      <div className="toggles">
        {friends.map(friend => (
          <label key={friend.id} className="check">
            <input type="checkbox" checked={chosen.has(friend.id)} onChange={() => toggle(friend.id)} />
            <span>{friend.label}, {formatCards((friend.cards || []).reduce((sum, c) => sum + (c.quantity || 1), 0))}</span>
          </label>
        ))}
      </div>
      <button type="button" onClick={run} disabled={running || chosen.size === 0} className="btn-secondary">
        {running ? 'Suche läuft …' : chosen.size === friends.length && friends.length > 1 ? 'Alle Freunde durchsuchen' : 'Sammlung durchsuchen'}
      </button>
      {running && <p className="progress-note" role="status">{[step, isClaudeActive() && `Claude ${getClaudeModelLabel()}`, progress].filter(Boolean).join(', ')}</p>}
      {error && <p className="job-error" role="alert">{error}</p>}

      {result && !running && (
        <div className="friend-result">
          <p className="progress-note">
            {[
              new Date(result.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }),
              result.friends.join(', '),
              `${result.checked} Karten geprüft${result.dropped > 0 ? ` (die ${result.dropped} günstigsten nicht)` : ''}`,
              result.skippedOwned > 0 && `${result.skippedOwned} hast du selbst`
            ].filter(Boolean).join(', ')}
          </p>
          {result.summary && <p className="audit-summary">{result.summary}</p>}
          {result.picks.length === 0 ? (
            <p>Nichts gefunden, was dieses Deck wirklich besser macht.</p>
          ) : (
            <>
              <ul className="advice">
                {result.picks.map(pick => (
                  <li key={pick.card}>
                    <button type="button" onClick={() => setZoomed({ name: pick.card, image: pick.image, eur: pick.eur, reason: pick.reason })} aria-label={`${pick.card} groß ansehen`}>
                      {pick.image ? <CardImage name={pick.card} src={pick.image} alt="" loading="lazy" /> : <span className="card-noimage">{pick.card}</span>}
                    </button>
                    <div>
                      <h3>{pick.card}</h3>
                      <p>{pick.reason}</p>
                      {pick.cut && <p>Dafür raus: <strong>{pick.cut}</strong>{pick.cutReason ? `. ${pick.cutReason}` : ''}</p>}
                      <p className="advice-note">{[pick.eur && formatEuro(Number(pick.eur)), `hat ${pick.owners.map(o => (o.quantity > 1 ? `${o.label} (${o.quantity}×)` : o.label)).join(', ')}`].filter(Boolean).join(', ')}</p>
                    </div>
                  </li>
                ))}
              </ul>
              {onOpenEditor && (
                <button type="button" onClick={() => onOpenEditor(adds, cuts)} className="btn-secondary">
                  Im Editor ausprobieren
                </button>
              )}
            </>
          )}
          {zoomed && <CardZoomModal card={zoomed} onClose={() => setZoomed(null)} />}
        </div>
      )}
    </section>
  )
}
