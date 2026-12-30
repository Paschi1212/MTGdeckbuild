import { useState, useMemo, useEffect, useRef } from 'react'
import CardAdvice from '../components/CardAdvice'
import Icon from '../components/Icon'
import Notice from '../components/Notice'
import FriendCardSearch from '../components/FriendCardSearch'
import { readApiError } from '../lib/apiError'
import ChatWidget from '../components/ChatWidget'
import { getDeckPreferences, planForPlayer, planForServer, setDeckPreferences } from '../lib/deckPreferences'
import { getSecondaryAvailability } from '../lib/secondaryCollections'
import { aiFetch, isClaudeActive, getClaudeModelLabel, formatModelId, getPendingAiJob, resumeAiJob, getBridgeTarget, cancelAiJob } from '../lib/aiMode'
import { loadCollection, buildLocationIndex, locationsFromIndex, formatCardLocations } from '../lib/collection'
import { getDeckMemory, updateDeckMemory, forgetDeckMemoryEntry } from '../lib/deckMemory'
import { getBrainMirror, refreshBrain, brainRequestFields, logToBrain } from '../lib/brain'
import { useAiMode } from '../hooks/useAiMode'
import { useAiJobProgress, describeAiProgress } from '../hooks/useAiJobProgress'
import { formatEuro } from '../lib/format'

const normalizeName = (name) => String(name || '').split('//')[0].trim().toLowerCase()
const sameCard = (a, b) => normalizeName(a) === normalizeName(b)
// "Wrexial, the Risen Deep" → "Wrexial": for buttons, where the full name is too long.
const shortName = (name) => String(name || '').split(',')[0].trim()

// Older saved plans/results don't say which commander they were made for — then their text
// has to mention the current one (a game plan is always written around the commander).
function mentionsCommander(text, commander) {
  const words = String(commander || '').split(/[\s,]+/).filter(word => word.length >= 4)
  const lower = String(text || '').toLowerCase()
  return words.some(word => lower.includes(word.toLowerCase()))
}

function planBelongsTo(savedFor, text, commander) {
  return savedFor ? sameCard(savedFor, commander) : mentionsCommander(text, commander)
}

