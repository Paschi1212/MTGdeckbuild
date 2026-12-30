import { useState, useEffect, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ChatWidget from '../components/ChatWidget'
import { loadCollection, getAvailableQuantities, getAvailableCardNames } from '../lib/collection'
import { BASIC_LAND_NAMES, classifyType, TYPE_LABELS } from '../lib/cardType'
import { getSecondaryAvailability } from '../lib/secondaryCollections'
import { saveDraftDeck } from '../lib/draftDecks'
import CardImage from '../components/CardImage'
import Icon from '../components/Icon'
import { formatCards, formatEuro } from '../lib/format'

const IDEAS = [
  'Ich will mit vielen kleinen Spielmarken gewinnen.',
  'Schlag mir einen Commander für ein Friedhof-Deck vor.',
  'Ein günstiges, aggressives Deck in Rot und Weiß.',
  'Etwas Ungewöhnliches, das am Tisch keiner kennt.'
]
// Every free card — the build should see the whole collection, not a slice of it.
const COLLECTION_SAMPLE_LIMIT = 2000
function buildContextNote(preferCollection) {
  const base = 'Der Nutzer baut hier ein komplett neues Deck ausschließlich per Chat auf (kein Formular) — führe ihn aktiv, warte nicht auf Bestätigung für jede einzelne Karte.'
  const collectionClause = preferCollection
    ? ' Bevorzuge Karten aus der Sammlung des Nutzers — aber NUR wenn sie strategisch wirklich passen. Bei einem Konflikt hat die beste Karte für die Strategie immer Vorrang vor "was er schon besitzt".'
    : ' Der Nutzer will hier NICHT auf seine Sammlung Rücksicht nehmen — schlage einfach die objektiv besten Karten für die Strategie vor, unabhängig davon, was er besitzt.'
  return base + collectionClause
}

export default function ChatBuilderPage({ initialCommander, initialMessage, initialBuildSpec, playerPlan } = {}) {
  const navigate = useNavigate()
  const [commander, setCommander] = useState(initialCommander || '')
  const [commanderCard, setCommanderCard] = useState(null)
  const [cards, setCards] = useState([])
  const [priceMap, setPriceMap] = useState({})
  const [collection] = useState(loadCollection)
  // The player's own plan (questionnaire) stays on top; the build's summary comes below it.
  const [strategyNote, setStrategyNote] = useState(playerPlan || '')
  const handleReply = (reply) => setStrategyNote(playerPlan ? `${playerPlan}\n\n— Zusammenfassung des Deckbaus —\n${reply}` : reply)
  const [resetKey, setResetKey] = useState(0)
  const [preferCollection, setPreferCollection] = useState(true)
  const [draftId, setDraftId] = useState(null)
  const [savedNote, setSavedNote] = useState('')

  useEffect(() => {
    if (!commander) {
      setCommanderCard(null)
      return
    }
    fetch(`/.netlify/functions/get-card-price?card=${encodeURIComponent(commander)}`)
      .then(res => (res.ok ? res.json() : null))
      .then(setCommanderCard)
      .catch(() => {})
  }, [commander])

  const namesKey = [...new Set(cards.map(c => c.name))].join('|')

  useEffect(() => {
    const names = namesKey ? namesKey.split('|') : []
    if (names.length === 0) return
    fetch('/.netlify/functions/get-card-price', {
      method: 'POST',
      body: JSON.stringify({ names })
    })
      .then(res => (res.ok ? res.json() : {}))
      .then(setPriceMap)
      .catch(() => {})
  }, [namesKey])

  const handleChatAction = (action) => {
    if (action.type === 'setCommander') {
      if (action.name) setCommander(action.name)
      return
    }

    // A full build_full_deck result — replace the whole list outright instead of funneling
    // each card through the same +N "add" semantics as a single add_card request. That was
    // the bug behind runaway counts: asking for a full rebuild a second time in the same
    // chat session silently stacked a second manabase on top of the first (basics just keep
    // incrementing; nonbasic duplicates were dropped by the existing-card guard below,
    // masking the same bug there too) instead of starting fresh.
    if (action.type === 'replaceDeck') {
      setCards((action.cards || []).map(c => ({ name: c.name, count: c.quantity, isLand: c.isLand })))
      return
    }

    const nameLower = (action.name || '').toLowerCase()
    if (!nameLower) return

    setCards(prev => {
      const existingIndex = prev.findIndex(c => c.name.toLowerCase() === nameLower)

      if (action.type === 'remove') {
        return existingIndex === -1 ? prev : prev.filter((_, i) => i !== existingIndex)
      }

      if (action.type === 'update') {
        if (existingIndex === -1 || !action.quantity) return prev
        const updated = [...prev]
        updated[existingIndex] = { ...updated[existingIndex], count: action.quantity }
        return updated
      }

      // add — increments the existing count (add_card means "one/more MORE copies",
      // not "set the count to this" — that's update_card_count's job). Overwriting here
      // was the bug behind counts silently shrinking mid-conversation. But only basic
      // lands may legally exceed 1 copy (Singleton format) — the assistant sometimes
      // re-suggests a nonbasic card across multiple build turns, so guard against that
      // silently creating an illegal 2nd copy instead of trusting it to never happen.
      if (existingIndex !== -1) {
        const updated = [...prev]
        const existing = updated[existingIndex]
        if (!BASIC_LAND_NAMES.has(existing.name)) return prev
        updated[existingIndex] = { ...existing, count: existing.count + (action.quantity || 1) }
        return updated
      }
      return [...prev, { name: action.name, count: action.quantity || 1, isLand: action.isLand }]
    })
  }

  // Owned vs. needs-buying, per card — new deck, so nothing to self-exclude (unlike
  // EditDeckPage, where a real deck's own committed copies shouldn't count against it).
  const availableQuantities = useMemo(() => getAvailableQuantities(collection), [collection])
  const availableCardNames = useMemo(
    () => getAvailableCardNames(collection).slice(0, COLLECTION_SAMPLE_LIMIT),
    [collection]
  )

  const enrichedCards = cards
    .map(c => {
      const available = availableQuantities.get(c.name)?.available || 0
      const missingCount = Math.max(c.count - available, 0)
      return {
        ...c,
        price: priceMap[c.name]?.eur || 0,
        image: priceMap[c.name]?.image,
        // The full-deck builder already knows for certain whether a card is a land (it built
        // lands/spells as separate, verified lists) — trust that over Scryfall's type_line,
        // which arrives async and can leave the count looking wrong for a moment (or longer,
        // for any name that fails to resolve) right after a big build lands all at once.
        type: c.isLand === true ? 'Land' : classifyType(priceMap[c.name]?.typeLine),
        missingCount,
        friendAvailability: missingCount > 0 ? getSecondaryAvailability(c.name) : []
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  const deckSize = cards.reduce((sum, c) => sum + c.count, 0)
  const deckTotal = enrichedCards.reduce((sum, c) => sum + c.count * c.price, 0)
  const landCount = enrichedCards.filter(c => c.type === 'Land').reduce((sum, c) => sum + c.count, 0)
  const missingCardCount = enrichedCards.reduce((sum, c) => sum + c.missingCount, 0)

  const displayGroups = TYPE_LABELS
    .map(([type, label]) => ({ type, label, cards: enrichedCards.filter(c => c.type === type) }))
    .filter(group => group.cards.length > 0)

  const handleReset = () => {
    setCards([])
    setCommander('')
    setCommanderCard(null)
    setPriceMap({})
    setStrategyNote('')
    setDraftId(null)
    setSavedNote('')
    // Remounts ChatWidget (wipes its own internal chat history too) — otherwise the model
    // still "remembers" the previous, possibly-broken build and can act on stale context.
    setResetKey(k => k + 1)
  }

  const handleOpenInEditor = () => {
    navigate('/edit-deck', {
      state: {
        commander,
        cards: cards.map(c => ({ name: c.name, count: c.count, price: priceMap[c.name]?.eur || 0, isLand: c.isLand })),
        strategyNote,
        playerPlan,
        powerLevel: initialBuildSpec?.powerLevel
      }
    })
  }

  const handleSaveDraft = () => {
    const saved = saveDraftDeck({
      id: draftId,
      name: commanderCard?.name || commander || 'Unbenannter Entwurf',
      commander,
      cards: cards.map(c => ({ name: c.name, count: c.count, price: priceMap[c.name]?.eur || 0, isLand: c.isLand })),
      strategyNote,
      playerPlan,
      powerLevel: initialBuildSpec?.powerLevel
    })
    setDraftId(saved.id)
    setSavedNote(`Gespeichert um ${new Date(saved.updatedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}, zu finden unter Decks, Entwürfe.`)
  }

  const started = Boolean(commander || cards.length)
  const size = deckSize + (commander ? 1 : 0)
  return (
    <div className="page">
      <div className="page-head">
        <h1>Deck im Gespräch bauen</h1>
        {started && <button type="button" onClick={handleReset} className="btn-secondary">Neu anfangen</button>}
      </div>
      {!started && <p className="page-lead">Erzähl, was du spielen willst. Der Assistent schlägt einen Commander vor und stellt mit dir die Karten zusammen.</p>}

      <div className={`talk ${started ? '' : 'is-new'}`}>
        <div>
          <ChatWidget
            key={resetKey}
            embedded
            commander={commander}
            cards={cards}
            onAction={handleChatAction}
            contextNote={buildContextNote(preferCollection)}
            collectionSampleNames={preferCollection ? availableCardNames : undefined}
            bulkBuild
            onReply={handleReply}
            ideas={IDEAS}
            autoSendMessage={resetKey === 0 ? initialMessage : undefined}
            autoSendBuildSpec={resetKey === 0 ? initialBuildSpec : undefined}
          />
          {collection ? (
            <label className="check">
              <input type="checkbox" checked={preferCollection} onChange={(e) => setPreferCollection(e.target.checked)} />
              <span>Karten aus meiner Sammlung bevorzugen, wenn sie zum Plan passen</span>
            </label>
          ) : (
            <p className="talk-note">Der Assistent kennt deine Sammlung noch nicht. <Link className="text-link" to="/upload">Sammlung hochladen</Link></p>
          )}
        </div>

        {started && (
          <section aria-label="Das Deck bisher">
            <header className="led-by">
              {commanderCard?.image && <CardImage name={commanderCard.name} src={commanderCard.image} alt="" />}
              <div>
                <h2>{commanderCard?.name || commander || 'Noch kein Commander'}</h2>
                <p>{size} von 100 Karten{landCount ? `, davon ${landCount} Länder` : ''}</p>
                <p>{formatEuro(deckTotal)}{cards.length ? missingCardCount ? `, ${formatCards(missingCardCount)} musst du kaufen` : ', du hast alles schon' : ''}</p>
              </div>
            </header>
            <div className="acts">
              <button type="button" onClick={handleOpenInEditor} className="btn-primary">Im Editor öffnen</button>
              <button type="button" onClick={handleSaveDraft} className="btn-secondary">{draftId ? 'Entwurf aktualisieren' : 'Als Entwurf speichern'}</button>
            </div>
            {savedNote && <p className="talk-note" role="status">{savedNote}</p>}

            {strategyNote && (
              <details className="plan">
                <summary>Spielplan</summary>
                <p>{strategyNote}</p>
              </details>
            )}

            {displayGroups.map(group => (
              <div key={group.type} className="talk-group">
                <h3>{group.label} <span className="count">{group.cards.reduce((sum, c) => sum + c.count, 0)}</span></h3>
                <ul>
                  {group.cards.map(card => (
                    <li key={card.name}>
                      <span className="talk-art">{card.image && <CardImage name={card.name} src={card.image} alt="" loading="lazy" />}</span>
                      <span>
                        <strong>{card.count > 1 ? `${card.count} × ` : ''}{card.name}</strong>
                        <span>
                          {formatEuro(card.count * card.price)}
                          {card.missingCount > 0
                            ? `, ${card.missingCount > 1 ? `${card.missingCount} fehlen dir` : 'fehlt dir'}${card.friendAvailability?.length ? ` (hat ${card.friendAvailability.map(h => h.label).join(', ')})` : ''}`
                            : ', hast du'}
                        </span>
                      </span>
                      <button type="button" onClick={() => handleChatAction({ type: 'remove', name: card.name })} className="tool" aria-label={`${card.name} entfernen`} title="Entfernen"><Icon name="close" size={16} /></button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  )
}
