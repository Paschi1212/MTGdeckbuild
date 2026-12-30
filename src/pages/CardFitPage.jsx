import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadCollection, getCardsForBinder, buildLocationIndex, locationsFromIndex, formatCardLocations } from '../lib/collection'
import { getCommanderOverride } from '../lib/commanderOverrides'
import { getDeckPreferences } from '../lib/deckPreferences'
import { getBrainMirror } from '../lib/brain'
import { aiFetch, isClaudeActive, getClaudeModelLabel, getPendingAiJob, resumeAiJob, cancelAiJob } from '../lib/aiMode'
import { readApiError } from '../lib/apiError'
import { useAiMode } from '../hooks/useAiMode'
import { useAiJobProgress, describeAiProgress } from '../hooks/useAiJobProgress'
import { CardZoomModal } from '../components/CardTile'
import { Stones } from '../components/LandStone'
import Segmented from '../components/Segmented'
import CardImage from '../components/CardImage'
import DeckLeader from '../components/DeckLeader'
import { useDeckLeaders } from '../hooks/useDeckLeaders'
import { formatCards, formatEuro } from '../lib/format'

const JOB_KEY = 'cardfit'
const LAST_KEY = 'mtg_card_fit_last'
const MAX_CARDS = 400

// "1x Sol Ring (2X2) 312 *F*" → "Sol Ring": the usual list formats (ManaBox, Moxfield, MTGA).
function parseList(text) {
  const names = []
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/^\s*\d+\s*x?\s+/i, '').replace(/\s*\([A-Z0-9]{2,6}\)\s*[\w-]*\s*$/i, '').replace(/\s*\*[A-Z]+\*\s*$/i, '').trim()
    if (line && !/^(deck|sideboard|commander)$/i.test(line)) names.push(line)
  }
  return [...new Set(names)]
}

// "2026-10-12T09:41:07.123Z" → the local calendar day "2026-10-12".
const localDay = (iso) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('sv-SE')
}
const formatDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })

const loadLast = () => { try { return JSON.parse(localStorage.getItem(LAST_KEY) || 'null') } catch { return null } }

