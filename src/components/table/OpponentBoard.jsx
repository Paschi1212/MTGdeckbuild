import { useState } from 'react'
import BoardHeader from './BoardHeader'
import ZoneViewer, { SmallButton } from './ZoneViewer'
import CardMenu from './CardMenu'
import { Battlefield, TableCard } from './TableCard'

function Pile({ label, count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick || !count}
      className="text-xs px-2 min-h-[32px] tabular-nums"
      style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text-secondary)', cursor: onClick && count ? 'pointer' : 'default' }}
    >
      {label} <strong style={{ color: 'var(--color-text)' }}>{count}</strong>
    </button>
  )
}

// Another player's side of the table — exactly as they laid it out, scaled to fit.
// `onZoom`: opens this board big (button and click on the battlefield); `large`: that big view itself.
// `cardActions(card, zone)` → [{ label, onClick }] for your seat (gain control, copy …); none for spectators.
export default function OpponentBoard({ seat, seats, player, snapshot, isActive, isMonarch, online, dispatch, onDetails, onHover, onShowCard, cardActions, compact = false, onZoom, large = false }) {
  const [viewing, setViewing] = useState(null) // 'graveyard' | 'exile'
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
  const showBig = onShowCard || cardActions ? (event, card) => openMenu(event, card, 'command') : undefined
  const board = snapshot || { battlefield: [], graveyard: [], exile: [], command: [], hand: 0, library: 0 }
  return (
    <section
      data-seat-board={seat.playerId}
      className="play-mat flex flex-col overflow-hidden"
      style={{ background: 'var(--color-surface)', border: `${isActive ? 2 : 1}px solid ${isActive ? 'var(--gold)' : 'var(--color-border)'}`, borderRadius: 'var(--radius-md)' }}
    >
      <BoardHeader seat={seat} seats={seats} player={player} isMonarch={isMonarch} online={online} dispatch={dispatch} onDetails={onDetails} />
      <div className="p-2">
        <Battlefield
          cards={board.battlefield}
          onHover={onHover}
          onCardContextMenu={onShowCard || cardActions ? (event, card) => openMenu(event, card, 'battlefield') : undefined}
          onCardClick={large && cardActions ? (event, card) => openMenu(event, card, 'battlefield') : undefined}
          onOpen={onZoom}
          maxHeight={large ? 'calc(100vh - 17rem)' : compact ? '22vh' : '30vh'}
          emptyText={snapshot ? 'Noch nichts ausgespielt' : 'Board wird geladen …'}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 px-2 pb-2">
        {board.command.map(card => <TableCard key={card.iid} card={card} width={large ? 60 : 30} onHover={onHover} onContextMenu={showBig ? (event) => showBig(event, card) : undefined} />)}
        <Pile label="Hand" count={board.hand} />
        <Pile label="Bibliothek" count={board.library} />
        <Pile label="Friedhof" count={board.graveyard.length} onClick={() => setViewing('graveyard')} />
        <Pile label="Exil" count={board.exile.length} onClick={() => setViewing('exile')} />
        {onZoom && (
          <button type="button" onClick={onZoom} className="ml-auto text-xs px-2 min-h-[32px]" style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text-secondary)' }} title={`Board von ${seat.name} groß ansehen`}>
            ⤢ Groß
          </button>
        )}
      </div>
      {/* Cards this player shows from hand or library, and an open top card. */}
      {(board.revealed?.length > 0 || board.libraryTop) && (
        <div className="flex flex-wrap items-end gap-2 px-2 pb-2">
          {board.revealed?.length > 0 && (
            <div>
              <p className="text-[11px] mb-1 font-semibold" style={{ color: 'var(--gold)' }}>Zeigt</p>
              <div className="flex flex-wrap gap-1">
                {board.revealed.map(card => (
                  <span key={card.iid} title={card.from === 'hand' ? 'von der Hand' : 'aus der Bibliothek'}>
                    <TableCard card={card} width={large ? 80 : 50} onHover={onHover} onContextMenu={showBig ? (event) => showBig(event, card) : undefined} />
                  </span>
                ))}
              </div>
            </div>
          )}
          {board.libraryTop && (
            <div>
              <p className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Bibliothek oben offen</p>
              <TableCard card={board.libraryTop} width={large ? 80 : 50} onHover={onHover} onContextMenu={showBig ? (event) => showBig(event, board.libraryTop) : undefined} />
            </div>
          )}
        </div>
      )}
      {viewing && (
        <ZoneViewer
          title={`${viewing === 'graveyard' ? 'Friedhof' : 'Exil'} von ${seat.name}`}
          cards={[...board[viewing]].reverse()}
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
