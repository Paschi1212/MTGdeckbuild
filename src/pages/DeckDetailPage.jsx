import { useState, useEffect, useMemo, useRef } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { loadCollection, getCardsForBinder, getAvailableCardNames } from '../lib/collection'
import { getCommanderOverride, setCommanderOverride } from '../lib/commanderOverrides'
import { getDeckPreferences, planForPlayer, setDeckPreferences } from '../lib/deckPreferences'
import { getSavedAudit, setSavedAudit } from '../lib/deckAudit'
import DeckHead from '../components/deck/DeckHead'
import DeckCards from '../components/deck/DeckCards'
import DeckSettings from '../components/deck/DeckSettings'
import DeckAuditPage from './DeckAuditPage'
import { getPendingAiJob, cancelAiJob } from '../lib/aiMode'
import EditDeckPage from './EditDeckPage'
import { getAppDeck, removeAppDeck } from '../lib/appDecks'
import { saveDraftDeck, draftStorageKey } from '../lib/draftDecks'
import { deckKey, rememberDeck } from '../lib/recentDecks'
import { guessCommander, identityOf } from '../lib/guessCommander'
import { artCrop } from '../lib/table/decks'
import { openSoloTable } from '../lib/table/solo'
import { formatCards, formatEuro } from '../lib/format'
import { useDeckLight } from '../hooks/useAppearance'
import { useCardInfo } from '../hooks/useCardInfo'

// Was 150 — far too small to let the AI actually consider "which of my cards would fit" for
// a real collection (observed live: ~2790 unique priced cards, only the first 150 in
// arbitrary CSV order were ever shown to it). Raised to cover realistically every collection
// while still bounding worst-case prompt size for a pathologically huge one.
const SAMPLE_CARD_LIMIT = 2000
const TABS = [
  { id: 'overview', label: 'Karten' },
  { id: 'analyse', label: 'Analyse' },
  { id: 'editor', label: 'Bearbeiten' }
]