// Embedded as the "Analyse" tab of a deck's consolidated detail page — no longer a standalone
// route. `cachedAudit`/`onAuditComplete` let the parent remember the last result across tab
// switches (so hopping to another tab and back doesn't silently re-run a real AI call), and
// `onOpenEditor`/`onBack` switch tabs on that page instead of navigating to a separate route.
// `storageKey` (default: deckName) is where the strategy correction is remembered — a draft
// passes "draft:<id>" so it never collides with a real ManaBox deck of the same name.
// `onChangeCommander`: lets the Analyse tab send the player to wherever the commander is set.
export default function DeckAuditPage({ commander, deckName, storageKey = deckName, deckCards, collectionSampleNames, powerLevel, cachedAudit, onAuditComplete, onAnalysisStart, onOpenEditor, onChangeCommander }) {
  // The remembered game plan belongs to ONE commander. It is fed into every new analysis as
  // binding — so after switching the commander (e.g. the guess said Sheoldred, the deck is
  // Wrexial) the old plan must not come along, or the analysis can never leave it.
  const deckPrefs = getDeckPreferences(storageKey)
  const rememberedStrategy = deckPrefs.strategyOverride && planBelongsTo(deckPrefs.strategyCommander, deckPrefs.strategyOverride, commander)
    ? deckPrefs.strategyOverride
    : ''
  // Only a plan the player wrote or corrected binds the next analysis. The AI's own last read is
  // kept for display, but sending it back as "confirmed by the player" made the AI repeat its
  // first guess forever (e.g. a Nekusar deck analysed around Ghyrson Starn from its 99 every time).
  const playerStrategy = deckPrefs.strategyByPlayer ? rememberedStrategy : ''

  const [audit, setAudit] = useState(cachedAudit || null)
  // The user's own collection — for where each "Aus deiner Sammlung" card is stored.
  const [collection] = useState(loadCollection)
  const locationIndex = useMemo(() => buildLocationIndex(collection), [collection])
  const [loading, setLoading] = useState(false)
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [error, setError] = useState(null)
  const [suggestionsError, setSuggestionsError] = useState(null)
  const [strategyDraft, setStrategyDraft] = useState(rememberedStrategy)
  const [editingStrategy, setEditingStrategy] = useState(false)
  // What earlier analyses led to (adds kept, cuts made) — sent along so the next analysis
  // doesn't flip-flop on them. Updated from the previous result each time a new one starts.
  const [deckMemory, setDeckMemory] = useState(() => getDeckMemory(storageKey))
  // Last known state of this deck's Obsidian note (core cards, notes) — see lib/brain.js.
  const [brainMirror, setBrainMirror] = useState(() => getBrainMirror(storageKey))
  // Re-read the note when the page opens (and once the bridge turns up), so edits made in
  // Obsidian show here before the next analysis starts.
  const bridgeReachable = useAiMode().bridge.reachable
  useEffect(() => {
    let cancelled = false
    refreshBrain(storageKey, { deck: deckName, commander }).then(mirror => { if (!cancelled) setBrainMirror(mirror) })
    return () => { cancelled = true }
  }, [storageKey, deckName, commander, bridgeReachable])

  const formatStrategy = (strategy) => strategy
    ? `Win Condition: ${strategy.winCondition}\n\nSpielplan: ${strategy.gamePlan}\n\nSchwächen: ${strategy.weaknesses}`
    : ''

  // Claude calls are remembered under these keys, so the result is picked up again if the
  // browser reloaded the page meanwhile (tablet in standby) — see aiFetch/resumeAiJob.
  const strategyJobKey = `audit:${storageKey}:strategy`
  const suggestionsJobKey = `audit:${storageKey}:suggestions`
  // What Claude is doing in each of them right now — so a long run visibly lives.
  const strategyProgress = describeAiProgress(useAiJobProgress(strategyJobKey))
  const suggestionsProgress = describeAiProgress(useAiJobProgress(suggestionsJobKey))

  // Running time while Claude works — an Opus analysis takes minutes, the suggestions too.
  const [loadingSince, setLoadingSince] = useState(null)
  const [suggestionsSince, setSuggestionsSince] = useState(null)
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!loading && !loadingSuggestions) return undefined
    const timer = setInterval(() => setTick(t => t + 1), 1000)
    return () => clearInterval(timer)
  }, [loading, loadingSuggestions])
  const clock = (since) => {
    const seconds = since ? Math.max(0, Math.floor((Date.now() - since) / 1000)) : 0
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  }
  const elapsedLabel = clock(loadingSince)

  // Each "Analysieren" starts a new run. Answers of an older run that arrive later (it was
  // still busy when the player started over) are ignored, and its jobs on the PC stopped.
  const runRef = useRef(0)

  const handleSuggestionsResponse = async (response) => {
    if (!response.ok) {
      setSuggestionsError(await readApiError(response))
      return
    }
    const data = await response.json()
    const where = (name) => formatCardLocations(locationsFromIndex(locationIndex, name))
    const fromCollection = (data.cardsToAdd || []).map(c => (where(c.name) ? `${c.name} (${where(c.name)})` : c.name))
    const toBuy = (data.cardsToBuy || []).map(c => (c.eur != null ? `${c.name} (${formatEuro(Number(c.eur))})` : c.estimatedCost ? `${c.name} (${c.estimatedCost})` : c.name))
    // Another tab of this deck already logged this result.
    if (!response.handledElsewhere) logToBrain({
      deck: deckName,
      commander,
      title: 'Vorschläge',
      lines: [
        fromCollection.length ? `Aus der Sammlung: ${fromCollection.join(', ')}` : null,
        toBuy.length ? `Zukauf: ${toBuy.join(', ')}` : null
      ]
    })
    setAudit(prev => {
      const merged = { ...prev, cardsToAdd: data.cardsToAdd, cardsToBuy: data.cardsToBuy }
      onAuditComplete?.(merged)
      return merged
    })
    if (data.parseError) {
      setSuggestionsError('Die Kaufvorschläge wurden wegen Längenlimit abgeschnitten, bevor sie fertig waren.')
    }
  }

  // cardsToAdd/cardsToBuy (the uncapped half, scanning a collection of up to 2000 names) ran
  // in the same request as the strategy read and reliably blew Netlify's 30s budget once both
  // the collection sample and the suggestion counts were uncapped. Split into two requests —
  // each with its own fresh 30s window — the same chunking idea already used for the
  // Preisgewinner scan. Phase 2 needs phase 1's "strategy" object as input, so it only starts
  // once phase 1 has actually returned one. `pending`: a remembered job to wait for instead.
  const runSuggestions = async (strategy, pending = null) => {
    const run = runRef.current
    try {
      setLoadingSuggestions(true)
      setSuggestionsSince(pending ? getPendingAiJob(suggestionsJobKey)?.startedAt || Date.now() : Date.now())
      setSuggestionsError(null)
      const response = pending ? await pending : await aiFetch('/.netlify/functions/audit-deck', {
        method: 'POST',
        body: JSON.stringify({ commander, deckName, deckCards, collectionSampleNames, strategy, phase: 'suggestions', removedCards: getDeckMemory(storageKey).removed, brainNotes: brainRequestFields(getBrainMirror(storageKey)).brainNotes })
      }, { jobKey: suggestionsJobKey, jobMeta: { commander } })
      if (run !== runRef.current) return
      await handleSuggestionsResponse(response)
    } catch (err) {
      if (err.cancelled || run !== runRef.current) return
      console.error('Error:', err)
      setSuggestionsError(err.message)
    } finally {
      if (run === runRef.current) setLoadingSuggestions(false)
    }
  }

  // context: what the logbook entry needs besides the answer — kept with a remembered job.
  const handleStrategyResponse = async (response, { engine, newlyKept = [], newlyRemoved = [], strategyOverride = null, commander: madeFor = commander }) => {
    // A result for another commander (the commander was changed while it ran) is obsolete.
    if (!sameCard(madeFor, commander)) {
      setLoading(false)
      return
    }
    if (!response.ok) {
      setError(await readApiError(response))
      setLoading(false)
      return
    }
    const data = await response.json()
    // The bridge reports the exact model that answered (e.g. "claude-opus-5-5").
    const engineModel = engine === 'claude' ? response.headers.get('X-AI-Model') : null
    const partial = { ...data, cardsToAdd: [], cardsToBuy: [], engine, engineModel, commander }
    // Another tab of this deck already logged this result.
    if (!response.handledElsewhere) logToBrain({
      deck: deckName,
      commander,
      title: `Analyse (${engine === 'claude' ? `Claude ${formatModelId(engineModel) || getClaudeModelLabel()}` : 'Gemini'})`,
      lines: [
        (newlyKept.length || newlyRemoved.length)
          ? `Seit der letzten Analyse übernommen – rein: ${newlyKept.join(', ') || '–'} · raus: ${newlyRemoved.join(', ') || '–'}`
          : null,
        data.strategy?.winCondition ? `Siegbedingung: ${data.strategy.winCondition.slice(0, 300)}` : null,
        data.strategy?.weaknesses ? `Schwächen: ${data.strategy.weaknesses.slice(0, 300)}` : null,
        `Streichen vorgeschlagen: ${(data.cardsToCut || []).map(c => `${c.name} (${String(c.reason || '').slice(0, 120)})`).join('; ') || 'nichts'}`
      ]
    })
    setAudit(partial)
    onAuditComplete?.(partial)
    // A fresh AI read (no override) is persisted too, not just an explicit manual
    // correction — otherwise running "Analysieren" once leaves nothing to show on the
    // deck's own page, since that page only ever read the remembered override.
    if (!strategyOverride) {
      const formatted = formatStrategy(data.strategy)
      setStrategyDraft(formatted)
      if (formatted) setDeckPreferences(storageKey, { strategyOverride: formatted, strategyCommander: commander, strategyByPlayer: false })
    }
    setEditingStrategy(false)
    setLoading(false)
    if (data.strategy && !data.parseError) {
      runSuggestions(data.strategy)
    }
  }

  const runAudit = async (strategyOverride) => {
    const run = ++runRef.current
    // A previous run of this deck that is still busy on the PC is replaced, not run twice.
    cancelAiJob(strategyJobKey)
    cancelAiJob(suggestionsJobKey)
    try {
      setLoading(true)
      setLoadingSince(Date.now())
      setLoadingSuggestions(false)
      setError(null)
      setSuggestionsError(null)

      // Fold the previous result into the deck memory before it gets replaced.
      const previousMemory = getDeckMemory(storageKey)
      const memory = updateDeckMemory(storageKey, audit, deckCards)
      setDeckMemory(memory)
      const newlyKept = memory.kept.filter(n => !previousMemory.kept.includes(n))
      const newlyRemoved = memory.removed.filter(n => !previousMemory.removed.includes(n))

      // The player's own notes and core cards from Obsidian (or their last mirrored state).
      const brain = await refreshBrain(storageKey, { deck: deckName, commander })
      setBrainMirror(brain)

      // Remembered with the result, so a saved analysis still says which AI wrote it.
      const engine = isClaudeActive() ? 'claude' : 'gemini'
      const context = { engine, newlyKept, newlyRemoved, strategyOverride: strategyOverride || null, commander }
      onAnalysisStart?.()
      const response = await aiFetch('/.netlify/functions/audit-deck', {
        method: 'POST',
        body: JSON.stringify({ commander, deckName, deckCards, strategyOverride, powerLevel, phase: 'strategy', keptCards: memory.kept, ...brainRequestFields(brain) })
      }, { jobKey: strategyJobKey, jobMeta: context })
      if (run !== runRef.current) return
      await handleStrategyResponse(response, context)
    } catch (err) {
      if (err.cancelled || run !== runRef.current) return
      console.error('Error:', err)
      setError(err.message)
      setLoading(false)
    }
  }

  // A Claude job still running on the PC from before a reload: wait for it again instead of
  // starting over. (Ref: React's dev double-run must not pick it up twice.)
  const resumedRef = useRef(false)
  useEffect(() => {
    if (resumedRef.current) return
    resumedRef.current = true
    // A job made for another commander is not picked up — its result would show up under this
    // one. (Changing the commander stops such jobs on the PC: DeckDetailPage.saveCommander.)
    const forThisCommander = (job) => job && (!job.meta?.commander || sameCard(job.meta.commander, commander))
    const pendingStrategy = forThisCommander(getPendingAiJob(strategyJobKey)) ? getPendingAiJob(strategyJobKey) : null
    if (pendingStrategy) {
      setLoading(true)
      setLoadingSince(pendingStrategy.startedAt)
      resumeAiJob(strategyJobKey)
        .then(response => handleStrategyResponse(response, { ...(pendingStrategy.meta || {}), engine: 'claude' }))
        .catch(err => { setError(err.message); setLoading(false) })
    } else if (forThisCommander(getPendingAiJob(suggestionsJobKey))) {
      runSuggestions(null, resumeAiJob(suggestionsJobKey))
    }
  }, [])

  // Which commander the shown result was made for (older results: judged by their game plan).
  const auditIsForOtherCommander = Boolean(audit) && (audit.commander
    ? !sameCard(audit.commander, commander)
    : Boolean(audit.strategy) && !mentionsCommander(formatStrategy(audit.strategy), commander))

  const runFreshForCommander = () => {
    setDeckPreferences(storageKey, { strategyOverride: '', strategyCommander: commander, strategyByPlayer: false })
    setStrategyDraft('')
    setEditingStrategy(false)
    runAudit()
  }

  if (!commander || !deckCards) {
    return <p className="empty">Für die Analyse fehlen Commander oder Karten.</p>
  }

  const friendSearch = (strategy) => (
    <FriendCardSearch
      commander={commander}
      deckName={deckName}
      storageKey={storageKey}
      deckCards={deckCards}
      strategy={strategy}
      onOpenEditor={onOpenEditor}
    />
  )

  if (!audit && !loading && !error) {
    return (
      <>
        <div className="empty">
          <h2>Noch nicht analysiert</h2>
          <p>
            Die Analyse liest den Spielplan aus deinen Karten und schlägt vor, was rausfliegt, was aus deiner Sammlung
            reinpasst und was sich zu kaufen lohnt. Commander ist {commander}{powerLevel ? `, Spielstärke ${powerLevel}` : ''}.
          </p>
          <div className="acts">
            <button type="button" onClick={() => runAudit(playerStrategy || undefined)} className="btn-primary">Deck analysieren</button>
            {onChangeCommander && <button type="button" onClick={onChangeCommander} className="btn-secondary">Commander oder Spielstärke ändern</button>}
          </div>
        </div>
        {friendSearch(playerStrategy || rememberedStrategy)}
      </>
    )
  }

  if (loading) {
    return (
      <div className="working" role="status">
        <span className="spinner" aria-hidden="true" />
        <div>
          <h2>Analysiere {deckName}</h2>
          <p>
            {isClaudeActive()
              ? `Claude ${getClaudeModelLabel()} prüft Kartentexte bei Scryfall und EDHREC. Das kann einige Minuten dauern.`
              : 'Das kann eine Minute dauern.'}
          </p>
          {isClaudeActive() && (
            <p>
              Läuft auf {getBridgeTarget() === 'remote' ? 'deinem PC' : 'diesem PC'} seit <span className="tabular-nums">{elapsedLabel}</span>
              {strategyProgress && <><br />Claude {strategyProgress}</>}
              {getBridgeTarget() === 'remote' && <><br />Du kannst das Gerät zwischendurch sperren, das Ergebnis wartet auf dem PC.</>}
            </p>
          )}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="empty">
        <h2>Die Analyse ist fehlgeschlagen</h2>
        <p className="job-error" role="alert">{error}</p>
        <button type="button" onClick={() => runAudit(playerStrategy || undefined)} className="btn-primary">Erneut versuchen</button>
      </div>
    )
  }

  const suggested = [...(audit?.cardsToAdd || []), ...(audit?.cardsToBuy || [])]
  const changes = suggested.length + (audit?.cardsToCut?.length || 0)
  const remembers = deckMemory.kept.length > 0 || deckMemory.removed.length > 0
  const author = audit?.engine ? (audit.engine === 'claude' ? `von Claude ${formatModelId(audit.engineModel)}`.trim() : 'von Gemini') : ''

  return (
    <div className="audit">
      {auditIsForOtherCommander && (
        <Notice role="alert" action={<button type="button" onClick={runFreshForCommander} className="btn-primary">Für {shortName(commander)} neu analysieren</button>}>
          {audit.commander
            ? <>Diese Analyse wurde für <strong>{audit.commander}</strong> erstellt, dein Commander ist jetzt <strong>{commander}</strong>.</>
            : <>Diese Analyse und ihr Spielplan drehen sich nicht um <strong>{commander}</strong>. Sie stammen vermutlich von einem anderen, geratenen Commander.</>}
          {' '}Die neue Analyse startet ohne den alten Spielplan.
        </Notice>
      )}

      <section aria-labelledby="audit-result">
        <div className="page-head">
          <h2 id="audit-result">Ergebnis {author && <span className="count">{author}</span>}</h2>
          <div className="acts">
            <button type="button" onClick={() => runAudit(playerStrategy || undefined)} className="btn-secondary"><Icon name="refresh" size={18} />Neu analysieren</button>
            <button type="button" onClick={() => onOpenEditor?.(suggested, audit?.cardsToCut)} className="btn-primary" disabled={loadingSuggestions && !changes}>
              {changes ? 'Vorschläge im Editor übernehmen' : 'Deck bearbeiten'}
            </button>
          </div>
        </div>
        {audit?.summary && <p className="audit-summary">{audit.summary}</p>}
        {audit?.parseError && <p className="job-error">Die Antwort kam unvollständig an. Starte die Analyse noch einmal.</p>}
      </section>

      <CardAdvice title="Rausnehmen" cards={audit?.cardsToCut} />

      {loadingSuggestions && (
        <div className="working is-small" role="status">
          <span className="spinner" aria-hidden="true" />
          <p>
            Suche passende Karten in deiner Sammlung und zum Kaufen …
            {isClaudeActive() && (
              <>
                {' '}Claude {getClaudeModelLabel()} braucht dafür {getClaudeModelLabel() === 'Opus' ? 'meist 4 bis 6 Minuten' : 'einige Minuten'}.<br />
                Läuft auf {getBridgeTarget() === 'remote' ? 'deinem PC' : 'diesem PC'} seit <span className="tabular-nums">{clock(suggestionsSince)}</span>
                {suggestionsProgress && <><br />Claude {suggestionsProgress}</>}
              </>
            )}
          </p>
        </div>
      )}
      {suggestionsError && !loadingSuggestions && (
        <Notice role="alert" action={<button type="button" onClick={() => runSuggestions(audit.strategy)} className="btn-secondary">Vorschläge erneut laden</button>}>{suggestionsError}</Notice>
      )}

      <CardAdvice
        title="Reinnehmen"
        hint="Hast du schon und nicht in einem anderen Deck verbaut."
        cards={audit?.cardsToAdd}
        noteOf={(card) => { const where = formatCardLocations(locationsFromIndex(locationIndex, card.name)); return where && `liegt in ${where}` }}
      />
      <CardAdvice
        title="Dazukaufen"
        hint="Fehlen in deiner Sammlung, würden das Deck aber deutlich verbessern."
        cards={audit?.cardsToBuy}
        noteOf={(card) => { const friends = getSecondaryAvailability(card.name); return friends?.length ? `hat ${friends.map(friend => friend.label).join(', ')}` : '' }}
      />

      <div className="audit-basis">
        {audit?.strategy && (
          <details className="plan" open={editingStrategy || undefined}>
            <summary>Spielplan <span>{playerStrategy ? 'von dir festgelegt' : 'so versteht die Analyse dein Deck'}</span></summary>
            {editingStrategy ? (
              <div className="setup-stack">
                <textarea value={planForPlayer(strategyDraft)} onChange={(e) => setStrategyDraft(planForServer(e.target.value))} className="text-input" rows={9} aria-label="Spielplan" />
                <div className="acts">
                  <button
                    type="button"
                    onClick={() => { setDeckPreferences(storageKey, { strategyOverride: strategyDraft, strategyCommander: commander, strategyByPlayer: true }); runAudit(strategyDraft) }}
                    className="btn-primary"
                  >
                    Mit diesem Spielplan neu analysieren
                  </button>
                  <button type="button" onClick={() => { setEditingStrategy(false); setStrategyDraft(formatStrategy(audit.strategy)) }} className="btn-secondary">Abbrechen</button>
                </div>
              </div>
            ) : (
              <>
                <p><strong>So gewinnt es:</strong> {audit.strategy.winCondition}</p>
                <p><strong>Ablauf:</strong> {audit.strategy.gamePlan}</p>
                <p><strong>Schwächen:</strong> {audit.strategy.weaknesses}</p>
                <p>
                  {playerStrategy ? 'Jede Analyse richtet sich nach deiner Fassung. ' : 'Liegt die Analyse daneben? Korrigiere den Spielplan, dann bewertet sie danach neu. '}
                  <button type="button" onClick={() => setEditingStrategy(true)} className="text-link">Spielplan ändern</button>
                  {playerStrategy && (
                    <>
                      {' '}oder{' '}
                      <button
                        type="button"
                        onClick={() => { setDeckPreferences(storageKey, { strategyOverride: '', strategyCommander: commander, strategyByPlayer: false }); runAudit() }}
                        className="text-link"
                      >
                        neu einschätzen lassen
                      </button>
                    </>
                  )}
                </p>
              </>
            )}
          </details>
        )}

        <details className="plan">
          <summary>Das fließt ein <span>{[shortName(commander), powerLevel, remembers && 'frühere Entscheidungen', brainMirror && 'Obsidian'].filter(Boolean).join(', ')}</span></summary>
          <p>
            Commander ist {commander}{powerLevel ? `, Spielstärke ${powerLevel}` : ''}.{' '}
            {onChangeCommander && <button type="button" onClick={onChangeCommander} className="text-link">Ändern</button>}
          </p>
          {brainMirror && (
            <p>
              Aus Obsidian: {brainMirror.coreCards?.length
                ? `${brainMirror.coreCards.map(card => card.name).join(', ')} ${brainMirror.coreCards.length === 1 ? 'ist als Kernkarte' : 'sind als Kernkarten'} geschützt`
                : `keine Kernkarten (dort unter Decks › ${deckName || commander} eintragen)`}
              {(brainMirror.strategy || brainMirror.notes) && ', dazu deine Notizen'}
              {brainMirror.preferences && ', deine Vorlieben'}.
              {' '}Stand {new Date(brainMirror.fetchedAt).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}.
            </p>
          )}
          {[['kept', 'Übernommen, wird nicht mehr zum Streichen vorgeschlagen'], ['removed', 'Gestrichen, wird nicht wieder vorgeschlagen']].map(([kind, title]) => deckMemory[kind].length > 0 && (
            <div key={kind} className="memory">
              <h3>{title}</h3>
              <ul className="chips">
                {deckMemory[kind].map(name => (
                  <li key={name}>
                    <button type="button" className="chip" onClick={() => setDeckMemory(forgetDeckMemoryEntry(storageKey, kind, name))} title="Freigeben: Die Analyse darf diese Karte wieder frei bewerten" aria-label={`${name} freigeben`}>
                      {name}<Icon name="close" size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </details>
      </div>

      {friendSearch(playerStrategy || (audit?.strategy ? formatStrategy(audit.strategy) : rememberedStrategy))}

      <ChatWidget
        commander={commander}
        cards={(deckCards || []).map(c => ({ name: c.name, count: c.quantity }))}
        collectionSampleNames={collectionSampleNames}
      />
    </div>
  )
}
