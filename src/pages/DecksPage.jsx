import { useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { loadCollection, getAvailableQuantities } from '../lib/collection'
import { getCommanderOverride, setCommanderOverride } from '../lib/commanderOverrides'
import { addAppDeck, freeDeckName } from '../lib/appDecks'
import { getDeckPreferences, setDeckPreferences } from '../lib/deckPreferences'
import CommanderColors from '../components/CommanderColors'
import { loadDraftDecks, deleteDraftDeck, saveDraftDeck, draftStorageKey } from '../lib/draftDecks'
import { getSavedAudit, setSavedAudit } from '../lib/deckAudit'
import DeckImportDialog from '../components/DeckImportDialog'
import { formatEuro } from '../lib/format'

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className="px-4 py-2 rounded-full text-sm font-semibold transition-colors"
      style={active
        ? { backgroundColor: 'var(--color-accent)', color: 'var(--color-bg)' }
        : { backgroundColor: 'var(--color-surface)', color: 'var(--color-text-secondary)', border: '1px solid var(--color-border)' }}
    >
      {children}
    </button>
  )
}

export default function DecksPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [tab, setTab] = useState(location.state?.tab === 'drafts' ? 'drafts' : 'decks')
  const [collection] = useState(loadCollection)
  const [drafts, setDrafts] = useState(loadDraftDecks)

  const [showImport, setShowImport] = useState(Boolean(location.state?.import))
  // Importing an externally-built deck (Archidekt, Moxfield, ManaBox, Arena …) as a draft lets
  // the Editor check it against the user's own and friends' collections.
  const handleImport = ({ name, commander, cards }) => {
    const saved = saveDraftDeck({ name, commander, cards, strategyNote: '' })
    setShowImport(false)
    navigate('/edit-deck', {
      state: { draftId: saved.id, commander: saved.commander, cards: saved.cards, strategyNote: saved.strategyNote }
    })
  }

  // A finished draft becomes a deck under "Meine Decks" (lib/appDecks.js): the player's free
  // copies count as built into it from now on, the rest stays listed as missing. The commander
  // card belongs to the deck too, as in a ManaBox deck binder. Plan and analysis come along.
  const handlePromote = (draft) => {
    const commander = (draft.commander || '').trim()
    const deckCards = (draft.cards || []).filter(card => card.name && !card.side)
    const cards = commander && !deckCards.some(card => card.name.toLowerCase() === commander.toLowerCase())
      ? [{ name: commander, count: 1 }, ...deckCards]
      : deckCards
    const available = getAvailableQuantities(collection)
    const owned = cards.reduce((sum, card) => sum + Math.min(card.count || 1, available.get(card.name)?.available || 0), 0)
    const total = cards.reduce((sum, card) => sum + (card.count || 1), 0)
    const sideCount = (draft.cards || []).filter(card => card.side).reduce((sum, card) => sum + (card.count || 1), 0)
    const name = freeDeckName(draft.name || commander || 'Deck', (collection?.decks || []).map(deck => deck.name))
    const message = [
      `„${name}“ wird ein Deck unter „Meine Decks“.`,
      `${owned} von ${total} Karten hast du frei – sie gelten dann als in diesem Deck verbaut.${total - owned ? ` ${total - owned} fehlen noch und bleiben als „fehlt“ markiert.` : ''}`,
      sideCount ? `Das Sideboard (${sideCount} ${sideCount === 1 ? 'Karte' : 'Karten'}) wird nicht übernommen.` : '',
      'Der Entwurf wird dabei zum Deck (er verschwindet aus den Entwürfen).'
    ].filter(Boolean).join('\n\n')
    if (!window.confirm(message)) return

    addAppDeck({ name, commander, cards })
    if (commander) setCommanderOverride(name, commander)
    const key = draftStorageKey(draft.id)
    const prefs = getDeckPreferences(key)
    if (Object.keys(prefs).length) setDeckPreferences(name, prefs)
    const audit = getSavedAudit(key)
    if (audit) setSavedAudit(name, audit)
    deleteDraftDeck(draft.id)
    setDrafts(loadDraftDecks())
    navigate(`/decks/${encodeURIComponent(name)}`)
  }

  const handleDeleteDraft = (id, name) => {
    if (!window.confirm(`Entwurf "${name || 'Unbenannt'}" wirklich löschen?`)) return
    deleteDraftDeck(id)
    setDrafts(loadDraftDecks())
  }

  const handleOpenDraft = (draft) => {
    navigate('/edit-deck', {
      state: {
        draftId: draft.id,
        commander: draft.commander,
        cards: draft.cards,
        strategyNote: draft.strategyNote
      }
    })
  }

  return (
    <div className="max-w-4xl mx-auto">
      <h1>🃏 Meine Decks</h1>
      <Link to="/karten-pruefen" className="card mb-6 flex items-center justify-between gap-3 hover:opacity-90" style={{ textDecoration: 'none' }}>
        <span>
          <span className="font-bold text-fg block">Neue Karten prüfen</span>
          <span className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Display geöffnet oder getauscht? Welche Karten machen welches Deck besser – und was fliegt dafür raus.</span>
        </span>
        <span aria-hidden="true" className="text-xl" style={{ color: 'var(--color-text-muted)' }}>›</span>
      </Link>

      <div className="flex gap-2 mb-6">
        <TabButton active={tab === 'decks'} onClick={() => setTab('decks')}>Decks</TabButton>
        <TabButton active={tab === 'drafts'} onClick={() => setTab('drafts')}>
          Entwürfe{drafts.length > 0 ? ` (${drafts.length})` : ''}
        </TabButton>
        <div className="ml-auto flex flex-wrap gap-2 justify-end">
          <button type="button" onClick={() => setShowImport(true)} className="btn-secondary text-sm px-4 min-h-[40px]">
            Deck importieren
          </button>
          <button
            type="button"
            onClick={() => navigate('/select-commander', { state: { step: 'manual' } })}
            className="btn-secondary text-sm px-4 min-h-[40px]"
          >
            Neues Deck selbst bauen
          </button>
        </div>
      </div>

      {tab === 'decks' && (
        !collection ? (
          <div className="card">
            <p className="text-cmd-muted mb-4">Noch keine Sammlung hochgeladen.</p>
            <button onClick={() => navigate('/upload')} className="btn-primary">
              Zum Upload
            </button>
          </div>
        ) : collection.decks.length === 0 ? (
          <div className="card">
            <p className="text-cmd-muted">
              In deiner Sammlung sind keine ManaBox-"Deck"-Binder erkannt worden — nur eine allgemeine Sammlung.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {collection.decks.map(deck => (
              <button
                key={deck.name}
                onClick={() => navigate(`/decks/${encodeURIComponent(deck.name)}`)}
                className="card-hover text-left"
              >
                <h3 className="text-lg font-bold mb-1" style={{ color: 'var(--u)' }}>{deck.name}</h3>
                {getCommanderOverride(deck.name) && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-2 min-h-[18px]">
                    <span className="text-xs text-cmd-muted truncate max-w-full">{getCommanderOverride(deck.name)}</span>
                    <CommanderColors name={getCommanderOverride(deck.name)} compact />
                  </div>
                )}
                {deck.appDeck && (
                  <p className="text-xs mb-1" style={{ color: deck.missingCount ? 'var(--gold)' : 'var(--color-text-muted)' }}>
                    Aus Entwurf übernommen{deck.missingCount ? ` · ${deck.missingCount} fehlen noch` : ''}
                  </p>
                )}
                <div className="flex justify-between text-sm text-cmd-muted">
                  <span>{deck.cardCount + (deck.missingCount || 0)} Karten</span>
                  <span style={{ color: 'var(--g)' }}>{formatEuro(deck.totalValue ?? 0)}</span>
                </div>
              </button>
            ))}
          </div>
        )
      )}

      {tab === 'drafts' && (
        drafts.length === 0 ? (
          <div className="card">
            <p className="text-cmd-muted mb-4">
              Noch keine gespeicherten Entwürfe. Bau ein Deck über "Commander" → Chat-Aufbau und klick auf "Speichern", oder hol dir eins über „Deck importieren“.
            </p>
            <button onClick={() => navigate('/select-commander')} className="btn-primary">
              🧙 Zu Commander
            </button>
          </div>
        ) : (
          <>
            <p className="text-cmd-muted text-sm mb-4">Lokal gespeicherte Deck-Entwürfe — noch nicht Teil deiner echten ManaBox-Sammlung.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {drafts.map(draft => {
                const deckOnly = (draft.cards || []).filter(c => !c.side)
                const deckSize = deckOnly.reduce((sum, c) => sum + (c.count || 1), 0)
                const deckTotal = deckOnly.reduce((sum, c) => sum + (c.count || 1) * (c.price || 0), 0)
                const savedAudit = getSavedAudit(draftStorageKey(draft.id))
                const auditOutdated = savedAudit?.draftUpdatedAt && savedAudit.draftUpdatedAt !== draft.updatedAt

                return (
                  <div key={draft.id} className="card">
                    <button onClick={() => handleOpenDraft(draft)} className="text-left w-full">
                      <h3 className="text-lg font-bold mb-1" style={{ color: 'var(--u)' }}>
                        {draft.name || draft.commander || 'Unbenannter Entwurf'}
                      </h3>
                      {draft.commander && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-2">
                          {draft.name && draft.name !== draft.commander && <span className="text-xs text-cmd-muted">Commander: {draft.commander}</span>}
                          <CommanderColors name={draft.commander} compact />
                        </div>
                      )}
                      <div className="flex justify-between text-sm text-cmd-muted mb-1">
                        <span>{deckSize} / 99 Karten</span>
                        <span style={{ color: 'var(--g)' }}>{formatEuro(deckTotal)}</span>
                      </div>
                      <p className="text-xs text-cmd-muted">Zuletzt geändert: {formatDate(draft.updatedAt)}</p>
                      {savedAudit && (
                        <p className="text-xs mt-1" style={{ color: auditOutdated ? 'var(--color-text-muted)' : 'var(--g)' }}>
                          {auditOutdated ? '📊 Analyse vorhanden (Entwurf seitdem geändert)' : '📊 Analyse vorhanden'}
                        </p>
                      )}
                    </button>
                    <div className="flex gap-2 mt-3">
                      <button onClick={() => handleOpenDraft(draft)} className="btn-secondary flex-1 text-xs px-3 py-2">
                        ✏️ Öffnen
                      </button>
                      <button
                        onClick={() => navigate(`/drafts/${draft.id}/analyse`)}
                        disabled={deckSize === 0}
                        className="btn-secondary flex-1 text-xs px-3 py-2"
                      >
                        📊 Analysieren
                      </button>
                      <button
                        onClick={() => handleDeleteDraft(draft.id, draft.name || draft.commander)}
                        className="text-xs px-3 py-2 rounded-lg"
                        style={{ color: 'var(--r)', border: '1px solid rgba(239,106,99,0.35)' }}
                      >
                        🗑️
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePromote(draft)}
                      disabled={deckSize === 0}
                      className="btn-secondary w-full mt-2 text-xs px-3 py-2"
                      title="Wird ein Deck unter „Meine Decks“ – deine freien Karten gelten dann als darin verbaut"
                    >
                      In meine Decks übernehmen
                    </button>
                  </div>
                )
              })}
            </div>
          </>
        )
      )}
      {showImport && <DeckImportDialog onClose={() => setShowImport(false)} onImport={handleImport} />}
    </div>
  )
}