export default function DeckDetailPage() {
  const { deckName: encodedDeckName } = useParams()
  const deckName = decodeURIComponent(encodedDeckName)
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => rememberDeck(deckKey(deckName)), [deckName])

  const [collection] = useState(loadCollection)
  const initialOverride = getCommanderOverride(deckName)
  const [commander, setCommander] = useState(initialOverride)
  const [savedOverride, setSavedOverride] = useState(initialOverride)
  // "Weak card" means something different in a Casual precon upgrade than in a
  // Competitive/cEDH list — remembered per deck so it's set once, not re-picked every audit.
  const [powerLevel, setPowerLevel] = useState(() => getDeckPreferences(deckName).powerLevel || 'Semi-Casual')

  // Übersicht / Analyse / Editor live as tabs on one page instead of three separate routes —
  // "view, analyze, edit" is one task, not three. auditResult is cached here (not inside
  // DeckAuditPage) so switching away and back to the Analyse tab doesn't silently re-run a
  // real AI call; editorHandoff carries an Analyse result's suggestions into the Editor tab.
  // An analysis still running on the PC (page reloaded meanwhile, e.g. tablet standby) opens
  // straight on the Analyse tab, where it is picked up again.
  const [activeTab, setActiveTab] = useState(() => (getPendingAiJob(`audit:${deckName}:strategy`) || getPendingAiJob(`audit:${deckName}:suggestions`) ? 'analyse' : TABS.some(tab => tab.id === location.state?.tab) ? location.state.tab : 'overview'))
  // Hydrated from localStorage, not just in-memory — otherwise a page reload (not just a
  // tab switch within the session) silently lost the last analysis, forcing a re-run even
  // though nothing about the deck changed.
  const [auditResult, setAuditResult] = useState(() => getSavedAudit(deckName))
  const [editorHandoff, setEditorHandoff] = useState(null)

  // The commander right now — a result can arrive from an older render (a job that was still
  // running when the commander was changed) and must be compared with this, not with its own.
  const commanderRef = useRef(commander)
  commanderRef.current = commander
  const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()

  const handleAuditComplete = (data) => {
    // A result made for another commander neither replaces this one's analysis nor switches the
    // commander back (that is how a late Olivia result reset a deck changed to Strefan).
    if (data.commander && !sameName(data.commander, commanderRef.current)) return
    setAuditResult(data)
    setSavedAudit(deckName, data)
  }

  // Analysing with a commander confirms it — no separate "Merken" needed for that.
  const confirmCommanderForAnalysis = () => {
    const current = commanderRef.current.trim()
    if (current && current !== savedOverride) saveCommander(current)
  }

  const handlePowerLevelChange = (value) => {
    setPowerLevel(value)
    setDeckPreferences(deckName, { powerLevel: value })
  }

  // Set once a user has corrected/confirmed the AI's strategy read on the Deck-Analyse tab —
  // surfaced here too so it's visible without switching to Analyse.
  const rememberedStrategy = getDeckPreferences(deckName).strategyOverride || ''
  const strategyByPlayer = Boolean(getDeckPreferences(deckName).strategyByPlayer)

  const deckCards = useMemo(() => getCardsForBinder(collection, deckName), [collection, deckName])

  const cards = useMemo(() => deckCards.map(card => ({ name: card.name, count: card.quantity || 1, scryfallId: card.scryfallId || '', price: card.purchasePrice || 0, missing: card.missing })), [deckCards])
  const { infoOf, ready } = useCardInfo(cards)

  // Taken over from a draft (not a ManaBox deck): it can go back to being a draft.
  const appDeck = getAppDeck(deckName)
  const missingCards = deckCards.filter(c => c.missing)
  const backToDraft = () => {
    if (!window.confirm(`„${deckName}“ wieder zum Entwurf machen? Die Karten gelten dann wieder als frei in deiner Sammlung.`)) return
    const saved = saveDraftDeck({
      name: deckName,
      commander: savedOverride || appDeck.commander || '',
      cards: appDeck.cards.map(card => ({ name: card.name, count: card.count, price: card.price || 0, ...(card.scryfallId ? { scryfallId: card.scryfallId } : {}) })),
      strategyNote: getDeckPreferences(deckName).strategyOverride || ''
    })
    const prefs = getDeckPreferences(deckName)
    if (Object.keys(prefs).length) setDeckPreferences(draftStorageKey(saved.id), prefs)
    const audit = getSavedAudit(deckName)
    if (audit) setSavedAudit(draftStorageKey(saved.id), audit)
    removeAppDeck(deckName)
    navigate('/decks', { state: { tab: 'drafts' } })
  }

  // Nobody named a commander yet: the likely one, read from the cards.
  useEffect(() => {
    if (ready && !commanderRef.current.trim()) setCommander(guessCommander(cards, infoOf, deckName))
  }, [ready, cards, infoOf, deckName])
  const inDeck = cards.find(card => sameName(card.name, commander) || sameName(card.name.split(' // ')[0], commander))
  const elsewhere = useCardInfo(useMemo(() => (commander && !inDeck ? [{ name: commander }] : []), [commander, inDeck]))
  const leader = commander ? (inDeck ? infoOf(inDeck) : elsewhere.infoOf({ name: commander })) : null
  useDeckLight(artCrop(leader?.image), leader ? identityOf(leader).join('') : '')
  const [settingsOpen, setSettingsOpen] = useState(false)

  // A new commander makes analyses still running for the old one worthless: stop them on the PC.
  const saveCommander = (name) => {
    for (const key of [`audit:${deckName}:strategy`, `audit:${deckName}:suggestions`]) {
      const job = getPendingAiJob(key)
      if (job && !sameName(job.meta?.commander, name)) cancelAiJob(key)
    }
    setCommanderOverride(deckName, name)
    setSavedOverride(name)
  }
  const chooseCommander = (name) => {
    setCommander(name)
    saveCommander(name)
  }

  // Available (not already committed to a DIFFERENT deck) and not already in this one — don't
  // suggest adding a card that's either already here or physically used elsewhere.
  const collectionSampleNames = useMemo(() => {
    const deckCardNames = new Set(deckCards.map(c => c.name))
    return getAvailableCardNames(collection, deckName)
      .filter(name => !deckCardNames.has(name))
      .sort((a, b) => a.localeCompare(b))
      .slice(0, SAMPLE_CARD_LIMIT)
  }, [collection, deckName, deckCards])

  const deckCardsForAnalyze = useMemo(() => deckCards.map(c => ({ name: c.name, quantity: c.quantity })), [deckCards])

  if (!collection) {
    return (
      <div className="page empty">
        <p>Du hast noch keine Sammlung hochgeladen.</p>
        <button type="button" onClick={() => navigate('/upload')} className="btn-primary">Sammlung hochladen</button>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="section-tabs" role="tablist" aria-label="Deck">
        {TABS.map(tab => (
          <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)}>{tab.label}</button>
        ))}
        {activeTab !== 'overview' && <span className="section-name">{deckName}</span>}
      </div>

      {activeTab === 'overview' && (
        <>
          <DeckHead
            name={deckName}
            commander={commander}
            guessed={!savedOverride}
            reading={!ready}
            leader={leader}
            cards={cards}
            toBuy={missingCards.reduce((sum, card) => sum + card.quantity, 0)}
            value={cards.reduce((sum, card) => sum + (card.price || infoOf(card)?.eur || 0) * card.count, 0)}
            infoOf={infoOf}
            ready={ready || cards.every(card => infoOf(card))}
            onConfirm={() => saveCommander(commander)}
            onSettings={() => setSettingsOpen(true)}
            onTest={() => openSoloTable({ label: deckName, commander, cards: cards.filter(card => card !== inDeck).map(({ name, count, scryfallId }) => ({ name, count, scryfallId })) })}
          />
          {rememberedStrategy && (
            <details className="plan">
              <summary>Spielplan <span>{strategyByPlayer ? 'von dir festgelegt' : 'aus der letzten Analyse'}</span></summary>
              <p>{planForPlayer(rememberedStrategy)}</p>
              <p>
                {strategyByPlayer ? 'Jede Analyse richtet sich danach.' : 'Die nächste Analyse liest ihn neu aus den Karten, außer du legst ihn selbst fest.'}{' '}
                <button type="button" className="text-link" onClick={() => setActiveTab('analyse')}>In der Analyse ändern</button>
              </p>
            </details>
          )}
          {missingCards.length > 0 && (
            <details className="plan">
              <summary>
                Noch zu kaufen
                <span>
                  {formatCards(missingCards.reduce((sum, card) => sum + card.quantity, 0))}, {formatEuro(missingCards.reduce((sum, card) => sum + card.quantity * (card.purchasePrice || 0), 0))}
                </span>
              </summary>
              <p>{missingCards.map(card => (card.quantity > 1 ? `${card.quantity} ${card.name}` : card.name)).join(', ')}</p>
            </details>
          )}
          <DeckCards cards={cards} infoOf={infoOf} ready={ready} />
        </>
      )}

      {settingsOpen && (
        <DeckSettings
          deckName={deckName}
          commander={commander}
          remembered={savedOverride}
          cardNames={collection?.uniqueCardNames || []}
          powerLevel={powerLevel}
          onCommander={chooseCommander}
          onPowerLevel={handlePowerLevelChange}
          onBackToDraft={appDeck ? backToDraft : undefined}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {activeTab === 'analyse' && (
        commander.trim() ? (
          <DeckAuditPage
            commander={commander.trim()}
            deckName={deckName}
            deckCards={deckCardsForAnalyze}
            collectionSampleNames={collectionSampleNames}
            powerLevel={powerLevel}
            cachedAudit={auditResult}
            onAuditComplete={handleAuditComplete}
            onAnalysisStart={confirmCommanderForAnalysis}
            onOpenEditor={(cardsToAdd, cardsToCut) => {
              setEditorHandoff({ cardsToAdd, cardsToCut })
              setActiveTab('editor')
            }}
            onChangeCommander={() => setSettingsOpen(true)}
          />
        ) : (
          <div className="empty">
            <p>{ready ? 'Die Analyse braucht den Commander dieses Decks.' : 'Lese die Karten des Decks …'}</p>
            {ready && <button type="button" className="btn-secondary" onClick={() => setSettingsOpen(true)}>Commander festlegen</button>}
          </div>
        )
      )}

      {activeTab === 'editor' && (
        <EditDeckPage
          deckName={deckName}
          commander={commander.trim()}
          cardsToAdd={editorHandoff?.cardsToAdd}
          cardsToCut={editorHandoff?.cardsToCut}
          onBack={() => setActiveTab('overview')}
        />
      )}
    </div>
  )
}
