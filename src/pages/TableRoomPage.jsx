import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useLobby, hostingSettings, forgetHosting, rememberHosting } from '../lib/table/lobby'
import { useGame, loadGameRecord, saveGameRecord, nextTurn, nextStep, stepLabel, isCombatStep } from '../lib/table/game'
import ExtraTurnMenu from '../components/table/ExtraTurnMenu'
import { loadOwnDecks, fetchBorrowedDecks, groupDecksByOwner, loadCommanderCard, deckCardCount, artCrop } from '../lib/table/decks'
import { firstName, rememberPlayers } from '../lib/table/players'
import PlayerDetails from '../components/table/PlayerDetails'
import GameLog from '../components/table/GameLog'
import OpponentBoard from '../components/table/OpponentBoard'
import MyArea from '../components/table/MyArea'
import { HoverPreview } from '../components/table/TableCard'
import { useOwnBoards } from '../lib/table/board'
import { OrderList, TurnOrderButton } from '../components/table/TurnOrder'
import PhaseBar from '../components/table/PhaseBar'
import PhaseRail from '../components/table/PhaseRail'
import BoardZoom from '../components/table/BoardZoom'
import CleanupDiscard, { MAX_HAND_SIZE } from '../components/table/CleanupDiscard'
import TableTimer from '../components/table/TableTimer'
import CardLightbox from '../components/table/CardLightbox'
import Icon from '../components/Icon'
import ModePicker, { GAME_MODES, modeLabel } from '../components/table/ModePicker'
import { MIN_PLAYERS as TREACHERY_MIN, MAX_PLAYERS as TREACHERY_MAX, treacheryOutcome } from '../lib/table/treachery'
import TreacheryPanel from '../components/table/TreacheryPanel'
import ReactionPicker from '../components/table/ReactionPicker'
import ReactionLayer from '../components/table/ReactionLayer'
import { reactionsMuted } from '../lib/table/reactions'
import { getTableLook, subscribeAppearance } from '../lib/appearance'
import ArenaCombat from '../components/table/ArenaCombat'
import SpellStack from '../components/table/SpellStack'
import { findCard, transferCard } from '../lib/table/board'
import { isLand } from '../lib/table/combat'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useDialog } from '../hooks/useDialog'
import { useTheme } from '../hooks/useTheme'
import { useDeckLeaders } from '../hooks/useDeckLeaders'
import DeckLeader from '../components/DeckLeader'

// Where a turn runs on by itself (see GameView): untap → upkeep → draw → main phase 1.
const AUTO_NEXT_STEP = { untap: 'upkeep', upkeep: 'draw', draw: 'main1' }
const STEP_PAUSE_MS = 700
// "An jeder Phase halten" — this player's choice on this device.
const MANUAL_STEPS_KEY = 'mtg_table_manual_steps'

// /spieltisch/:lobbyId — the lobby until the host starts, then the game for everyone.
export default function TableRoomPage({ user }) {
  const { lobbyId } = useParams()
  const me = useMemo(() => ({ playerId: user.playerId, name: firstName(user.name) }), [user])
  const [phase, setPhase] = useState(() => (loadGameRecord(lobbyId) ? 'game' : 'lobby'))

  if (phase === 'game') return <GameView lobbyId={lobbyId} me={me} />
  return <LobbyView lobbyId={lobbyId} me={me} onStarted={() => setPhase('game')} onSpectate={() => setPhase('game')} />
}

// ── Lobby ─────────────────────────────────────────────────────────────────────────────────

function CommanderThumb({ image, size = 'md' }) {
  const art = artCrop(image)
  const cls = size === 'sm' ? 'w-10 h-7' : 'w-14 h-10'
  return art
    ? <img src={art} alt="" className={`${cls} object-cover flex-shrink-0`} style={{ borderRadius: 4 }} />
    : <span className={`${cls} flex-shrink-0`} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 4 }} />
}

