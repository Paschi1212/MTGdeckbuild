import { useEffect, useRef, useState } from 'react'
import Icon from '../Icon'

// The turn order as a list to rearrange: ↑/↓ per player, or the whole direction reversed.
export function OrderList({ order, nameOf, onChange, statusOf, className = 'space-y-1' }) {
  const move = (index, delta) => {
    const next = [...order]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }
  return (
    <ol className={className}>
      {order.map((playerId, index) => (
        <li key={playerId} className="flex items-center gap-2 text-sm">
          <span className="w-5 text-right tabular-nums font-semibold" style={{ color: 'var(--color-text-muted)' }}>{index + 1}.</span>
          <span className="flex-1 min-w-0 truncate text-fg">{nameOf(playerId)}</span>
          {statusOf && <span className="text-xs whitespace-nowrap" style={{ color: 'var(--color-text-muted)' }}>{statusOf(playerId)}</span>}
          <button type="button" onClick={() => move(index, -1)} disabled={index === 0} className="tool is-add" aria-label={`${nameOf(playerId)} früher`} title="früher"><Icon name="up" size={16} /></button>
          <button type="button" onClick={() => move(index, 1)} disabled={index === order.length - 1} className="tool is-add" aria-label={`${nameOf(playerId)} später`} title="später"><Icon name="down" size={16} /></button>
        </li>
      ))}
    </ol>
  )
}

/**
 * During the game: a small ⇅ next to the round — for the rare cards that change the turn
 * order (reverse it, extra turns in between …). Deliberately quiet.
 */
export function TurnOrderButton({ order, nameOf, onSave }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(order)
  const ref = useRef(null)
  useEffect(() => { if (open) setDraft(order) }, [open, order])
  useEffect(() => {
    if (!open) return undefined
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false) }
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', onKey) }
  }, [open])

  const changed = draft.join() !== order.join()
  return (
    <span ref={ref} className="relative inline-block align-middle">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="turn-order ml-1 p-1.5 -my-1.5 text-xs leading-none"
        style={{ color: 'inherit' }}
        title="Zugreihenfolge ändern"
        aria-label="Zugreihenfolge ändern"
        aria-expanded={open}
      >
        <Icon name="swap" size={16} className="rotate-90" />
      </button>
      {open && (
        <div
          className="turn-order-pop absolute left-0 top-full mt-2 z-40 w-72 p-3 space-y-3 font-normal"
          style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', boxShadow: '0 16px 40px rgba(0,0,0,0.45)' }}
        >
          <div className="text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>Zugreihenfolge</div>
          <OrderList order={draft} nameOf={nameOf} onChange={setDraft} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setDraft(prev => [...prev].reverse())} className="btn-secondary text-xs px-3 min-h-[36px]">Richtung umkehren</button>
            <button type="button" onClick={() => { onSave(draft); setOpen(false) }} disabled={!changed} className="btn-primary text-xs px-3 min-h-[36px]">Übernehmen</button>
          </div>
        </div>
      )}
    </span>
  )
}
