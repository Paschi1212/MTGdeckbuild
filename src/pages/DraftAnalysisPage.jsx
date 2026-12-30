import { useState, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import DeckAuditPage from './DeckAuditPage'
import CommanderSearchInput from '../components/CommanderSearchInput'
import Icon from '../components/Icon'
import Notice from '../components/Notice'
import Segmented from '../components/Segmented'
import { formatCards } from '../lib/format'
import { POWER_LEVELS } from '../lib/powerLevels'
import { getDraftDeck, saveDraftDeck, draftStorageKey } from '../lib/draftDecks'
import { loadCollection, getAvailableCardNames } from '../lib/collection'
import { getDeckPreferences, setDeckPreferences } from '../lib/deckPreferences'
import { getSavedAudit, setSavedAudit } from '../lib/deckAudit'

// Same limits/levels as a real deck's page (DeckDetailPage) — a draft gets the identical analysis.
const SAMPLE_CARD_LIMIT = 2000
const PLACEHOLDER_NAMES = new Set(['Importiertes Deck', 'Unbenannter Entwurf'])

// The analysis of a saved draft (chat-built or imported list): the same DeckAuditPage a real
// ManaBox deck uses, with the result and strategy correction stored under "draft:<id>".
export default function DraftAnalysisPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const storageKey = draftStorageKey(id)

  const [draft, setDraft] = useState(() => getDraftDeck(id))
  const [collection] = useState(loadCollection)
  const [commanderInput, setCommanderInput] = useState(draft?.commander || '')
  const [setup, setSetup] = useState(!draft?.commander)
  const [powerLevel, setPowerLevel] = useState(() => getDeckPreferences(storageKey).powerLevel || 'Semi-Casual')
  const [audit, setAudit] = useState(() => getSavedAudit(storageKey))

  const commander = draft?.commander?.trim() || ''

  // Chat-built drafts can list the commander among the cards — it's not part of the 99, and
  // neither is the sideboard.
  const deckCards = useMemo(() => (draft?.cards || [])
    .filter(c => c.name && !c.side && c.name.toLowerCase() !== commander.toLowerCase())
    .map(c => ({ name: c.name, quantity: c.count || 1 })), [draft, commander])
  const deckSize = deckCards.reduce((sum, c) => sum + c.quantity, 0)

  // Only copies NOT already built into one of the real ManaBox decks can go into a draft.
  const collectionSampleNames = useMemo(() => {
    const inDraft = new Set(deckCards.map(c => c.name))
    return getAvailableCardNames(collection)
      .filter(name => !inDraft.has(name))
      .sort((a, b) => a.localeCompare(b))
      .slice(0, SAMPLE_CARD_LIMIT)
  }, [collection, deckCards])

  const backToDrafts = () => navigate('/decks', { state: { tab: 'drafts' } })

  if (!draft) {
    return (
      <div className="page empty">
        <p>Diesen Entwurf gibt es nicht mehr.</p>
        <button type="button" onClick={backToDrafts} className="btn-primary">Zu den Entwürfen</button>
      </div>
    )
  }

  const displayName = draft.name || commander || 'Unbenannter Entwurf'

  const handleSetCommander = (name) => {
    const trimmed = (name ?? commanderInput).trim()
    if (!trimmed) return
    const keepName = draft.name && draft.name !== draft.commander && !PLACEHOLDER_NAMES.has(draft.name)
    const saved = saveDraftDeck({
      id: draft.id,
      name: keepName ? draft.name : trimmed,
      commander: trimmed,
      cards: draft.cards,
      strategyNote: draft.strategyNote
    })
    setDraft(saved)
    setCommanderInput(trimmed)
    setSetup(false)
  }

  const handlePowerLevelChange = (level) => {
    setPowerLevel(level)
    setDeckPreferences(storageKey, { powerLevel: level })
  }

  // Stamped with the draft version it was made for, so a later edit shows up as "outdated".
  const handleAuditComplete = (data) => {
    const stamped = { ...data, draftUpdatedAt: draft.updatedAt }
    setAudit(stamped)
    setSavedAudit(storageKey, stamped)
  }

  const openEditor = (cardsToAdd, cardsToCut) => navigate('/edit-deck', {
    state: {
      draftId: draft.id,
      commander,
      cards: draft.cards,
      strategyNote: getDeckPreferences(storageKey).strategyOverride || draft.strategyNote || '',
      cardsToAdd,
      cardsToCut
    }
  })

  const auditOutdated = audit?.draftUpdatedAt && audit.draftUpdatedAt !== draft.updatedAt

  return (
    <div className="page">
      <button type="button" className="back-link" onClick={backToDrafts}><Icon name="arrow" size={17} />Zu den Entwürfen</button>
      <div className="page-head">
        <div>
          <h1>{displayName}</h1>
          <p className="page-sub">Entwurf, {formatCards(deckSize + (commander ? 1 : 0))}</p>
        </div>
        <button type="button" onClick={() => openEditor()} className="btn-secondary">Im Editor öffnen</button>
      </div>

      <details className="plan" open={setup} onToggle={(event) => setSetup(event.currentTarget.open)}>
        <summary>Commander und Spielstärke <span>{commander ? `${commander}, ${powerLevel}` : 'Commander fehlt noch'}</span></summary>
        <div className="setup-stack">
          <div className="setting-row">
            <div><CommanderSearchInput value={commanderInput} onChange={setCommanderInput} onSubmit={handleSetCommander} placeholder="z. B. Magus Lucea Kane" label="Commander" className="w-full" /></div>
            <button type="button" onClick={() => handleSetCommander()} disabled={!commanderInput.trim() || commanderInput.trim() === commander} className="btn-secondary">Übernehmen</button>
          </div>
          <Segmented label="Spielstärke" value={powerLevel} options={POWER_LEVELS.map(([level, hint]) => [level, level, hint])} onChange={handlePowerLevelChange} />
        </div>
      </details>

      {auditOutdated && <Notice>Du hast den Entwurf nach dieser Analyse geändert, die Vorschläge können veraltet sein. Analysiere ihn neu für den aktuellen Stand.</Notice>}

      {!commander ? (
        <p className="empty">Leg zuerst den Commander fest, dann kann der Entwurf analysiert werden.</p>
      ) : deckCards.length === 0 ? (
        <p className="empty">Der Entwurf enthält noch keine Karten.</p>
      ) : (
        <DeckAuditPage
          key={commander}
          commander={commander}
          deckName={displayName}
          storageKey={storageKey}
          deckCards={deckCards}
          collectionSampleNames={collectionSampleNames}
          powerLevel={powerLevel}
          cachedAudit={audit}
          onAuditComplete={handleAuditComplete}
          onOpenEditor={openEditor}
          onChangeCommander={() => { setSetup(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
        />
      )}
    </div>
  )
}