function LobbyView({ lobbyId, me, onStarted, onSpectate }) {
  const navigate = useNavigate()
  const [hosting, setHosting] = useState(() => hostingSettings(lobbyId))
  const own = useMemo(() => loadOwnDecks(), [])
  const [borrowed, setBorrowed] = useState([])
  const [deckKey, setDeckKey] = useState('')
  const [commanderCard, setCommanderCard] = useState(null)
  const [copied, setCopied] = useState(false)
  const [waitedLong, setWaitedLong] = useState(false)
  const { decks, choose: chooseCommander } = useDeckLeaders(useMemo(() => [...own.decks, ...borrowed], [own, borrowed]))
  const selected = decks.find(deck => deck.key === deckKey) || null

  // Friends' decks: free unless their owner locked them, and they change (a deck edited, a
  // new player at the table) — keep the list current.
  const refreshBorrowed = () => fetchBorrowedDecks().then(setBorrowed)
  useEffect(() => {
    refreshBorrowed()
    const timer = setInterval(refreshBorrowed, 20000)
    window.addEventListener('focus', refreshBorrowed)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refreshBorrowed)
    }
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => setWaitedLong(true), 6000)
    return () => clearTimeout(timer)
  }, [])

  const handleStart = (payload) => {
    const mySeat = payload.seats.find(seat => seat.playerId === me.playerId)
    saveGameRecord(lobbyId, {
      seats: payload.seats,
      startedAt: payload.startedAt,
      mode: payload.gameMode || 'standard',
      events: [],
      // The full list of the deck this player brought — for the card table (step 2).
      myDeck: mySeat && selected ? { label: selected.label, commander: selected.commander, cards: selected.cards } : null
    })
    forgetHosting(lobbyId)
    onStarted()
  }

  const { members, status, mine, update, start, host, lobby } = useLobby(lobbyId, me, { hosting, onStart: handleStart })

  useEffect(() => { rememberPlayers(members, me.playerId) }, [members, me.playerId])
  // Someone new at the table: both sides remember each other and sync that (about a second),
  // then each other's decks are free to pick — fetch them without waiting for the next round.
  const memberIds = members.map(member => member.playerId).sort().join(',')
  useEffect(() => {
    if (!memberIds) return undefined
    const timer = setTimeout(refreshBorrowed, 4000)
    return () => clearTimeout(timer)
  }, [memberIds])
  const deckGroups = useMemo(() => groupDecksByOwner(decks, memberIds.split(',')), [decks, memberIds])

  // Picking a deck: show its commander and tell the others (without the card list).
  useEffect(() => {
    let cancelled = false
    setCommanderCard(null)
    if (!selected) { update({ deck: null, ready: false }); return undefined }
    loadCommanderCard(selected.commander).then(card => {
      if (cancelled) return
      setCommanderCard(card)
      update({
        deck: {
          label: selected.label,
          source: selected.source,
          ownerName: selected.ownerName || null,
          commander: card?.name || selected.commander || '',
          commanderImage: card?.image || null,
          colorIdentity: card?.colorIdentity || [],
          count: deckCardCount(selected)
        },
        ready: false
      })
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckKey, selected?.commander])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked — the address bar has the link too.
    }
  }

  const leave = () => {
    forgetHosting(lobbyId)
    navigate('/spieltisch')
  }

  const isHost = Boolean(hosting)
  const maxPlayers = lobby?.maxPlayers || hosting?.maxPlayers || 6
  const myIndex = members.findIndex(member => member.playerId === me.playerId)
  const overCapacity = myIndex >= maxPlayers
  const readyCount = members.filter(member => member.ready).length
  const canReady = Boolean(selected && (commanderCard?.name || selected.commander) && deckCardCount(selected) > 0)
  // The game mode: the host chose it when opening the lobby and can still change it here.
  const gameMode = (isHost ? hosting?.gameMode : lobby?.gameMode) === 'treachery' ? 'treachery' : 'standard'
  const setGameMode = (mode) => {
    const next = { ...hosting, gameMode: mode, maxPlayers: mode === 'treachery' ? Math.max(hosting.maxPlayers || 4, TREACHERY_MIN) : hosting.maxPlayers }
    rememberHosting(lobbyId, next)
    setHosting(next)
  }
  const seatedReady = Math.min(readyCount, maxPlayers)
  const treacheryBlocked = gameMode === 'treachery' && (seatedReady < TREACHERY_MIN || seatedReady > TREACHERY_MAX)

  // Nobody hosts this lobby (any more): wrong link, host left, or the game already runs.
  if (!isHost && !host && waitedLong && status === 'SUBSCRIBED') {
    return (
      <div className="page is-text">
        <h1>Lobby nicht gefunden</h1>
        <p className="page-lead">
          Der Gastgeber hat diese Lobby verlassen, oder die Partie läuft schon. Dann kannst du zuschauen.
        </p>
        <div className="acts">
          <button type="button" onClick={onSpectate} className="btn-primary">Zuschauen</button>
          <Link to="/spieltisch" className="btn-secondary">Zu den offenen Lobbys</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="page lobby">
      <div className="page-head">
        <div>
          <h1>{lobby?.name || hosting?.name || 'Lobby'}</h1>
          <p>{lobby?.hostName ? `Gastgeber: ${lobby.hostName}` : 'Verbinde …'}{lobby?.private && ', privat: nur wer den Link hat, findet sie'}</p>
        </div>
        <button type="button" onClick={leave} className="btn-secondary">Lobby verlassen</button>
      </div>

      <div className="ways">
        <section className="panel" aria-labelledby="lobby-table">
          <div className="panel-head">
            <h2 id="lobby-table">Am Tisch</h2>
            <span>{Math.min(members.length, maxPlayers)} von {maxPlayers} Plätzen</span>
          </div>
          {members.length === 0 ? (
            <p>Verbinde …</p>
          ) : (
            <ul className="seat-list">
              {members.map((member, index) => (
                <li key={member.playerId} className={index >= maxPlayers ? 'is-off' : ''}>
                  <CommanderThumb image={member.deck?.commanderImage} />
                  <span>
                    <strong>{member.name}{member.playerId === me.playerId ? ' (du)' : ''}</strong>
                    <span>
                      {member.deck
                        ? <>{member.deck.commander || 'ohne Commander'}, {member.deck.label}{member.deck.ownerName && ` (geliehen von ${member.deck.ownerName})`}</>
                        : 'wählt noch ein Deck'}
                    </span>
                  </span>
                  <em className={index < maxPlayers && member.ready ? 'is-ready' : ''}>
                    {index < maxPlayers && member.ready && <Icon name="check" size={17} />}
                    {index >= maxPlayers ? 'kein Platz' : member.ready ? 'bereit' : 'nicht bereit'}
                  </em>
                </li>
              ))}
              {members.length < maxPlayers && (
                <li>
                  <span><strong>{maxPlayers - members.length === 1 ? 'Noch ein Platz frei' : `Noch ${maxPlayers - members.length} Plätze frei`}</strong><span>Schick deinen Mitspielern den Link zu dieser Lobby.</span></span>
                  <button type="button" onClick={copyLink} className="btn-secondary"><Icon name={copied ? 'check' : 'link'} size={18} />{copied ? 'Link kopiert' : 'Link kopieren'}</button>
                </li>
              )}
            </ul>
          )}

          <div className="lobby-mode">
            <h3>Spielmodus{!isHost && <span>, legt der Gastgeber fest</span>}</h3>
            {isHost ? <ModePicker value={gameMode} onChange={setGameMode} /> : <p><strong>{modeLabel(gameMode)}</strong> {GAME_MODES.find(mode => mode.key === gameMode)?.hint}</p>}
          </div>

          {isHost && (
            <div className="lobby-start">
              <button type="button" onClick={start} disabled={readyCount < 2 || treacheryBlocked} className="btn-primary">
                Partie starten{readyCount >= 2 ? ` (${Math.min(readyCount, maxPlayers)} Spieler)` : ''}
              </button>
              <p>
                {treacheryBlocked
                  ? `Treachery braucht ${TREACHERY_MIN} bis ${TREACHERY_MAX} bereite Spieler gerade sind es ${seatedReady}.`
                  : readyCount < 2
                  ? 'Sobald mindestens zwei Spieler bereit sind, kannst du starten.'
                  : readyCount < members.length ? 'Wer nicht bereit ist, schaut zu.' : 'Alle sind bereit. Die Sitzreihenfolge wird ausgelost.'}
              </p>
            </div>
          )}
          {!isHost && host && (
            <p className="lobby-start">{lobby?.hostName || 'Der Gastgeber'} startet die Partie, sobald alle bereit sind.</p>
          )}
        </section>

        <section className="panel lobby-deck" aria-labelledby="lobby-deck">
          <h2 id="lobby-deck">Dein Deck</h2>
          {overCapacity && (
            <p className="job-error">Die Lobby ist voll. Du kannst zuschauen, sobald die Partie läuft.</p>
          )}
          {decks.length === 0 ? (
            <p>
              Du hast hier noch kein Deck. <Link to="/upload" className="text-link">Sammlung hochladen</Link> oder warte kurz:
              Wenige Sekunden nachdem ihr zusammen in der Lobby seid, erscheinen hier die Decks deiner Mitspieler.
            </p>
          ) : (
            <select
              value={deckKey}
              onChange={(e) => setDeckKey(e.target.value)}
              className="text-input"
              aria-label="Deck wählen"
            >
              <option value="">Deck wählen …</option>
              {deckGroups.map(group => (
                <optgroup key={group.key} label={group.label}>
                  {group.decks.map(deck => (
                    <option key={deck.key} value={deck.key}>
                      {deck.label}{deck.commander ? ` – ${deck.guessed ? 'vermutlich ' : ''}${deck.commander}` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}

          {selected && (
            <div className="flex items-center gap-3">
              <CommanderThumb image={commanderCard?.image} />
              <div className="min-w-0 text-sm">
                <div className="text-fg">{selected.guessed || !selected.commander ? <DeckLeader deck={selected} onChoose={chooseCommander} /> : <span className="font-semibold">{commanderCard?.name || selected.commander}</span>}</div>
                <div style={{ color: 'var(--color-text-muted)' }}><span className="tabular-nums">{deckCardCount(selected)}</span> Karten</div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => update({ ready: !mine.ready })}
            disabled={!canReady || overCapacity}
            className={mine.ready ? 'btn-secondary' : 'btn-primary'}
          >
            {mine.ready ? 'Doch nicht bereit' : 'Bereit'}
          </button>
        </section>
      </div>
    </div>
  )
}

/**
 * Treachery: the identities as a window over the table. The panel stays mounted while closed — it
 * announces your key, checks unveiled identities and unveils yours when you leave the game.
 */
function IdentitiesWindow({ open, onClose, children }) {
  const box = useDialog(onClose, open)
  return (
    <div className={open ? 'fixed inset-0 z-[60] flex items-center justify-center p-4' : 'hidden'} style={{ background: 'rgba(8,8,10,0.7)' }} onClick={onClose}>
      <div ref={box} role="dialog" aria-modal={open ? 'true' : undefined} aria-label="Treachery-Identitäten" tabIndex={-1} className="w-full max-w-3xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {children}
        <button type="button" onClick={onClose} className="btn-secondary w-full min-h-[44px]">Zum Tisch</button>
      </div>
    </div>
  )
}

// ── Game ──────────────────────────────────────────────────────────────────────────────────

function GameView({ lobbyId, me }) {
  // Vollbild: browser fullscreen and the site's header and banners hidden (html.table-focus).
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('table-focus', focus)
    if (focus && !document.fullscreenElement) root.requestFullscreen?.().catch(() => {})
    if (!focus && document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    return () => root.classList.remove('table-focus')
  }, [focus])
  useEffect(() => {
    // Esc leaves the browser's fullscreen — the focus view goes with it.
    const onChange = () => { if (!document.fullscreenElement) setFocus(false) }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  // Holztisch / Grüner Filz / Standard — chosen under Einstellungen (src/themes.css).
  const [tableLook, setTableLook] = useState(getTableLook)
  useEffect(() => subscribeAppearance(() => setTableLook(getTableLook())), [])
  const navigate = useNavigate()
  const { record, state, online, status, dispatch, boards: publicBoards, publishBoard, practice, reactions, sendReaction } = useGame(lobbyId, me)
  const [othersMuted, setOthersMuted] = useState(reactionsMuted)
  const warnOnClose = Boolean(record && !record.solo)
  // Closing or reloading the tab mid-game asks first. Nothing is lost either way: the game stays
  // in this browser and continues under "Deine Partien" on the game table page.
  useEffect(() => {
    if (!warnOnClose) return undefined
    const warn = (event) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [warnOnClose])
  // From 1024 px everyone's board side by side; below, one of the others at a time (tabs).
  const wide = useMediaQuery('(min-width: 1024px)')
  const roomy = useMediaQuery('(min-width: 1280px)')
  const [otherId, setOtherId] = useState(null) // the board shown on a narrow screen
  const { theme, toggle: toggleTheme } = useTheme()
  const [showTools, setShowTools] = useState(false)
  const toolsRef = useRef(null)
  useEffect(() => {
    if (!showTools) return undefined
    const onDown = (event) => { if (!toolsRef.current?.contains(event.target)) setShowTools(false) }
    const onKey = (event) => { if (event.key === 'Escape') setShowTools(false) }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey) }
  }, [showTools])
  const [showIdentities, setShowIdentities] = useState(true) // Treachery: open until everyone knows theirs
  const [waitedLong, setWaitedLong] = useState(false)
  const [detailsFor, setDetailsFor] = useState(null)
  const [zoomFor, setZoomFor] = useState(null) // another player's board, big
  const [cleanupFor, setCleanupFor] = useState(null) // the seat discarding down to seven before passing
  const [shownCard, setShownCard] = useState(null) // one card big ("Groß anzeigen", right-click)
  const [showLog, setShowLog] = useState(() => window.innerWidth >= 1600)
  const [preview, setPreview] = useState(null)
  const seats = useMemo(() => record?.seats || [], [record])

  // The boards this browser plays: your seat online — every seat on the practice table.
  const controlled = useMemo(() => (practice
    ? seats.map(seat => ({ playerId: seat.playerId, deck: record?.decks?.[seat.playerId] }))
    : seats.filter(seat => seat.playerId === me.playerId).map(seat => ({ playerId: seat.playerId, deck: record?.myDeck }))
  ), [practice, seats, record, me.playerId])

  // Arena mode online: a spell cast for free by cascade is a spell the others may answer too.
  const castsOnStack = useRef(false)
  castsOnStack.current = Boolean(state.arena && !practice)
  const onAction = useCallback((owner, result) => {
    if (result.note) dispatch('note', { text: result.note, by: owner })
    if (result.castFree && castsOnStack.current) dispatch('cast', { owner, card: result.castFree })
    // Casting the commander from the command zone: the next cast costs 2 more.
    if (result.castCommander) dispatch('tax', { target: owner, delta: 2, by: owner })
    // A borrowed card left the battlefield: it goes to its owner's zone (their board puts it there).
    if (result.handOff) {
      const { to, zone, at, card } = result.handOff
      dispatch('control', { from: owner, to, zone, ...(at ? { at } : {}), card, by: owner })
    }
  }, [dispatch])
  const { boards: ownBoards, act, undo, undoable, applyTransfers } = useOwnBoards(lobbyId, controlled, { publish: publishBoard, onAction })
  // Cards changing hands (gain control, give back …): each board this browser runs applies its side.
  useEffect(() => { applyTransfers(state.transfers) }, [state.transfers, applyTransfers])

  // The automatic part of a turn, done by the browser that runs the active board — like MTG
  // Arena: untap at the start, then (unless manual mode is on) on through upkeep and draw by
  // itself, drawing on the way (the starting player of a two-player game skips the first
  // draw — rule 103.7), and stop in main phase 1. Each step stays up a moment, so everyone
  // sees the turn go by. Manual mode still untaps and draws, but waits for "Weiter" at every
  // step. Remembered per turn, so a reload never untaps or draws twice, and jumping back to a
  // step stays there.
  const autoKey = `mtg_table_auto:${lobbyId}`
  const handled = useRef(null)
  if (!handled.current) {
    try { handled.current = new Set(JSON.parse(localStorage.getItem(autoKey) || '[]')) } catch { handled.current = new Set() }
  }
  const [manualSteps, setManualSteps] = useState(() => {
    try { return localStorage.getItem(MANUAL_STEPS_KEY) === '1' } catch { return false }
  })
  const toggleManualSteps = () => setManualSteps(on => {
    try { localStorage.setItem(MANUAL_STEPS_KEY, on ? '0' : '1') } catch {}
    return !on
  })
  const { turn } = state
  const runsActiveBoard = controlled.some(seat => seat.playerId === turn.player)
  useEffect(() => {
    if (state.phase !== 'playing' || !turn.auto || !turn.key || !runsActiveBoard) return undefined
    const remember = (key) => {
      handled.current.add(key)
      try { localStorage.setItem(autoKey, JSON.stringify([...handled.current].slice(-200))) } catch {}
    }

    const actionKey = `${turn.key}:${turn.step}`
    if ((turn.step === 'untap' || turn.step === 'draw') && !handled.current.has(actionKey)) {
      remember(actionKey)
      if (turn.step === 'untap') act(turn.player, { type: 'untapAll', silent: true }, { auto: true })
      else if (turn.firstTurn && seats.length === 2) dispatch('note', { text: 'überspringt das erste Ziehen (Startspieler im Zweierspiel)', by: turn.player })
      else act(turn.player, { type: 'draw', count: 1 }, { auto: true })
    }

    // Sagas: a lore counter each as the first main phase begins (rule 714.3b) — once per turn.
    const loreKey = `${turn.key}:lore`
    if (turn.step === 'main1' && !handled.current.has(loreKey)) {
      remember(loreKey)
      act(turn.player, { type: 'loreTick' }, { auto: true })
    }

    const next = AUTO_NEXT_STEP[turn.step]
    const nextKey = `${turn.key}:${turn.step}:next`
    if (!next || (manualSteps && turn.step !== 'untap') || handled.current.has(nextKey)) return undefined
    const timer = setTimeout(() => {
      remember(nextKey)
      dispatch('step', { step: next, turnKey: turn.key, by: turn.player })
    }, STEP_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [state.phase, turn.auto, turn.key, turn.step, turn.player, turn.firstTurn, runsActiveBoard, manualSteps, act, dispatch, seats.length, autoKey])

  // Arena mode combat: creatures that died go to the graveyard (a commander back to the command
  // zone), each by the browser that runs its board — once per combat, also after a reload.
  const combatResult = state.combat?.result
  const combatId = state.combat?.id
  useEffect(() => {
    if (!combatResult?.deaths?.length) return
    for (const death of combatResult.deaths) {
      const key = `${combatId}:death:${death.iid}`
      if (handled.current.has(key) || !controlled.some(seat => seat.playerId === death.owner)) continue
      handled.current.add(key)
      try { localStorage.setItem(autoKey, JSON.stringify([...handled.current].slice(-200))) } catch {}
      if (ownBoards[death.owner]?.battlefield.some(card => card.iid === death.iid)) {
        act(death.owner, { type: 'move', iid: death.iid, to: death.commander ? 'command' : 'graveyard' }, { auto: true })
      }
    }
  }, [combatResult, combatId, controlled, ownBoards, act, autoKey])

  // Practice: you sit at one seat at a time — by default the one whose turn it is.
  const [viewSeat, setViewSeat] = useState(null)
  const [followTurn, setFollowTurn] = useState(true)
  const activeId = state.turn.player || seats[0]?.playerId
  // Moving to the next seat with the turn changes the whole bottom board — say so clearly,
  // or it looks as if your cards had vanished (they are up with the others now).
  const [seatNotice, setSeatNotice] = useState(null)
  const lastSeat = useRef(null)
  useEffect(() => {
    if (!practice || !followTurn || !activeId) return undefined
    setViewSeat(activeId)
    const moved = lastSeat.current && lastSeat.current !== activeId
    lastSeat.current = activeId
    if (!moved) return undefined
    setSeatNotice(seats.find(seat => seat.playerId === activeId)?.name || null)
    const timer = setTimeout(() => setSeatNotice(null), 3000)
    return () => clearTimeout(timer)
  }, [practice, followTurn, activeId, seats])

  // On a narrow screen the board of whoever's turn it is comes to the front.
  useEffect(() => { setOtherId(activeId) }, [activeId])

  // "Rückgängig": your last action with your cards — also with Strg + Z.
  const undoLast = (owner) => {
    const last = undo(owner)
    if (!last) return
    if (last.castCommander) dispatch('tax', { target: owner, delta: -2, by: owner })
    if (last.told) dispatch('note', { text: `nimmt zurück: ${last.label}`, by: owner })
  }
  const undoSeat = useRef(null)
  const undoRef = useRef(undoLast)
  undoRef.current = undoLast
  useEffect(() => {
    const onKey = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z' || !undoSeat.current) return
      if (event.target.closest?.('input, textarea, select') || document.querySelector('[aria-modal="true"], [role="menu"]')) return
      event.preventDefault()
      undoRef.current(undoSeat.current)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Space: the main button ("Weiter: …"). On a focused button or card it does what it says there.
  const advanceRef = useRef(null)
  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== ' ' || event.repeat || event.ctrlKey || event.altKey || event.metaKey || !advanceRef.current) return
      if (event.target.closest?.('button, a, summary, input, textarea, select, [role="button"], [data-card]') || document.querySelector('[aria-modal="true"], [role="menu"], [role="dialog"]')) return
      event.preventDefault()
      advanceRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => setWaitedLong(true), 8000)
    return () => clearTimeout(timer)
  }, [])
  useEffect(() => { if (!practice) rememberPlayers(seats, me.playerId) }, [seats, me.playerId, practice])

  const onHover = useCallback((card, event) => setPreview(card && event ? { card, x: event.clientX, y: event.clientY } : null), [])

  if (!seats.length) {
    return (
      <div className="lobby">
        <h1>{waitedLong ? 'Keine laufende Partie gefunden' : 'Verbinde mit der Partie …'}</h1>
        {waitedLong && (
          <>
            <p className="mb-6" style={{ color: 'var(--color-text-secondary)' }}>Niemand von dieser Partie ist gerade online.</p>
            <Link to="/spieltisch" className="btn-secondary">Zu den offenen Lobbys</Link>
          </>
        )}
      </div>
    )
  }

  const onlineIds = new Set(online.map(entry => entry.playerId))
  const mySeatId = practice ? (viewSeat || activeId) : (seats.some(seat => seat.playerId === me.playerId) ? me.playerId : null)
  const mySeat = seats.find(seat => seat.playerId === mySeatId) || null
  undoSeat.current = state.phase === 'setup' ? null : mySeatId
  // The others in turn order, starting after your seat.
  const seatOf = (playerId) => seats.find(seat => seat.playerId === playerId)
  const ordered = state.order.map(seatOf).filter(Boolean)
  const myIndex = ordered.findIndex(seat => seat.playerId === mySeatId)
  const others = myIndex >= 0 ? [...ordered.slice(myIndex + 1), ...ordered.slice(0, myIndex)] : ordered
  const active = seatOf(activeId) || seats[0]
  const nameOf = (playerId) => seatOf(playerId)?.name || '?'
  const setup = state.phase === 'setup'
  // ── Control changes ──
  // `ownerName` travels with the card, so every board can say whose it is.
  const withOwnerName = (card, holder) => ({ ...transferCard(card), ...(card.owner ? {} : { ownerName: nameOf(holder) }) })
  // Your seat gains control of a card on another board (battlefield; graveyard / exile: onto your battlefield).
  const takeControl = (holder, card, fromZone = 'battlefield') => {
    if (!mySeatId || holder === mySeatId) return
    dispatch('control', { from: holder, to: mySeatId, fromZone, zone: 'battlefield', card: withOwnerName(card, holder), by: mySeatId })
  }
  // One of your battlefield cards to another player — or a borrowed one back to its owner.
  const giveControl = (from, card, to) => {
    if (!to || to === from) return
    dispatch('control', { from, to, zone: 'battlefield', card: withOwnerName(card, from), by: from })
  }
  // What your seat can do with a card on someone else's board (spectators: nothing).
  const cardActionsFor = (holder) => (!mySeatId || solo ? undefined : (card, zone) => {
    if (zone === 'battlefield') {
      return [
        { label: card.owner === mySeatId ? 'Kontrolle zurückholen' : 'Kontrolle übernehmen', onClick: () => takeControl(holder, card) },
        { label: 'Kopie auf mein Spielfeld (Spielmarke)', onClick: () => act(mySeatId, { type: 'copy', card: transferCard(card), from: nameOf(holder) }) }
      ]
    }
    if ((zone === 'graveyard' || zone === 'exile') && !card.token) {
      return [{ label: `Aus ${zone === 'graveyard' ? 'dem Friedhof' : 'dem Exil'} auf mein Spielfeld`, short: 'Auf mein Spielfeld', onClick: () => takeControl(holder, card, zone) }]
    }
    return []
  })
  const detailsSeat = seats.find(seat => seat.playerId === detailsFor)
  // On the practice table you act as the seat you sit at (the log then names that seat).
  const seatDispatch = practice ? (type, fields) => dispatch(type, { by: mySeatId, ...fields }) : dispatch
  // Live Tester: the table with only your deck (opened from the editor in its own tab).
  const solo = Boolean(record?.solo)
  const leaveTable = () => {
    if (!solo) return navigate('/spieltisch')
    window.close() // the tab the editor opened — back to the deck
    navigate('/decks') // if the browser keeps the tab open
  }

  // Arena mode (online): playing a card from hand or the command zone — not a land — is a spell
  // the others may answer; instants and sorceries are cast with "Wirken" (onto the graveyard).
  const actWithCast = (owner, action) => {
    if (state.arena && !practice && action.type === 'move') {
      const found = ownBoards[owner] && findCard(ownBoards[owner], action.iid)
      const fromHandOrCommand = found && (found.zone === 'hand' || found.zone === 'command')
      const casts = fromHandOrCommand && ((action.to === 'battlefield' && !isLand(found.card)) || (action.to === 'graveyard' && action.cast))
      if (casts) dispatch('cast', { owner, card: { iid: found.card.iid, name: found.card.name, image: found.card.image || null } })
    }
    act(owner, action)
  }
  // The caster marks their spell as countered: it's off the stack, the card onto the graveyard.
  const onCountered = (item) => {
    dispatch('countered', { castId: item.id })
    if (ownBoards[item.by]?.battlefield.some(card => card.iid === item.card.iid)) act(item.by, { type: 'move', iid: item.card.iid, to: 'graveyard' })
  }
  const arenaSend = (type, fields, as) => dispatch(type, { ...fields, by: as || mySeatId })
  // After a combat: on to the step that follows it (an additional combat may come next).
  const toMain2 = () => dispatch('step', { step: nextStep(turn.step, turn.steps) || 'main2', turnKey: turn.key, by: turn.player })

  // "Zug abgeben": the next one in the turn order (cards may have changed it) is up.
  const passTurn = () => {
    setCleanupFor(null)
    const next = nextTurn(state)
    if (next) seatDispatch('turn', next)
  }
  // Ending your turn with more than seven cards in hand: discard down to seven first (cleanup
  // step, rule 514.1 — only the active player, only at the end of their turn).
  const endTurn = () => {
    if ((ownBoards[turn.player]?.hand.length || 0) > MAX_HAND_SIZE) setCleanupFor(turn.player)
    else passTurn()
  }
  const myTurn = !setup && (practice || active?.playerId === me.playerId)
  // Next step, or — in the end step — the next player.
  const upcoming = nextStep(turn.step, turn.steps)
  const advance = () => {
    if (!upcoming) endTurn()
    else seatDispatch('step', { step: upcoming, turnKey: turn.key })
  }
  advanceRef.current = myTurn && (mySeat || practice) ? advance : null
  const advanceLabel = upcoming ? `Weiter: ${stepLabel(turn.steps, upcoming)}` : 'Zug abgeben'
  const jumpTo = (step) => seatDispatch('step', { step, turnKey: turn.key })
  const allKept = seats.every(seat => state.players[seat.playerId]?.kept)
  // Extra turns (rule 500.7) and additional combat phases (500.8) — anyone at the table may add them.
  const addExtraTurn = (target) => seatDispatch('extraTurn', { target })
  const cancelExtraTurn = (extraId) => seatDispatch('extraTurnCancel', { extraId })
  const addExtraCombat = ({ withMain, untap }) => {
    seatDispatch('extraCombat', { turnKey: turn.key, after: turn.step, withMain })
    if (untap && controlled.some(seat => seat.playerId === turn.player)) act(turn.player, { type: 'untapCreatures' })
  }
  const nextExtra = state.extraTurns?.[state.extraTurns.length - 1]
  // Treachery: online only, 4–8 at the table, chosen before the start; the Leader takes the first turn.
  const treacheryMode = state.mode === 'treachery'
  const waitingForDeal = treacheryMode && !state.treachery.deal
  const startGame = () => {
    if (waitingForDeal) return
    const leader = treacheryMode ? state.treachery.deal.leader?.player : null
    seatDispatch('begin', { first: leader && state.order.includes(leader) ? leader : state.order[0], phases: true })
    // After checking every opening hand: back to following the turn.
    if (practice) { setFollowTurn(true); setViewSeat(state.order[0]) }
  }
  const statusOf = (playerId) => {
    const mulligans = (practice ? ownBoards[playerId]?.mulligans : publicBoards[playerId]?.mulligans) || 0
    return `${state.players[playerId]?.kept ? 'bereit' : 'prüft Starthand'}${mulligans ? ` · ${mulligans} Mulligan` : ''}`
  }

  // Practice: a hand is kept — on to the next seat that still has to look at its hand.
  const nextHand = () => {
    if (!practice) return
    const next = others.find(seat => !state.players[seat.playerId]?.kept)
    if (next) setViewSeat(next.playerId)
  }
  const outcome = treacheryMode ? treacheryOutcome(state) : null
  const start = {
    label: waitingForDeal ? 'Identitäten verteilen' : allKept ? 'Spiel starten' : 'Trotzdem starten',
    onClick: waitingForDeal ? () => setShowIdentities(true) : startGame,
    primary: waitingForDeal || allKept,
    title: allKept || waitingForDeal ? undefined : 'Noch nicht alle haben ihre Starthand behalten'
  }
  const canSetUp = setup && Boolean(mySeat || practice)
  const main = canSetUp ? start : myTurn ? { label: advanceLabel, onClick: advance, primary: true } : null
  const shownOthers = wide ? others : others.filter(seat => seat.playerId === otherId).concat(others).slice(0, 1)
  const columns = shownOthers.length <= (roomy ? 4 : 3) ? shownOthers.length : Math.ceil(shownOthers.length / 2)
  const rows = Math.ceil(shownOthers.length / (columns || 1))
  const tool = 'btn-secondary text-sm px-3 min-h-[40px] whitespace-nowrap'
  const timer = (
    <TableTimer
      timer={state.timer}
      turnStartedAt={setup ? null : turn.startedAt}
      gameStartedAt={state.startedAt}
      canSet={Boolean(mySeat || practice)}
      onSet={(mode, minutes) => seatDispatch('timer', mode ? { mode, minutes } : { mode: null })}
    />
  )
  const extra = (mySeat || practice) && !setup && (
    <ExtraTurnMenu
      state={state}
      players={state.order.map(seatOf).filter(seat => seat && !state.players[seat.playerId]?.out)}
      nameOf={nameOf}
      canUntap={controlled.some(seat => seat.playerId === turn.player)}
      onExtraTurn={addExtraTurn}
      onCancelExtra={cancelExtraTurn}
      onExtraCombat={addExtraCombat}
    />
  )
  // Needed all through a game; a running clock and waiting extra turns join them.
  const often = (
    <>
      {practice && !solo && (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
          <label className="flex items-center gap-2 whitespace-nowrap">
            Du sitzt bei
            <select value={mySeatId || ''} onChange={(e) => { setViewSeat(e.target.value); setFollowTurn(false) }} className="text-fg px-2 text-sm min-h-[40px] max-w-[10rem]">
              {seats.map(seat => <option key={seat.playerId} value={seat.playerId}>{seat.name}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap" title="Nach jedem Zug sitzt du beim nächsten Spieler">
            <input type="checkbox" checked={followTurn} onChange={(e) => setFollowTurn(e.target.checked)} /> Platz folgt dem Zug
          </label>
        </span>
      )}
      {state.timer && timer}
      {state.extraTurns?.length > 0 && extra}
      {treacheryMode && <button type="button" onClick={() => { setShowTools(false); setShowIdentities(true) }} className={tool}>Identitäten</button>}
      {mySeat && !practice && !solo && <ReactionPicker onSend={sendReaction} onMutedChange={setOthersMuted} />}
      <button type="button" onClick={() => { setShowTools(false); setShowLog(v => !v) }} className={tool} aria-pressed={showLog}>{showLog ? 'Verlauf ausblenden' : 'Verlauf'}</button>
    </>
  )

  const order = !setup && <TurnOrderButton order={state.order} nameOf={nameOf} onSave={(next) => seatDispatch('order', { order: next })} />
  const place = solo ? 'Live Tester, ' : practice ? 'Probetisch, ' : state.mode !== 'standard' ? `${modeLabel(state.mode)}, ` : ''
  const menu = (
    <div className={`table-more ${wide ? 'is-list' : ''}`}>
      {!wide && often}
      {!wide && !setup && (
        <div className="basis-full">
          <PhaseBar step={turn.step} steps={turn.steps} canControl={myTurn} onJump={jumpTo} manual={manualSteps} onToggleManual={mySeat || practice ? toggleManualSteps : null} />
        </div>
      )}
      {!wide && myTurn && upcoming && <button type="button" onClick={() => { setShowTools(false); endTurn() }} className={tool}>Zug abgeben</button>}
      {!setup && !myTurn && mySeat && (
        // For when the active player stepped away and forgot.
        <button type="button" onClick={() => window.confirm(`Den Zug von ${active?.name} für alle beenden?`) && passTurn()} className={tool}>Zug von {active?.name} beenden</button>
      )}
      {!state.timer && timer}
      {!state.extraTurns?.length && extra}
      <button type="button" onClick={toggleTheme} className={tool}>{theme === 'dark' ? 'Hell anzeigen' : 'Dunkel anzeigen'}</button>
      <button type="button" onClick={() => { setShowTools(false); setFocus(v => !v) }} className={tool} aria-pressed={focus} title={focus ? 'Vollbild beenden (Esc)' : 'Der Tisch über den ganzen Bildschirm'}>
        {focus ? 'Vollbild beenden' : 'Vollbild'}
      </button>
      <button type="button" onClick={leaveTable} className={tool}>{solo ? 'Live Tester schließen' : 'Tisch verlassen'}</button>
    </div>
  )

  return (
    <div className="table-room flex flex-col gap-2">
      {/* From 1024 px the rail on the left carries the turn and these tools: the boards get the height. */}
      {!wide && (
      <div
        className="relative z-40 flex items-center gap-x-4 gap-y-1 px-3 py-1.5 flex-shrink-0"
        style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}
      >
        <div className="min-w-0 flex-1">
          <div className={`text-xs ${setup ? 'truncate' : 'whitespace-nowrap'}`} style={{ color: 'var(--color-text-muted)' }}>
            {place}
            {setup ? 'Vorbereitung' : <>Runde <span className="tabular-nums">{state.turn.round}</span>{order}</>}
            {!practice && !mySeat && ', du schaust zu'}
            {status !== 'SUBSCRIBED' && ', Verbindung wird hergestellt …'}
          </div>
          <div className="font-bold text-fg truncate leading-snug">
            {outcome ? <span style={{ color: 'var(--gold)' }}>{outcome.text}</span>
              : setup ? 'Starthände prüfen'
                : <>{active?.playerId === me.playerId && !practice ? 'Du bist am Zug' : `${active?.name} ist am Zug`}{turn.extra && <span style={{ color: 'var(--gold)' }}> (Extra-Zug)</span>}<span className="font-normal">, {stepLabel(turn.steps, turn.step)}</span></>}
            {!setup && nextExtra && <span className="text-xs font-normal ml-2" style={{ color: 'var(--gold)' }}>danach Extra-Zug: {nameOf(nextExtra.target)}</span>}
          </div>
        </div>
        {main && <button type="button" onClick={main.onClick} className={`${main.primary ? 'btn-primary' : 'btn-secondary'} text-sm px-3 min-h-[44px] whitespace-nowrap`}>{main.label}</button>}
        <div ref={toolsRef} className="flex-shrink-0">
          <button type="button" onClick={() => setShowTools(v => !v)} aria-expanded={showTools} className={`${tool} min-h-[44px]`}>Mehr{!showTools && state.extraTurns?.length ? ` (${state.extraTurns.length})` : ''}</button>
          {showTools && menu}
        </div>
      </div>
      )}

      {treacheryMode && (
        <IdentitiesWindow open={showIdentities} onClose={() => setShowIdentities(false)}>
          <TreacheryPanel
            state={state}
            seats={seats}
            me={practice ? null : mySeat?.playerId || null}
            gameId={lobbyId}
            send={(type, fields) => dispatch(type, fields)}
            nameOf={nameOf}
            onShow={setShownCard}
          />
        </IdentitiesWindow>
      )}

      {/* Games begun in the former Arena mode keep its combat and answer window */}
      {state.arena && !setup && isCombatStep(turn.step) && (
        <div className="fixed z-40 right-3 w-[min(560px,calc(100vw-24px))] overflow-y-auto" style={{ top: 'calc(var(--nav-h) + 72px)', maxHeight: 'calc(100dvh - var(--nav-h) - 84px)', boxShadow: 'var(--shadow-lg)' }}>
          <ArenaCombat
            key={turn.step}
            state={state}
            seats={seats}
            controlled={controlled.map(seat => seat.playerId)}
            boards={ownBoards}
            send={arenaSend}
            act={act}
            nameOf={nameOf}
            onHover={onHover}
            onSkip={toMain2}
            onDone={toMain2}
          />
        </div>
      )}
      {state.arena && !practice && mySeat && (
        <SpellStack state={state} ids={seats.map(seat => seat.playerId)} me={mySeat.playerId} nameOf={nameOf} send={(type, fields) => dispatch(type, fields)} onCountered={onCountered} onHover={onHover} />
      )}

      <div className="flex-1 min-h-0 flex gap-2">
        {wide && (
          <div className="relative z-30 w-[156px] flex-shrink-0 flex flex-col gap-2 min-h-0">
            <PhaseRail
              setup={setup}
              start={canSetUp ? start : null}
              place={place}
              round={turn.round}
              order={order}
              notes={[
                outcome?.text,
                !setup && nextExtra && `Danach Extra-Zug: ${nameOf(nextExtra.target)}`,
                !practice && !mySeat && 'Du schaust zu',
                status !== 'SUBSCRIBED' && 'Verbindung wird hergestellt …'
              ].filter(Boolean)}
              isYou={active?.playerId === me.playerId && !practice}
              activeSeat={active}
              step={turn.step}
              steps={turn.steps}
              extraTurn={turn.extra}
              canControl={myTurn}
              onJump={jumpTo}
              advanceLabel={advanceLabel}
              onAdvance={advance}
              onPass={upcoming ? endTurn : null}
              manual={manualSteps}
              onToggleManual={mySeat || practice ? toggleManualSteps : null}
            />
            <div ref={toolsRef} className="rail-tools">
              {often}
              <button type="button" onClick={() => setShowTools(v => !v)} aria-expanded={showTools} className={tool}>Mehr</button>
              {showTools && menu}
            </div>
          </div>
        )}
        <div className="game-table flex-1 flex flex-col gap-2 min-w-0" data-table={tableLook === 'standard' ? undefined : tableLook}>
          {!wide && !setup && others.length > 1 && (
            <div role="tablist" aria-label="Mitspieler" className="flex gap-1 flex-shrink-0">
              {others.map(seat => {
                const on = seat.playerId === shownOthers[0]?.playerId
                return (
                  <button key={seat.playerId} type="button" role="tab" aria-selected={on} onClick={() => setOtherId(seat.playerId)} className="flex-1 min-w-0 min-h-[40px] px-1 text-xs font-semibold truncate" style={{ background: on ? 'var(--color-accent)' : 'var(--color-surface)', color: on ? 'var(--color-bg)' : 'var(--color-text)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}>
                    {seat.name} <span className="tabular-nums font-normal">{state.players[seat.playerId]?.life}</span>
                  </button>
                )
              })}
            </div>
          )}
          {shownOthers.length > 0 && (wide || !setup) && (
            <div className="min-h-0 grid gap-2" style={{ flex: !wide ? '3 1 0%' : setup ? '2 1 0%' : rows > 1 ? '6 1 0%' : '4 1 0%', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)' }}>
              {shownOthers.map(seat => (
                <OpponentBoard
                  key={seat.playerId}
                  seat={seat}
                  seats={seats}
                  player={state.players[seat.playerId]}
                  snapshot={publicBoards[seat.playerId]}
                  isActive={seat.playerId === active?.playerId}
                  isMonarch={state.monarch === seat.playerId}
                  online={practice ? undefined : onlineIds.has(seat.playerId)}
                  dispatch={seatDispatch}
                  onDetails={() => setDetailsFor(seat.playerId)}
                  onHover={onHover}
                  onShowCard={setShownCard}
                  cardActions={cardActionsFor(seat.playerId)}
                  dense={!wide || columns > (roomy ? 3 : 2)}
                  onZoom={() => setZoomFor(seat.playerId)}
                />
              ))}
            </div>
          )}
          {mySeat && ownBoards[mySeat.playerId] && (
            <div className="min-h-0 flex" style={{ flex: wide ? '6 1 0%' : '8 1 0%' }}>
              <MyArea
                key={mySeat.playerId}
                seat={mySeat}
                seats={seats}
                player={state.players[mySeat.playerId]}
                board={ownBoards[mySeat.playerId]}
                act={(action) => actWithCast(mySeat.playerId, action)}
                arena={state.arena}
                isActive={mySeat.playerId === active?.playerId}
                isMonarch={state.monarch === mySeat.playerId}
                dispatch={seatDispatch}
                onDetails={() => setDetailsFor(mySeat.playerId)}
                onHover={onHover}
                onShowCard={setShownCard}
                onGiveControl={solo ? undefined : (card, to) => giveControl(mySeat.playerId, card, to)}
                narrow={!wide}
                onKept={nextHand}
                label={practice && !solo ? mySeat.name : null}
                phase={state.phase}
                undoLabel={undoable[mySeat.playerId]}
                onUndo={() => undoLast(mySeat.playerId)}
                setupSide={solo ? null : (
                  <>
                    <h2 className="text-sm font-bold m-0 mb-2">Zugreihenfolge{treacheryMode && <span className="font-normal"> (der Leader fängt an)</span>}</h2>
                    <OrderList order={state.order} nameOf={nameOf} statusOf={statusOf} onChange={(order) => seatDispatch('order', { order })} className={state.order.length > 4 ? 'grid sm:grid-cols-2 gap-x-6 gap-y-1' : 'space-y-1'} />
                  </>
                )}
              />
            </div>
          )}
        </div>
        {showLog && (
          <div className={roomy ? 'w-[272px] flex-shrink-0 min-h-0 flex flex-col' : `absolute right-0 bottom-0 z-30 w-[min(320px,100%)] flex flex-col ${wide ? 'top-0' : 'top-[62px]'}`} style={roomy ? undefined : { boxShadow: 'var(--shadow-lg)' }}>
            <GameLog log={state.log} seats={seats} />
          </div>
        )}
      </div>

      {!practice && <ReactionLayer reactions={othersMuted ? reactions.filter(r => r.by === me.playerId) : reactions} nameOf={nameOf} />}

      {shownCard && <CardLightbox card={shownCard} onClose={() => setShownCard(null)} />}

      {cleanupFor && ownBoards[cleanupFor] && cleanupFor === turn.player && (
        <CleanupDiscard
          hand={ownBoards[cleanupFor].hand}
          playerName={practice ? nameOf(cleanupFor) : null}
          onHover={onHover}
          onDiscard={(iids) => {
            act(cleanupFor, { type: 'discard', iids, reason: 'cleanup' })
            passTurn()
          }}
          onSkip={() => {
            seatDispatch('note', { text: `behält ${ownBoards[cleanupFor].hand.length} Handkarten (kein Handkartenlimit)`, by: cleanupFor })
            passTurn()
          }}
          onCancel={() => setCleanupFor(null)}
        />
      )}

      {zoomFor && others.length > 0 && (
        <BoardZoom
          seats={seats}
          others={others}
          current={zoomFor}
          onSelect={setZoomFor}
          onClose={() => setZoomFor(null)}
          boardProps={(seat) => ({
            player: state.players[seat.playerId],
            snapshot: publicBoards[seat.playerId],
            isActive: seat.playerId === active?.playerId,
            isMonarch: state.monarch === seat.playerId,
            online: practice ? undefined : onlineIds.has(seat.playerId),
            dispatch: seatDispatch,
            onDetails: () => setDetailsFor(seat.playerId),
            onHover,
            onShowCard: setShownCard,
            cardActions: cardActionsFor(seat.playerId)
          })}
        />
      )}

      {detailsSeat && (
        <PlayerDetails
          onClose={() => setDetailsFor(null)}
          seat={detailsSeat}
          player={state.players[detailsSeat.playerId]}
          seats={seats}
          isMe={!practice && detailsSeat.playerId === me.playerId}
          isActive={detailsSeat.playerId === active?.playerId}
          isMonarch={state.monarch === detailsSeat.playerId}
          online={onlineIds.has(detailsSeat.playerId)}
          dispatch={seatDispatch}
        />
      )}

      <HoverPreview preview={preview} />

      {seatNotice && (
        <div role="status" className="fixed z-[90] left-1/2 top-[40%] -translate-x-1/2 px-5 py-3 text-sm font-semibold pointer-events-none" style={{ background: 'var(--color-surface)', color: 'var(--color-text)', border: '1px solid var(--gold)', borderRadius: 'var(--radius-md)', boxShadow: '0 16px 40px rgba(0,0,0,0.5)' }}>
          Du sitzt jetzt bei {seatNotice}. Dein vorheriges Board liegt oben bei den anderen.
        </div>
      )}
    </div>
  )
}
