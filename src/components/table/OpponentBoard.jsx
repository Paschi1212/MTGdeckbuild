import { useState } from 'react'
import BoardHeader from './BoardHeader'
import ZoneViewer from './ZoneViewer'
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
export default function OpponentBoard({ seat, seats, player, snapshot, isActive, isMonarch, online, dispatch, onDetails, onHover, onShowCard, compact = false, onZoom, large = false }) {
  // Right-click on someone else's card: show it big (their cards have no menu here).
  const showBig = onShowCard ? (event, card) => { event.preventDefault(); event.stopPropagation(); onShowCard(card) } : undefined
  const [viewing, setViewing] = useState(null) // 'graveyard' | 'exile'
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
          onCardContextMenu={showBig}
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
        />
      )}
    </section>
  )
}
