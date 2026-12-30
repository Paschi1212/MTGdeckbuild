import { useLayoutEffect, useRef, useState } from 'react'
import { fieldLayout, counterLabel, roman } from '../../lib/table/board'
import { moveBetweenCards } from '../../lib/table/cardKeys'
import CardImage from '../CardImage'
import Icon from '../Icon'

// What a card's counters read like on the table: "+3/+3", "Loyalität 4", "Ladung 2".
function counterBadges(counters, saga = 0) {
  if (!counters) return []
  return Object.entries(counters).filter(([, n]) => n > 0).map(([key, n]) => {
    // Sagas: which chapter it is on, gold once the last one is reached (then it gets sacrificed).
    if (key === 'lore') return { key, text: `Kap. ${roman(n)}${saga ? `/${roman(saga)}` : ''}`, color: saga && n >= saga ? '#9a6b00' : '#6b5a2e' }
    if (key === '+1/+1') return { key, text: `+${n}/+${n}`, color: '#2ea043' }
    if (key === '-1/-1') return { key, text: `−${n}/−${n}`, color: '#da3633' }
    if (key === 'loyalty') return { key, text: String(n), title: `Loyalität ${n}`, color: '#6e40c9' }
    return { key, text: `${counterLabel(key)} ${n}`, color: '#3d444d' }
  })
}

// A card on the table at any size. Tapped cards lie sideways in a landscape frame, so the whole
// card stays visible (rotating only the picture would cut off both ends).
// Blue: a card under someone else's control than its owner's (`card.owner`).
const BORROWED = '#3a6db3'

// `onKey(card, x, y, key)`: makes the card reachable by keyboard (Enter / Space on it).
export function TableCard({ card, width, interactive = false, onPointerDown, onContextMenu, onClick, onHover, onKey, tabIndex = 0, style, dim = false }) {
  const height = Math.round(width * 7 / 5)
  const frameW = card.tapped ? height : width
  const frameH = card.tapped ? width : height
  const radius = Math.max(3, width * 0.05)
  const badge = Math.max(10, width * 0.1)
  const title = [card.name, card.owner && `gehört ${card.ownerName || 'jemand anderem'}`, card.token && 'Spielmarke', card.tapped && 'getappt', ...counterBadges(card.counters, card.saga).map(b => b.title || b.text)].filter(Boolean).join(', ')
  const keyboard = onKey ? {
    role: 'button',
    tabIndex,
    'data-card': card.iid,
    'aria-label': title,
    onKeyDown: (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      const rect = event.currentTarget.getBoundingClientRect()
      onKey(card, rect.left + rect.width / 2, rect.top + rect.height / 2, event.key)
    },
    // Reached with the keyboard: the big picture shows as under the mouse.
    onFocus: (event) => {
      if (!event.currentTarget.matches(':focus-visible')) return
      const rect = event.currentTarget.getBoundingClientRect()
      onHover?.(card, { clientX: rect.right, clientY: rect.top + rect.height / 2 })
    },
    onBlur: () => onHover?.(null)
  } : null
  return (
    <div
      {...keyboard}
      className="relative select-none flex-shrink-0"
      style={{
        width: frameW,
        height: frameH,
        touchAction: interactive ? 'none' : 'auto',
        cursor: interactive ? 'grab' : onHover ? 'zoom-in' : 'default',
        opacity: dim ? 0.35 : 1,
        ...style
      }}
      onPointerDown={onPointerDown}
      onContextMenu={onContextMenu}
      onClick={onClick}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') onHover?.(card, e) }}
      onPointerMove={(e) => { if (e.pointerType === 'mouse') onHover?.(card, e) }}
      onPointerLeave={() => onHover?.(null)}
      title={title}
    >
      <div
        className="absolute left-1/2 top-1/2"
        style={{ width, height, transform: `translate(-50%, -50%) rotate(${(card.tapped ? 90 : 0) + (card.rotated ? 180 : 0)}deg)`, transition: 'transform 0.15s ease' }}
      >
        {card.image ? (
          <CardImage name={card.token ? null : card.name} src={card.image} draggable={false} className="w-full h-full object-cover block" style={{ borderRadius: radius, boxShadow: card.owner ? `0 0 0 2px ${BORROWED}` : '0 1px 3px rgba(0,0,0,0.5)' }} />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center text-center leading-tight p-1"
            style={{ background: '#2a2d33', color: '#e8eaed', fontSize: Math.max(10, width * 0.11), borderRadius: radius, border: '1px solid #3a3e45' }}
          >
            {card.name}{card.pt ? <><br />{card.pt}</> : null}
          </div>
        )}
      </div>
      {card.token && (
        <span
          className="absolute left-0 top-0 px-1 font-semibold"
          style={{ fontSize: badge, background: 'rgba(29,31,36,0.85)', color: '#e8eaed', borderRadius: '3px 0 3px 0', lineHeight: 1.4 }}
          title="Spielmarke"
        >
          {width < 90 ? card.pt || 'Marke' : `Spielmarke${card.image && card.pt ? ` ${card.pt}` : ''}`}
        </span>
      )}
      {card.owner && (
        // Borrowed: whose card it is — it goes back to them when it leaves the battlefield.
        <span
          className="absolute left-0 font-semibold truncate pointer-events-none"
          style={{ top: card.token ? badge * 1.4 : 0, maxWidth: '100%', fontSize: badge, background: BORROWED, color: '#fff', borderRadius: '3px 0 3px 0', lineHeight: 1.4, padding: '0 3px' }}
        >
          {card.ownerName || '?'}
        </span>
      )}
      {card.back?.image && !card.token && (
        // Double-faced: turn it over in the card menu; gold = the back face is up. (No "1/2" — it
        // would read like power/toughness.)
        <span
          className="absolute right-0 top-0 font-bold pointer-events-none"
          style={{ fontSize: badge, background: card.flipped ? 'var(--gold, #c99a2e)' : 'rgba(29,31,36,0.85)', color: card.flipped ? 'var(--on-gold)' : '#e8eaed', borderRadius: '0 3px 0 3px', lineHeight: 1.4, padding: '2px 3px' }}
          title={card.flipped ? 'Doppelseitig – Rückseite oben' : 'Doppelseitig – im Kartenmenü umdrehen'}
        >
          <Icon name="refresh" size={Math.round(badge * 1.25)} />
        </span>
      )}
      {counterBadges(card.counters, card.saga).length > 0 && (
        <span className="absolute left-0 right-0 bottom-0 flex flex-wrap justify-center gap-0.5 p-0.5 pointer-events-none">
          {counterBadges(card.counters, card.saga).map(badge => (
            <span
              key={badge.key}
              className="font-bold tabular-nums whitespace-nowrap"
              style={{ fontSize: Math.max(11, width * 0.13), background: badge.color, color: '#fff', borderRadius: 3, padding: '0 3px', lineHeight: 1.35, boxShadow: '0 1px 2px rgba(0,0,0,0.6)' }}
            >
              {badge.text}
            </span>
          ))}
        </span>
      )}
      {card.commander && (
        <span
          className="absolute -top-1 -right-1 rounded-full flex items-center justify-center"
          style={{ width: Math.max(17, width * 0.2), height: Math.max(17, width * 0.2), background: 'var(--gold)', color: 'var(--on-gold)', fontSize: Math.max(11, width * 0.12), fontWeight: 700 }}
          title="Commander"
        >
          C
        </span>
      )}
    </div>
  )
}