// The deck audit turned around: a pile of new cards (a booster display, a trade, a set in the
// collection) checked against every deck — which card improves which deck, and what it replaces.
export default function CardFitPage() {
  useAiMode() // re-render when the AI switch changes
  const [collection] = useState(loadCollection)
  const locationIndex = useMemo(() => buildLocationIndex(collection), [collection])

  // Every set in the collection — the one with the most cards not yet in a deck first: a freshly
  // opened display sits in a binder, not in decks.
  const sets = useMemo(() => {
    const bySet = new Map()
    for (const card of collection?.cards || []) {
      if (!card.setCode) continue
      const entry = bySet.get(card.setCode) || { code: card.setCode, name: card.setName || card.setCode, count: 0, loose: 0 }
      entry.count += card.quantity || 1
      if (card.binderType !== 'deck') entry.loose += card.quantity || 1
      bySet.set(card.setCode, entry)
    }
    return [...bySet.values()].sort((a, b) => (b.loose - a.loose) || (b.count - a.count))
  }, [collection])

  // Scan days from ManaBox's "Added" column, newest first: a display is scanned in one go.
  const scanDays = useMemo(() => {
    const byDay = new Map()
    for (const card of collection?.cards || []) {
      const day = card.added ? localDay(card.added) : ''
      if (!day) continue
      const entry = byDay.get(day) || { day, count: 0, loose: 0 }
      entry.count += card.quantity || 1
      if (card.binderType !== 'deck') entry.loose += card.quantity || 1
      byDay.set(day, entry)
    }
    return [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day))
  }, [collection])

  const { decks, choose } = useDeckLeaders(useMemo(() => (collection?.decks || []).map(deck => ({
    key: deck.name,
    source: 'manabox',
    name: deck.name,
    label: deck.name,
    commander: getCommanderOverride(deck.name) || '',
    cards: getCardsForBinder(collection, deck.name).map(card => ({ name: card.name, count: card.quantity || 1, scryfallId: card.scryfallId || '' })),
    strategy: getDeckPreferences(deck.name).strategyOverride || ''
  })).sort((a, b) => a.name.localeCompare(b.name, 'de')), [collection]))

  const [source, setSource] = useState(scanDays.length ? 'added' : sets.length ? 'set' : 'list')
  const [fromDay, setFromDay] = useState(scanDays[0]?.day || '')
  const [toDay, setToDay] = useState(scanDays[0]?.day || '')
  const [setCode, setSetCode] = useState(sets[0]?.code || '')
  const [looseOnly, setLooseOnly] = useState(true)
  const [listText, setListText] = useState('')
  const [chosenDecks, setChosenDecks] = useState(() => new Set(decks.map(d => d.name)))

  const cards = useMemo(() => {
    if (source === 'list') return parseList(listText)
    const inRange = (card) => {
      const day = card.added ? localDay(card.added) : ''
      return day && (!fromDay || day >= fromDay) && (!toDay || day <= toDay)
    }
    const names = (collection?.cards || [])
      .filter(card => (source === 'added' ? inRange(card) : card.setCode === setCode) && (!looseOnly || card.binderType !== 'deck'))
      .map(card => card.name)
    return [...new Set(names)]
  }, [source, listText, setCode, fromDay, toDay, looseOnly, collection])

  const [last, setLast] = useState(loadLast)
  const [running, setRunning] = useState(false)
  const [since, setSince] = useState(null)
  const [error, setError] = useState(null)
  const [, setTick] = useState(0)
  const progress = describeAiProgress(useAiJobProgress(JOB_KEY))
  useEffect(() => {
    if (!running) return undefined
    const timer = setInterval(() => setTick(t => t + 1), 1000)
    return () => clearInterval(timer)
  }, [running])

  const finish = async (response, meta) => {
    if (!response.ok) { setError(await readApiError(response)); return }
    const result = await response.json()
    const entry = { at: new Date().toISOString(), label: meta?.label || '', count: meta?.count || 0, engine: response.headers.get('X-AI-Provider') === 'claude' ? 'claude' : 'gemini', result }
    setLast(entry)
    try { localStorage.setItem(LAST_KEY, JSON.stringify(entry)) } catch {}
  }

  // A check still running on the PC (page reloaded meanwhile): pick it up again.
  const resumed = useRef(false)
  useEffect(() => {
    if (resumed.current) return
    resumed.current = true
    const pending = getPendingAiJob(JOB_KEY)
    if (!pending) return
    setRunning(true)
    setSince(pending.startedAt)
    resumeAiJob(JOB_KEY)
      .then(response => finish(response, pending.meta))
      .catch(err => { if (!err.cancelled) setError(err.message) })
      .finally(() => setRunning(false))
  }, [])

  const rangeLabel = fromDay === toDay ? `erfasst am ${formatDay(fromDay)}` : `erfasst ${fromDay ? `ab ${formatDay(fromDay)}` : ''}${toDay ? ` bis ${formatDay(toDay)}` : ''}`
  const sourceLabel = source === 'list'
    ? 'Eingefügte Liste'
    : `${source === 'set' ? sets.find(s => s.code === setCode)?.name || setCode : rangeLabel}${looseOnly ? ' (nicht in Decks)' : ''}`
  const selectedDecks = decks.filter(deck => deck.commander && chosenDecks.has(deck.name))

  const run = async () => {
    cancelAiJob(JOB_KEY)
    setRunning(true)
    setSince(Date.now())
    setError(null)
    const meta = { label: sourceLabel, count: Math.min(cards.length, MAX_CARDS) }
    const preferences = decks.map(deck => getBrainMirror(deck.name)?.preferences).find(Boolean) || ''
    try {
      const response = await aiFetch('/.netlify/functions/check-cards', {
        method: 'POST',
        body: JSON.stringify({ cards: cards.slice(0, MAX_CARDS).map(name => ({ name })), decks: selectedDecks.map(deck => ({ name: deck.name, commander: deck.commander, cards: deck.cards.map(card => card.name), strategy: deck.strategy })), preferences })
      }, { jobKey: JOB_KEY, jobMeta: meta })
      await finish(response, meta)
    } catch (err) {
      if (!err.cancelled) setError(err.message)
    } finally {
      setRunning(false)
    }
  }

  const [zoomed, setZoomed] = useState(null)
  const elapsed = since ? Math.max(0, Math.floor((Date.now() - since) / 1000)) : 0
  const toggleDeck = (name) => setChosenDecks(prev => {
    const next = new Set(prev)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    return next
  })

  if (!collection) {
    return (
      <div className="page is-text">
        <h1>Neue Karten prüfen</h1>
        <p className="page-lead">Hier siehst du, welche neuen Karten deine Decks besser machen. Dafür braucht die Seite deine Sammlung.</p>
        <Link to="/upload" className="btn-primary">Sammlung hochladen</Link>
      </div>
    )
  }

  const result = last?.result
  const withPicks = (result?.results || []).filter(r => r.picks.length).sort((a, b) => b.picks.length - a.picks.length)
  const withoutPicks = (result?.results || []).filter(r => !r.picks.length)

  return (
    <div className="page">
      <h1>Neue Karten prüfen</h1>
      <p className="page-lead">Du hast neue Karten, etwa aus einem Display oder einem Tausch? Hier siehst du, welche davon deine Decks besser machen und was sie dort ersetzen.</p>

      <div className="ways is-uneven">
        <section className="panel" aria-labelledby="fit-cards">
          <h2 id="fit-cards">Welche Karten?</h2>
          <div className="setup-stack">
            <Segmented label="Karten auswählen" value={source} options={[['added', 'Zuletzt erfasst'], ['set', 'Aus einem Set'], ['list', 'Liste einfügen']]} onChange={setSource} />

            {source === 'added' && (
              scanDays.length ? (
                <>
                  <div>
                    <span className="setup-label">Deine letzten Scan-Tage</span>
                    <div className="toggles">
                      {scanDays.slice(0, 8).map(day => (
                        <button key={day.day} type="button" onClick={() => { setFromDay(day.day); setToDay(day.day) }} aria-pressed={fromDay === day.day && toDay === day.day} className="toggle is-small">
                          {formatDay(day.day)}, {formatCards(day.count)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setting-row is-dates">
                    <label><span className="setup-label">Oder von</span><input type="date" value={fromDay} max={toDay || undefined} onChange={(e) => setFromDay(e.target.value)} className="text-input" /></label>
                    <label><span className="setup-label">bis</span><input type="date" value={toDay} min={fromDay || undefined} onChange={(e) => setToDay(e.target.value)} className="text-input" /></label>
                  </div>
                </>
              ) : (
                <p>
                  Deine gespeicherte Sammlung kennt das Erfassungsdatum noch nicht. <Link to="/upload" className="text-link">Lade deinen ManaBox-Export einmal neu hoch</Link>,
                  danach kannst du hier nach Scan-Tag wählen.
                </p>
              )
            )}

            {source === 'set' && (
              sets.length ? (
                <select value={setCode} onChange={(e) => setSetCode(e.target.value)} className="text-input" aria-label="Set wählen">
                  {sets.map(set => (
                    <option key={set.code} value={set.code}>{set.name} ({set.code}): {formatCards(set.count)}, {set.loose} in keinem Deck</option>
                  ))}
                </select>
              ) : (
                <p>In deiner Sammlung stehen keine Set-Angaben. Füge die Karten als Liste ein.</p>
              )
            )}

            {source !== 'list' && (scanDays.length > 0 || source === 'set') && (
              <label className="check">
                <input type="checkbox" checked={looseOnly} onChange={(e) => setLooseOnly(e.target.checked)} />
                <span>Nur Karten, die noch in keinem Deck stecken</span>
              </label>
            )}

            {source === 'list' && (
              <textarea
                value={listText}
                onChange={(e) => setListText(e.target.value)}
                placeholder={'Eine Karte pro Zeile, z. B.\n1 Mana Crypt\n1x The Ur-Dragon (2X2) 12'}
                rows={8}
                aria-label="Kartenliste"
                className="text-input"
              />
            )}
            <p className="setup-hint">
              {cards.length === 1 ? '1 Karte' : `${cards.length} verschiedene Karten`}{cards.length > MAX_CARDS && `, geprüft werden die ersten ${MAX_CARDS}`}.
              Standardländer und Karten, die schon im jeweiligen Deck sind, fallen von selbst raus.
            </p>
          </div>
        </section>

        <section className="panel" aria-labelledby="fit-decks">
          <h2 id="fit-decks">Gegen welche Decks?</h2>
          <div className="pick-list">
            <ul>
              {decks.map(deck => (
                <li key={deck.name} className={`pick-row ${deck.commander ? '' : 'is-off'}`}>
                  <input id={`fit-${deck.name}`} type="checkbox" checked={Boolean(deck.commander) && chosenDecks.has(deck.name)} disabled={!deck.commander} onChange={() => toggleDeck(deck.name)} />
                  <span>
                    <label htmlFor={`fit-${deck.name}`}>{deck.name}</label>
                    <DeckLeader deck={deck} onChoose={choose} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <button type="button" onClick={run} disabled={running || !cards.length || !selectedDecks.length} className="btn-primary w-full">
            {running ? 'Prüfe …' : `${formatCards(Math.min(cards.length, MAX_CARDS))} gegen ${selectedDecks.length} ${selectedDecks.length === 1 ? 'Deck' : 'Decks'} prüfen`}
          </button>
          <p className="setup-hint">
            {isClaudeActive()
              ? `Es prüft Claude ${getClaudeModelLabel()}. Ein ganzes Display dauert einige Minuten.`
              : 'Es prüft Gemini. Für ein ganzes Display ist Claude deutlich gründlicher, einschalten kannst du es unter KI-Modus.'}
          </p>
        </section>
      </div>

      {running && (
        <div className="working" role="status">
          <span className="spinner" aria-hidden="true" />
          <div>
            <h2>Prüfe die Karten gegen deine Decks</h2>
            <p>Läuft seit <span className="tabular-nums">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}</span>{progress && <><br />Claude {progress}</>}</p>
          </div>
        </div>
      )}
      {error && !running && <p className="job-error" role="alert">{error}</p>}

      {result && !running && (
        <section className="page-part">
          <h2>Ergebnis</h2>
          <p className="progress-note">{last.label}, {formatCards(last.count)}, {new Date(last.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</p>
          {result.parseError && <p className="job-error">Die Antwort kam unvollständig an. Prüf die Karten noch einmal.</p>}
          {result.summary && <p className="audit-summary">{result.summary}</p>}

          {withPicks.map(deck => (
            <section key={deck.deck} className="fit-deck">
              <div className="page-head">
                <div>
                  <h3>{deck.deck}</h3>
                  <p className="page-sub">{deck.colors?.length > 0 && <Stones colors={deck.colors.join('')} />}{deck.commander}</p>
                </div>
                <Link to={`/decks/${encodeURIComponent(deck.deck)}`} className="btn-secondary">Deck öffnen</Link>
              </div>
              <ul className="advice">
                {deck.picks.map(pick => {
                  const where = formatCardLocations(locationsFromIndex(locationIndex, pick.card))
                  return (
                    <li key={pick.card}>
                      <button type="button" onClick={() => setZoomed({ name: pick.card, image: pick.image, eur: pick.eur, reason: pick.reason })} aria-label={`${pick.card} groß ansehen`}>
                        {pick.image ? <CardImage name={pick.card} src={pick.image} alt="" loading="lazy" /> : <span className="card-noimage">{pick.card}</span>}
                      </button>
                      <div>
                        <h4>{pick.card}</h4>
                        <p>{pick.reason}</p>
                        {pick.cut && <p>Dafür raus: <strong>{pick.cut}</strong>{pick.cutReason ? `. ${pick.cutReason}` : ''}</p>}
                        <p className="advice-note">{[pick.eur && formatEuro(Number(pick.eur)), where && `liegt in ${where}`].filter(Boolean).join(', ')}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}

          {withPicks.length === 0 && <p>Keine der Karten ist für eines deiner Decks eine echte Verbesserung.</p>}
          {withoutPicks.length > 0 && <p>Nichts dabei für {withoutPicks.map(d => d.deck).join(', ')}.</p>}

          <div className="audit-basis">
            {[
              ['Passt farblich, ist aber keine Verbesserung', result.unpicked],
              ['Passt farblich in keins der Decks', result.fitsNowhere],
              ['Nicht gefunden, Name prüfen', result.unknown]
            ].filter(([, list]) => list?.length).map(([label, list]) => (
              <details key={label} className="plan">
                <summary>{label} <span>{formatCards(list.length)}</span></summary>
                <p>{list.join(', ')}</p>
              </details>
            ))}
          </div>
        </section>
      )}
      {zoomed && <CardZoomModal card={zoomed} onClose={() => setZoomed(null)} />}
    </div>
  )
}
