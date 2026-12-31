import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { loadCollection, getAvailableQuantities } from '../lib/collection'
import { setCommanderOverride } from '../lib/commanderOverrides'
import { addAppDeck, freeDeckName } from '../lib/appDecks'
import { getDeckPreferences, setDeckPreferences } from '../lib/deckPreferences'
import Icon from '../components/Icon'
import { Stones } from '../components/LandStone'
import { useDeckCovers } from '../hooks/useDeckCovers'
import { deckLink, deckState, leaderLabel, listDecks } from '../lib/deckOverview'
import { lights } from '../lib/backdrop'
import { artCrop } from '../lib/table/decks'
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

const DEFAULT_ART = 'M117 120l26 40-26 40-26-40zM117 60v44M117 216v70'

/** One deck as a picture: whose it is, how far it is, what it is worth. `children`: what else can be done with it. */
function DeckTile({ deck, leader, colors, note, children }) {
  const { to, state: linkState } = deckLink(deck)
  const state = deckState(deck)
  const art = artCrop(leader?.image)
  return (
    <li className="deck-tile">
      <Link to={to} state={linkState} {...lights(colors, art)}>
        <span className="tile-art">
          {art ? <img src={art} alt="" loading="lazy" /> : <svg viewBox="0 0 234 328" aria-hidden="true"><path d={DEFAULT_ART} /></svg>}
        </span>
        <span className="tile-text">
          <strong>{deck.name}</strong>
          <span className="tile-who"><span>{leaderLabel(deck)}</span>{colors != null && <Stones colors={colors} />}</span>
          <span className="tile-figures">
            <span className={state.open ? 'is-open' : ''}>{state.text}</span>
            <span title={deck.kind === 'deck' ? 'Summe deiner Kaufpreise aus ManaBox' : 'Summe der Kartenpreise'}>{formatEuro(deck.value)}</span>
          </span>
          {note && <span className="tile-note">{note}</span>}
        </span>
      </Link>
      {children && <div className="tile-acts">{children}</div>}
    </li>
  )
}

export default function DecksPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [collection] = useState(loadCollection)
  const [drafts, setDrafts] = useState(loadDraftDecks)
  const listed = useMemo(() => listDecks(collection, drafts), [collection, drafts])
  const { decks: covered, leaderOf, colorsOf } = useDeckCovers(listed)
  const decks = covered.filter(deck => deck.kind === 'deck')
  const proposals = covered.filter(deck => deck.kind === 'draft')
  // Coming back from a draft's analysis: straight to the drafts.
  const draftsRef = useRef(null)
  useEffect(() => { if (location.state?.tab === 'drafts') draftsRef.current?.scrollIntoView() }, [location.state?.tab])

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
    if (!window.confirm(`Entwurf „${name || 'Unbenannt'}“ löschen? Das lässt sich nicht rückgängig machen.`)) return
    deleteDraftDeck(id)
    setDrafts(loadDraftDecks())
  }

  const tile = (deck, extra) => <DeckTile key={deck.key} deck={deck} leader={leaderOf(deck)} colors={colorsOf(deck)} {...extra} />

  return (
    <div className="page">
      <div className="page-head">
        <h1>Meine Decks</h1>
        <div className="acts">
          <button type="button" onClick={() => setShowImport(true)} className="btn-secondary">Deck importieren</button>
          <Link to="/select-commander" className="btn-primary">Neues Deck</Link>
        </div>
      </div>

      {decks.length > 0 ? (
        <ul className="deck-wall">{decks.map(deck => tile(deck))}</ul>
      ) : collection ? (
        <p className="empty">In deiner Sammlung ist noch kein Deck. Leg es in ManaBox als „Deck“ an und lade die Sammlung neu hoch, dann steht es hier.</p>
      ) : (
        <div className="empty">
          <p>Lies deine Sammlung aus ManaBox ein, dann stehen deine Decks hier.</p>
          <Link to="/upload" className="btn-secondary">Sammlung hochladen</Link>
        </div>
      )}

      <section ref={draftsRef} className="page-part" aria-labelledby="drafts-title">
        <h2 id="drafts-title">Entwürfe</h2>
        <p>{proposals.length
          ? 'Decks, an denen du noch baust. Übernimm einen Entwurf, sobald du ihn wirklich gebaut hast, dann gelten seine Karten als vergeben.'
          : 'Hier sammeln sich Decks, an denen du noch baust: selbst begonnene, von der KI vorgeschlagene und importierte.'}</p>
        {proposals.length > 0 && (
          <ul className="deck-wall">
            {proposals.map(deck => {
              const { draft } = deck
              const audit = getSavedAudit(draftStorageKey(draft.id))
              const analysed = audit && (audit.draftUpdatedAt && audit.draftUpdatedAt !== draft.updatedAt ? ', seit der Analyse geändert' : ', analysiert')
              const isEmpty = !(draft.cards || []).some(card => !card.side)
              return tile(deck, {
                note: `Stand ${formatDate(draft.updatedAt)}${analysed || ''}`,
                children: (
                  <>
                    <button type="button" className="text-link" onClick={() => navigate(`/drafts/${draft.id}/analyse`)} disabled={isEmpty}>Analysieren</button>
                    <button type="button" className="text-link" onClick={() => handlePromote(draft)} disabled={isEmpty} title="Wird ein Deck unter „Meine Decks“, deine freien Karten gelten dann als darin verbaut">Übernehmen</button>
                    <button type="button" className="tool" onClick={() => handleDeleteDraft(draft.id, draft.name || draft.commander)} aria-label={`Entwurf ${deck.name} löschen`} title="Entwurf löschen"><Icon name="trash" size={19} /></button>
                  </>
                )
              })
            })}
          </ul>
        )}
      </section>

      {showImport && <DeckImportDialog onClose={() => setShowImport(false)} onImport={handleImport} />}
    </div>
  )
}