/** The back of a card — for the library pile and face-down hand counts. */
export function CardBack({ width, count, label }) {
  const height = Math.round(width * 7 / 5)
  return (
    <div
      className="relative flex items-center justify-center flex-shrink-0"
      style={{
        width, height,
        borderRadius: Math.max(3, width * 0.05),
        background: 'repeating-linear-gradient(45deg, #2b2418 0 6px, #241e14 6px 12px)',
        border: '2px solid #4a3b22',
        color: '#d8b978'
      }}
      aria-label={label}
    >
      {count != null && <span className="text-sm font-bold tabular-nums" style={{ textShadow: '0 1px 2px #000' }}>{count}</span>}
    </div>
  )
}

/**
 * A battlefield filling whatever space it gets, drawn from virtual coordinates (fieldLayout).
 * `dropzone` marks it as a target for dragged cards (own board only); `onCardPointerDown` makes
 * cards interactive; `onOpen`: a click on a (read-only) battlefield opens it big.
 */
export function Battlefield({ cards, dropzone, onCardPointerDown, onCardContextMenu, onCardClick, onCardKey, onHover, emptyText, highlight, onOpen }) {
  const ref = useRef(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    if (!ref.current) return undefined
    const measure = () => setSize({ width: ref.current.clientWidth, height: ref.current.clientHeight })
    const observer = new ResizeObserver(measure)
    observer.observe(ref.current)
    measure()
    return () => observer.disconnect()
  }, [])
  const layout = fieldLayout(size.width, size.height)
  return (
    <div
      ref={ref}
      data-dropzone={dropzone}
      data-cardgroup=""
      onKeyDown={moveBetweenCards}
      className="relative overflow-hidden w-full flex-1 min-h-0"
      onClick={onOpen}
      style={{
        cursor: onOpen ? 'zoom-in' : undefined,
        background: highlight ? 'rgba(205,178,126,0.08)' : 'rgba(255,255,255,0.025)',
        border: `1px ${highlight ? 'dashed' : 'solid'} ${highlight ? 'var(--gold)' : 'var(--color-border)'}`,
        borderRadius: 'var(--radius-md)'
      }}
    >
      {cards.length === 0 && emptyText && (
        <p className="absolute inset-0 m-0 flex items-center justify-center text-xs text-center px-4 pointer-events-none" style={{ color: 'var(--color-text-muted)' }}>{emptyText}</p>
      )}
      {size.width > 0 && size.height > 0 && cards.map((card, index) => (
        <TableCard
          key={card.iid}
          card={card}
          width={layout.cardW}
          interactive={Boolean(onCardPointerDown)}
          onPointerDown={onCardPointerDown ? (e) => onCardPointerDown(e, card, 'battlefield') : undefined}
          onContextMenu={onCardContextMenu ? (e) => onCardContextMenu(e, card, 'battlefield') : undefined}
          onClick={onCardClick ? (e) => onCardClick(e, card) : undefined}
          onKey={onCardKey ? (c, x, y, key) => onCardKey(c, 'battlefield', x, y, key) : undefined}
          tabIndex={index === 0 ? 0 : -1}
          onHover={onHover}
          style={{ position: 'absolute', ...layout.place(card) }}
        />
      ))}
    </div>
  )
}

/** Big picture of a card next to the mouse — the table cards are small, the text matters. */
export function HoverPreview({ preview }) {
  if (!preview?.card?.image) return null
  const width = 250
  const height = 350
  const left = preview.x + 24 + width > window.innerWidth ? preview.x - 24 - width : preview.x + 24
  const top = Math.min(Math.max(preview.y - height / 2, 8), window.innerHeight - height - 8)
  return (
    <CardImage
      name={preview.card.token ? null : preview.card.name}
      src={preview.card.image}
      alt=""
      className="fixed z-[120] pointer-events-none"
      style={{ left, top, width, borderRadius: 12, boxShadow: '0 16px 40px rgba(0,0,0,0.6)', transform: preview.card.rotated ? 'rotate(180deg)' : 'none' }}
    />
  )
}
