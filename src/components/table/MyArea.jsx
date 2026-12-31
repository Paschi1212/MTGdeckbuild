import { useCallback, useEffect, useState } from 'react'
import BoardHeader from './BoardHeader'
import CardMenu from './CardMenu'
import ZoneViewer, { SmallButton, TopCardsViewer } from './ZoneViewer'
import { Battlefield, TableCard, CardBack } from './TableCard'
import NumberPrompt from './NumberPrompt'
import TokenPicker from './TokenPicker'
import CounterEditor from './CounterEditor'
import HandRow from './HandRow'
import CascadeDialog from './CascadeDialog'
import SetupPanel from './SetupPanel'
import Icon from '../Icon'
import { fieldLayout, ZONE_LABEL } from '../../lib/table/board'
import { moveBetweenCards } from '../../lib/table/cardKeys'
import { isInstantOrSorcery } from '../../lib/table/combat'

const LONG_PRESS_MS = 450
const DRAG_THRESHOLD = 6

// The hand keeps a readable size and grows with the screen; the battlefield takes what is left.
const handCardWidth = () => Math.round(Math.max(66, Math.min(124, window.innerHeight * 0.105, window.innerWidth * 0.2)))

// Your side of the table, Live-Tester style: the battlefield to arrange freely, the piles
// (command zone, library, graveyard, exile) and your hand — which only you see.
// Mouse and touch work the same: drag a card to move it, tap a battlefield card to tap/untap,
// long-press or right-click any card for everything else. By keyboard: Tab to a zone, arrows to a
// card, Enter for its menu, Space taps or untaps.
// `phase`: 'setup' shows keep / mulligan and `setupSide` (turn order) in place of the battlefield;
// `undoLabel` / `onUndo`: what "Rückgängig" takes back.
// `onGiveControl(card, playerId)`: hands a battlefield card to another player (or back to its owner).
export default function MyArea({ seat, seats, player, board, act, isActive, isMonarch, dispatch, onDetails, onHover, onShowCard, onGiveControl, onKept, label, phase, setupSide, undoLabel, onUndo, arena = false, narrow = false }) {
  const [drag, setDrag] = useState(null) // { card, from, w, h, offset, x, y }
  const [menu, setMenu] = useState(null)
  const [viewer, setViewer] = useState(null) // 'graveyard' | 'exile' | 'search' | { top: n }
  const [prompt, setPrompt] = useState(null) // "how many?" for draw/look/mill X
  const [pickingToken, setPickingToken] = useState(false)
  const [countersFor, setCountersFor] = useState(null) // iid of the card whose counters are open
  const [handW, setHandW] = useState(handCardWidth)
  useEffect(() => {
    const onResize = () => setHandW(handCardWidth())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const PILE_CARD_W = Math.round(handW * (narrow ? 0.62 : 0.72))
  const zone = (name) => `${seat.playerId}:${name}`

  const move = useCallback((card, to, at) => act({ type: 'move', iid: card.iid, to, at }), [act])

  // Cascade: cast the spell (an instant or sorcery resolves onto the graveyard, anything else onto
  // the battlefield), then exile from the top until a cheaper nonland card. Unknown mana value: ask.
  const castWithCascade = useCallback((card) => {
    const start = (mv) => act({ type: 'cascade', mv, count: card.cascade || 1, source: card.name.split(' // ')[0] })
    if (isInstantOrSorcery(card)) act({ type: 'move', iid: card.iid, to: 'graveyard', cast: true })
    else move(card, 'battlefield')
    if (typeof card.mv === 'number') start(card.mv)
    else setPrompt({ title: `Manawert von ${card.name}?`, initial: 3, max: 20, confirmLabel: 'Kaskade', onConfirm: start })
  }, [act, move])

  const menuFor = useCallback((card, from, x, y) => {
    const items = [{ label: 'Groß anzeigen', onClick: () => onShowCard?.(card) }]
    // The next item opens a part of its own.
    const part = (group, item) => items.push({ group, ...item })
    // Double-faced cards: turn over (also in hand and command zone — modal cards are played from either face).
    if (card.back?.image && (from === 'battlefield' || from === 'hand' || from === 'command')) {
      items.push({ label: card.flipped ? 'Umdrehen (Vorderseite)' : 'Umdrehen (Rückseite)', onClick: () => act({ type: 'flip', iid: card.iid }) })
    }
    if (from === 'battlefield') {
      items.push({ label: card.tapped ? 'Enttappen' : 'Tappen', onClick: () => act({ type: 'tap', iid: card.iid }) })
      if (card.saga) items.push({ label: 'Kapitelmarke +1', onClick: () => act({ type: 'counter', iid: card.iid, key: 'lore', delta: 1 }) })
      part('Marken und Kopien', { label: 'Marken …', onClick: () => setCountersFor(card.iid) })
      items.push({ label: '+1/+1-Marke', onClick: () => act({ type: 'counter', iid: card.iid, key: '+1/+1', delta: 1 }) })
      items.push({ label: 'Kopie als Spielmarke', onClick: () => act({ type: 'copy', iid: card.iid }) })
      // Control: a borrowed card back to its owner; any card to another player (Donate, Zedruu …).
      if (onGiveControl) {
        if (card.owner) part('Kontrolle', { label: `Zurückgeben an ${card.ownerName || 'Besitzer'}`, onClick: () => onGiveControl(card, card.owner) })
        const others = (seats || []).filter(s => s.playerId !== seat.playerId && s.playerId !== card.owner)
        if (others.length) {
          items.push({
            group: card.owner ? undefined : 'Kontrolle',
            label: 'Kontrolle geben an …',
            // After this menu has closed, the list of players opens in its place.
            onClick: () => setTimeout(() => setMenu({
              title: `${card.name} – Kontrolle geben an`,
              x, y,
              items: others.map(other => ({ label: other.name, onClick: () => onGiveControl(card, other.playerId) }))
            }), 0)
          })
        }
      }
    }
    // A token exists only on the battlefield — anywhere else it would just vanish.
    if (card.token) {
      items.push({ label: 'Entfernen (Spielmarke verschwindet)', onClick: () => move(card, 'graveyard'), danger: true })
      setMenu({ title: `${card.name} · Spielmarke`, x, y, items })
      return
    }
    if (from === 'hand') {
      const shown = (board?.revealed || []).includes(card.iid)
      items.push(shown
        ? { label: 'Nicht mehr zeigen', onClick: () => act({ type: 'hideRevealed', iids: [card.iid] }) }
        : { label: 'Allen zeigen (aufdecken)', onClick: () => act({ type: 'reveal', iids: [card.iid] }) })
    }
    // Arena mode: an instant or sorcery is cast (the others may answer), then lands in the graveyard.
    if (arena && from === 'hand' && isInstantOrSorcery(card)) items.push({ label: 'Wirken (Spontanzauber/Hexerei)', onClick: () => act({ type: 'move', iid: card.iid, to: 'graveyard', cast: true }) })
    if (card.owner && from === 'battlefield') {
      const whose = card.ownerName || 'Besitzer'
      part(`Zurück zu ${whose}`, { label: `Auf die Hand von ${whose}`, onClick: () => move(card, 'hand') })
      items.push({ label: `Auf den Friedhof von ${whose}`, onClick: () => move(card, 'graveyard') })
      items.push({ label: `Ins Exil (${whose})`, onClick: () => move(card, 'exile') })
      if (card.commander) items.push({ label: `In die Commandzone von ${whose}`, onClick: () => move(card, 'command') })
      else {
        items.push({ label: `Oben auf die Bibliothek von ${whose}`, onClick: () => move(card, 'library', 'top') })
        items.push({ label: `Unter die Bibliothek von ${whose}`, onClick: () => move(card, 'library', 'bottom') })
      }
      setMenu({ title: `${card.name} · gehört ${whose}`, x, y, items })
      return
    }
    if (card.cascade && (from === 'hand' || from === 'command')) {
      items.push({ label: `Mit Kaskade wirken${card.cascade > 1 ? ` (${card.cascade}×)` : ''}${typeof card.mv === 'number' ? ` – Manawert ${card.mv}` : ''}`, onClick: () => castWithCascade(card) })
    }
    let moved = false
    const go = (item) => { items.push(moved ? item : { group: from === 'battlefield' ? 'Bewegen' : 'Spielen und bewegen', ...item }); moved = true }
    if (from !== 'battlefield') go({ label: from === 'command' ? `Wirken (aufs Spielfeld)${player?.tax ? ` – Steuer +${player.tax}` : ''}` : from === 'hand' ? 'Ausspielen' : 'Aufs Spielfeld', onClick: () => move(card, 'battlefield') })
    if (from !== 'hand') go({ label: 'Auf die Hand', onClick: () => move(card, 'hand') })
    if (from !== 'graveyard') go({ label: from === 'hand' ? 'Abwerfen (Friedhof)' : 'Auf den Friedhof', onClick: () => move(card, 'graveyard') })
    if (from !== 'exile') go({ label: 'Ins Exil', onClick: () => move(card, 'exile') })
    if (card.commander && from !== 'command') go({ label: 'Zurück in die Commandzone', onClick: () => move(card, 'command') })
    if (!card.commander) {
      items.push({ label: 'Oben auf die Bibliothek', onClick: () => move(card, 'library', 'top') })
      items.push({ label: 'Unter die Bibliothek', onClick: () => move(card, 'library', 'bottom') })
    }
    setMenu({ title: `${card.name} · ${ZONE_LABEL[from]}`, x, y, items })
  }, [act, move, castWithCascade, onShowCard, onGiveControl, seats, seat.playerId, board?.revealed, arena, player?.tax])

  // Drop: whatever own zone is under the pointer.
  const drop = useCallback((card, from, clientX, clientY, offset, width) => {
    const target = document.elementsFromPoint(clientX, clientY).map(el => el.closest?.('[data-dropzone]')).find(Boolean)
    const name = target?.dataset.dropzone
    if (!name?.startsWith(`${seat.playerId}:`)) return
    const to = name.slice(seat.playerId.length + 1)
    if (to === 'battlefield') {
      const rect = target.getBoundingClientRect()
      const layout = fieldLayout(target.clientWidth, target.clientHeight)
      // Grab point kept proportionally: a hand card is bigger than a battlefield card.
      const ratio = from === 'battlefield' ? 1 : layout.cardW / width
      const { x, y } = layout.read(clientX - rect.left - offset.x * ratio, clientY - rect.top - offset.y * ratio)
      if (from === 'battlefield') act({ type: 'position', iid: card.iid, x, y })
      else move(card, 'battlefield', { x, y })
    } else if (to !== from) {
      move(card, to, to === 'library' ? 'top' : undefined)
    }
  }, [act, move, seat.playerId])

  const onCardPointerDown = useCallback((event, card, from) => {
    if (event.button === 2) return // right-click → context menu
    event.preventDefault()
    onHover?.(null)
    const startX = event.clientX
    const startY = event.clientY
    const rect = event.currentTarget.getBoundingClientRect()
    const offset = { x: startX - rect.left, y: startY - rect.top }
    let dragging = false
    let pressed = false
    const timer = setTimeout(() => { pressed = true; menuFor(card, from, startX, startY) }, LONG_PRESS_MS)

    const cleanup = () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
    }
    const onMove = (e) => {
      if (pressed) return
      if (!dragging && Math.hypot(e.clientX - startX, e.clientY - startY) > DRAG_THRESHOLD) {
        dragging = true
        clearTimeout(timer)
      }
      if (dragging) setDrag({ card, from, w: rect.width, h: rect.height, offset, x: e.clientX - offset.x, y: e.clientY - offset.y })
    }
    const onUp = (e) => {
      cleanup()
      if (pressed) return
      if (!dragging) {
        // A tap: battlefield cards tap/untap, everything else opens its menu.
        if (from === 'battlefield') act({ type: 'tap', iid: card.iid })
        else menuFor(card, from, e.clientX, e.clientY)
        return
      }
      setDrag(null)
      drop(card, from, e.clientX, e.clientY, offset, rect.width)
    }
    const onCancel = () => { cleanup(); setDrag(null) }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  }, [act, drop, menuFor, onHover])

  const onCardContextMenu = useCallback((event, card, from) => {
    event.preventDefault()
    menuFor(card, from, event.clientX, event.clientY)
  }, [menuFor])

  const onCardKey = useCallback((card, from, x, y, key) => {
    onHover?.(null)
    if (from === 'battlefield' && key === ' ') act({ type: 'tap', iid: card.iid })
    else menuFor(card, from, x, y)
  }, [act, menuFor, onHover])

  // Showing the whole hand can't be unseen — so it asks first.
  const askShowHand = (event) => {
    const r = event.currentTarget.getBoundingClientRect()
    setMenu({
      title: 'Hand allen zeigen?',
      x: r.left + r.width / 2,
      y: r.top,
      items: [{ label: `Alle ${board.hand.length} Karten aufdecken`, onClick: () => act({ type: 'reveal', iids: board.hand.map(card => card.iid) }) }]
    })
  }

  const libraryMenu = (event) => {
    const r = event.currentTarget.getBoundingClientRect()
    setMenu({
      title: `Bibliothek, ${board.library.length} Karten`,
      x: r.left + r.width / 2,
      y: r.bottom,
      items: [
        { group: 'Ziehen', label: 'Karte ziehen', onClick: () => act({ type: 'draw', count: 1 }) },
        { label: 'Karten ziehen …', onClick: () => setPrompt({ title: 'Wie viele Karten ziehen?', initial: 2, max: board.library.length, confirmLabel: 'Ziehen', onConfirm: (n) => act({ type: 'draw', count: n }) }) },
        { label: 'Karten fräsen …', onClick: () => setPrompt({ title: 'Wie viele Karten fräsen?', initial: 1, max: board.library.length, confirmLabel: 'Fräsen', onConfirm: (n) => act({ type: 'mill', count: n }) }) },
        { group: 'Nur du siehst sie', label: 'Oberste Karte ansehen', onClick: () => setViewer({ top: 1 }) },
        { label: 'Oberste … ansehen (Scry, Surveil)', onClick: () => setPrompt({ title: 'Wie viele oberste Karten ansehen?', initial: 2, max: board.library.length, confirmLabel: 'Ansehen', onConfirm: (n) => setViewer({ top: n }) }) },
        { label: 'Durchsuchen', onClick: () => setViewer('search') },
        // Revealing opens the cards right away: everyone sees them, you sort them (top, bottom, hand …).
        { group: 'Alle sehen sie', label: 'Oberste Karte aufdecken', onClick: () => { act({ type: 'revealTop', count: 1 }); setViewer({ top: 1, reveal: true }) } },
        { label: 'Oberste … aufdecken', onClick: () => setPrompt({ title: 'Wie viele oberste Karten allen zeigen?', initial: 3, max: board.library.length, confirmLabel: 'Aufdecken', onConfirm: (n) => { act({ type: 'revealTop', count: n }); setViewer({ top: n, reveal: true }) } }) },
        { label: board.topOpen ? 'Oberste Karte wieder verdeckt' : 'Mit offener oberster Karte spielen', onClick: () => act({ type: 'topOpen' }) },
        // For spells that only get cascade from elsewhere (Yidris, Averna, Maelstrom Nexus …).
        { group: 'Außerdem', label: 'Kaskade …', onClick: () => setPrompt({ title: 'Kaskade: Manawert des gewirkten Zaubers?', initial: 4, max: 20, confirmLabel: 'Kaskade', onConfirm: (n) => act({ type: 'cascade', mv: n, count: 1 }) }) },
        { label: 'Mischen', onClick: () => act({ type: 'shuffle' }) }
      ]
    })
  }

  const pileActions = (from) => (card) => (
    <>
      {from === 'search' && <SmallButton onClick={() => act({ type: 'reveal', iids: [card.iid] })}>Zeigen</SmallButton>}
      {from !== 'hand' && <SmallButton onClick={() => move(card, 'hand')}>Hand</SmallButton>}
      <SmallButton onClick={() => { move(card, 'battlefield'); if (from !== 'search') setViewer(null) }}>Spielfeld</SmallButton>
      {from !== 'graveyard' && <SmallButton onClick={() => move(card, 'graveyard')}>Friedhof</SmallButton>}
      {from !== 'exile' && <SmallButton onClick={() => move(card, 'exile')}>Exil</SmallButton>}
      {card.commander && <SmallButton onClick={() => move(card, 'command')}>Commandzone</SmallButton>}
    </>
  )

  if (!board) return null
  const actionStyle = 'btn-secondary text-xs px-3 min-h-[38px] whitespace-nowrap inline-flex items-center justify-center gap-1.5'
  const actions = (
    <>
      <button type="button" onClick={onUndo} disabled={!undoLabel} className={actionStyle} title={undoLabel ? `Zurücknehmen: ${undoLabel} (Strg + Z)` : 'Noch nichts zum Zurücknehmen'}><Icon name="undo" size={16} />Rückgängig</button>
      <button type="button" onClick={() => setPickingToken(true)} className={actionStyle} title="Schatz, Soldat, Kopie … erschaffen">Spielmarke</button>
    </>
  )
  const topOfGrave = board.graveyard[board.graveyard.length - 1]
  const revealedSet = new Set(board.revealed || [])
  const revealedCards = [...board.hand, ...board.library].filter(card => revealedSet.has(card.iid))
  const topOfExile = board.exile[board.exile.length - 1]

  return (
    <section
      data-seat-board={seat.playerId}
      className="play-mat flex flex-col overflow-hidden flex-1 min-h-0"
      style={{ background: 'var(--color-surface)', border: `${isActive ? 2 : 1}px solid ${isActive ? 'var(--gold)' : 'var(--color-border)'}`, borderRadius: 'var(--radius-md)' }}
      aria-label={label ? `Board von ${label}` : 'Dein Board'}
    >
      <BoardHeader seat={seat} seats={seats} player={player} isMe isMonarch={isMonarch} dispatch={dispatch} onDetails={onDetails} dense={narrow} />

      {phase === 'setup' ? (
        <SetupPanel
          name={label}
          kept={player?.kept}
          mulligans={board.mulligans}
          onKeep={() => { dispatch('keep', { target: seat.playerId, value: true }); onKept?.() }}
          onUndoKeep={() => dispatch('keep', { target: seat.playerId, value: false })}
          onMulligan={() => act({ type: 'mulligan' })}
        >
          {setupSide}
        </SetupPanel>
      ) : (
        <div className="flex-1 min-h-0 flex px-2 pt-2">
          <Battlefield
            cards={board.battlefield}
            dropzone={zone('battlefield')}
            onCardPointerDown={onCardPointerDown}
            onCardContextMenu={onCardContextMenu}
            onCardKey={onCardKey}
            onHover={onHover}
            highlight={Boolean(drag)}
            emptyText="Dein Spielfeld – Karten von der Hand hierher ziehen"
          />
        </div>
      )}

      {/* Piles and hand always at the bottom of the screen (stacked on narrow ones) */}
      <div className="flex flex-col lg:flex-row lg:items-end gap-x-4 gap-y-1.5 px-3 pt-1.5 pb-2 flex-shrink-0">
        <div className="flex items-end justify-between gap-2 lg:gap-3 flex-shrink-0">
          <div data-dropzone={zone('command')} className="flex flex-col items-center gap-1">
            <div className="flex gap-1 items-end" data-cardgroup="" onKeyDown={moveBetweenCards} style={{ minHeight: PILE_CARD_W * 1.4 }}>
              {board.command.length
                ? board.command.map(card => <TableCard key={card.iid} card={card} width={PILE_CARD_W} interactive onPointerDown={(e) => onCardPointerDown(e, card, 'command')} onContextMenu={(e) => onCardContextMenu(e, card, 'command')} onKey={(c, x, y, key) => onCardKey(c, 'command', x, y, key)} onHover={onHover} />)
                : <div style={{ width: PILE_CARD_W, height: PILE_CARD_W * 1.4, border: '1px dashed var(--color-border)', borderRadius: 4 }} />}
            </div>
            <span className="table-pile" style={{ color: player?.tax ? 'var(--gold)' : 'var(--color-text-muted)' }} title="Commander-Steuer">Commandzone{player?.tax ? ` · +${player.tax}` : ''}</span>
          </div>

          <div data-dropzone={zone('library')} className="flex flex-col items-center gap-1">
            <button type="button" onClick={libraryMenu} title="Bibliothek: ziehen, ansehen, durchsuchen, aufdecken, mischen …">
              {board.topOpen && board.library[0]
                ? <TableCard card={board.library[0]} width={PILE_CARD_W} onHover={onHover} />
                : <CardBack width={PILE_CARD_W} count={board.library.length} label={`Bibliothek, ${board.library.length} Karten`} />}
            </button>
            <span className="table-pile" style={{ color: board.topOpen ? 'var(--gold)' : 'var(--color-text-muted)' }}>{board.topOpen ? 'oben offen' : 'Bibliothek'}</span>
          </div>

          <div data-dropzone={zone('graveyard')} className="flex flex-col items-center gap-1">
            <button type="button" onClick={() => setViewer('graveyard')} title="Friedhof ansehen">
              {topOfGrave
                ? <TableCard card={topOfGrave} width={PILE_CARD_W} onHover={onHover} />
                : <div style={{ width: PILE_CARD_W, height: PILE_CARD_W * 1.4, border: '1px dashed var(--color-border)', borderRadius: 4 }} />}
            </button>
            <span className="table-pile tabular-nums whitespace-nowrap" style={{ color: 'var(--color-text-muted)' }}>Friedhof {board.graveyard.length}</span>
          </div>

          <div data-dropzone={zone('exile')} className="flex flex-col items-center gap-1">
            <button type="button" onClick={() => setViewer('exile')} title="Exil ansehen">
              {topOfExile
                ? <TableCard card={topOfExile} width={PILE_CARD_W} onHover={onHover} />
                : <div style={{ width: PILE_CARD_W, height: PILE_CARD_W * 1.4, border: '1px dashed var(--color-border)', borderRadius: 4 }} />}
            </button>
            <span className="table-pile tabular-nums" style={{ color: 'var(--color-text-muted)' }}>Exil {board.exile.length}</span>
          </div>

          {!narrow && phase !== 'setup' && <div className="flex flex-col gap-1.5 pb-4">{actions}</div>}
        </div>

        {/* Hand — only on this screen */}
        <div className="flex-1 min-w-0">
          {narrow && phase !== 'setup' && <div className="flex gap-2 mb-1.5">{actions}</div>}
          <div className="flex items-center gap-3 text-xs h-5 mb-1 whitespace-nowrap" style={{ color: 'var(--color-text-secondary)' }}>
            <span className="min-w-0 truncate" style={{ flexShrink: 4 }}>{label ? `Hand von ${label}` : 'Deine Hand'} <strong className="tabular-nums" style={{ color: 'var(--color-text)' }}>{board.hand.length}</strong></span>
            {isActive && phase === 'playing' && board.hand.length > 7 && (
              <span className="min-w-0 truncate font-semibold" style={{ color: 'var(--gold)' }} title="Am Ende deines Zugs auf sieben Karten abwerfen">Auf 7 abwerfen</span>
            )}
            {revealedCards.length > 0 ? (
              <>
                <span className="min-w-0 truncate" style={{ color: 'var(--gold)' }} title={revealedCards.map(card => card.name).join(', ')}>Alle sehen: {revealedCards.map(card => card.name).join(', ')}</span>
                <button type="button" onClick={() => act({ type: 'hideRevealed' })} className="ml-auto flex-shrink-0 underline">Wieder verdecken</button>
              </>
            ) : board.hand.length > 0 && (
              <button type="button" onClick={askShowHand} className="ml-auto flex-shrink-0 underline">Hand zeigen</button>
            )}
          </div>
          <HandRow
            cards={board.hand}
            width={handW}
            onCardKey={onCardKey}
            dropzone={zone('hand')}
            highlight={Boolean(drag)}
            draggingId={drag?.card.iid}
            onCardPointerDown={onCardPointerDown}
            onCardContextMenu={onCardContextMenu}
            onHover={onHover}
          />
        </div>
      </div>

      {/* The card following the pointer while dragging */}
      {drag && (
        <div className="fixed z-[125] pointer-events-none" style={{ left: drag.x, top: drag.y, opacity: 0.9 }}>
          <TableCard card={{ ...drag.card, tapped: false }} width={drag.from === 'battlefield' && drag.card.tapped ? drag.h : drag.w} />
        </div>
      )}

      <CardMenu menu={menu} onClose={() => setMenu(null)} />
      <CascadeDialog board={board} playerName={label} onHover={onHover} onResolve={({ cast, picks }) => act({ type: 'cascadeResolve', cast, picks })} />
      <NumberPrompt prompt={prompt} onClose={() => setPrompt(null)} />
      {pickingToken && (
        <TokenPicker
          onClose={() => setPickingToken(false)}
          onCreate={(template, count) => act({ type: 'token', tokens: [{ name: template.name, image: template.image, pt: template.pt }], count })}
        />
      )}
      {countersFor && (
        <CounterEditor
          card={board.battlefield.find(card => card.iid === countersFor)}
          onChange={(key, delta) => act({ type: 'counter', iid: countersFor, key, delta })}
          onClose={() => setCountersFor(null)}
        />
      )}

      {(viewer === 'graveyard' || viewer === 'exile') && (
        <ZoneViewer
          title={viewer === 'graveyard' ? 'Dein Friedhof' : 'Dein Exil'}
          cards={[...board[viewer]].reverse()}
          actions={pileActions(viewer)}
          onClose={() => setViewer(null)}
          onHover={onHover}
        />
      )}
      {viewer === 'search' && (
        <ZoneViewer
          title="Bibliothek durchsuchen"
          hint="Alphabetisch sortiert – die Reihenfolge der Bibliothek bleibt geheim. Danach mischen."
          cards={[...board.library].sort((a, b) => a.name.localeCompare(b.name))}
          actions={pileActions('search')}
          onClose={() => setViewer(null)}
          onHover={onHover}
          footer={<button type="button" onClick={() => { act({ type: 'shuffle' }); setViewer(null) }} className="btn-primary text-sm px-5 min-h-[40px]">Mischen &amp; schließen</button>}
        />
      )}
      {viewer?.top && (
        <TopCardsViewer
          cards={board.library.slice(0, viewer.top)}
          revealed={Boolean(viewer.reveal)}
          onHover={onHover}
          // Also when closed at the top or beside the window: the choices count; revealed cards are face down again.
          onDone={(result) => { act({ type: 'arrangeTop', ...result, revealed: Boolean(viewer.reveal) }); setViewer(null) }}
        />
      )}
    </section>
  )
}
