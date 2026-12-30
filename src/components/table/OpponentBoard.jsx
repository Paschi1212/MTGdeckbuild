import { useState } from 'react'
import BoardHeader from './BoardHeader'
import ZoneViewer, { SmallButton } from './ZoneViewer'
import CardMenu from './CardMenu'
import { Battlefield, TableCard } from './TableCard'
import Icon from '../Icon'

function Pile({ label, count, onClick, highlight = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick || !count}
      className="pile-link min-h-[26px] [@media(pointer:coarse)]:min-h-[40px] tabular-nums whitespace-nowrap"
      style={{ color: highlight ? 'var(--gold)' : 'var(--color-text-secondary)', cursor: onClick && count ? 'pointer' : 'default' }}
    >
      {label} <strong style={{ color: highlight ? 'var(--gold)' : 'var(--color-text)' }}>{count}</strong>
    </button>
  )
}

// Another player's side of the table — exactly as they laid it out, scaled to fit.
// `onZoom`: opens this board big (button and click on the battlefield); `large`: that big view itself.
// `cardActions(card, zone)` → [{ label, onClick }] for your seat (gain control, copy …); none for spectators.
export default function OpponentBoard({ seat, seats, player, snapshot, isActive, isMonarch, online, dispatch, onDetails, onHover, onShowCard, cardActions, dense = false, onZoom, large = false }) {
  const [viewing, setViewing] = useState(null) // 'graveyard' | 'exile' | 'revealed'
  const [menu, setMenu] = useState(null)
  // Right-click on someone else's card (in the big view also a tap): its menu — or just show it big.
  const openMenu = (event, card, zone) => {
    event.preventDefault()
    event.stopPropagation()
    const actions = cardActions?.(card, zone) || []
    if (!actions.length) { onShowCard?.(card); return }
    setMenu({
      title: `${card.name} · ${seat.name}${card.owner ? ` · gehört ${card.ownerName || '?'}` : ''}`,
      x: event.clientX,
      y: event.clientY,
      items: [...(onShowCard ? [{ label: 'Groß anzeigen', onClick: () => onShowCard(card) }] : []), ...actions]
    })
  }
  const keyMenu = onShowCard || cardActions
    ? (card, zone, x, y) => openMenu({ preventDefault() {}, stopPropagation() {}, clientX: x, clientY: y }, card, zone)
    : undefined
  const showBig = onShowCard || cardActions ? (event, card) => openMenu(event, card, 'command') : undefined
  const board = snapshot || { battlefield: [], graveyard: [], exile: [], command: [], hand: 0, library: 0 }
  return (
    <section
      data-seat-board={seat.playerId}
      className="play-mat flex flex-col overflow-hidden min-h-0 min-w-0 flex-1"
      aria-label={`Board von ${seat.name}`}
      style={{ background: 'var(--color-surface)', border: `${isActive ? 2 : 1}px solid ${isActive ? 'var(--gold)' : 'var(--color-border)'}`, borderRadius: 'var(--radius-md)' }}
    >
      <BoardHeader seat={seat} seats={seats} player={player} isMonarch={isMonarch} online={online} dispatch={dispatch} onDetails={onDetails} dense={dense} />
      <div className="relative flex-1 min-h-0 flex px-1.5 pt-1.5">
        <Battlefield
          cards={board.battlefield}
          onHover={onHover}
          onCardContextMenu={onShowCard || cardActions ? (event, card) => openMenu(event, card, 'battlefield') : undefined}
          onCardClick={large && cardActions ? (event, card) => openMenu(event, card, 'battlefield') : undefined}
          onCardKey={keyMenu}
          onOpen={onZoom}
          emptyText={snapshot ? 'Noch nichts ausgespielt' : 'Board wird geladen …'}
        />
        {onZoom && (
          <button type="button" onClick={onZoom} className="board-zoom absolute right-2 top-2 w-7 h-7 [@media(pointer:coarse)]:w-10 [@media(pointer:coarse)]:h-10 inline-flex items-center justify-center" aria-label={`Board von ${seat.name} groß ansehen`} title="Groß ansehen">
            <Icon name="expand" size={16} />
          </button>
        )}
      </div>
      <div className={`flex flex-wrap items-center px-2 py-0.5 flex-shrink-0 ${large ? 'gap-x-4 text-sm' : dense ? 'gap-x-2 text-[11px]' : 'gap-x-3 text-xs'}`}>
        {board.command.map(card => <TableCard key={card.iid} card={card} width={large ? 60 : 20} onHover={onHover} onContextMenu={showBig ? (event) => showBig(event, card) : undefined} onKey={keyMenu ? (c, x, y) => keyMenu(c, 'command', x, y) : undefined} />)}
        <Pile label="Hand" count={board.hand} />
        <span className="inline-flex items-center gap-1">
          <Pile label="Bibliothek" count={board.library} />
          {board.libraryTop && <TableCard card={board.libraryTop} width={large ? 60 : 20} onHover={onHover} onContextMenu={showBig ? (event) => showBig(event, board.libraryTop) : undefined} onKey={keyMenu ? (c, x, y) => keyMenu(c, 'command', x, y) : undefined} />}
        </span>
        <Pile label="Friedhof" count={board.graveyard.length} onClick={() => setViewing('graveyard')} />
        <Pile label="Exil" count={board.exile.length} onClick={() => setViewing('exile')} />
        {board.revealed?.length > 0 && <Pile label="Zeigt" count={board.revealed.length} onClick={() => setViewing('revealed')} highlight />}
      </div>
      {viewing && (
        <ZoneViewer
          title={viewing === 'revealed' ? `${seat.name} zeigt` : `${viewing === 'graveyard' ? 'Friedhof' : 'Exil'} von ${seat.name}`}
          cards={[...(board[viewing] || [])].reverse()}
          onClose={() => setViewing(null)}
          onHover={onHover}
          actions={cardActions ? (card) => cardActions(card, viewing).map(action => (
            <SmallButton key={action.label} onClick={() => { action.onClick(); setViewing(null) }}>{action.short || action.label}</SmallButton>
          )) : undefined}
        />
      )}
      <CardMenu menu={menu} onClose={() => setMenu(null)} />
    </section>
  )
}
