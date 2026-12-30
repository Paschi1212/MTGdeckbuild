import { Fragment, useEffect } from 'react'
import { useDialog } from '../../hooks/useDialog'

// Context menu for one of your cards (right-click, long-press, or tap on a hand card; Enter on a
// focused card). ↑ ↓ move through it, Esc closes it. An item with `group` starts a new part of
// the menu under that heading.
export default function CardMenu({ menu, onClose }) {
  const ref = useDialog(onClose, Boolean(menu))
  useEffect(() => {
    if (!menu) return undefined
    const close = (event) => { if (!ref.current?.contains(event.target)) onClose() }
    // Next tick: the press that opened the menu must not close it again.
    const timer = setTimeout(() => window.addEventListener('pointerdown', close), 0)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', close)
    }
  }, [menu, onClose, ref])
  if (!menu) return null

  const onKeyDown = (event) => {
    const items = [...ref.current.querySelectorAll('[role="menuitem"]')]
    const at = items.indexOf(document.activeElement)
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    items[(next + items.length) % items.length]?.focus()
  }

  const width = 272
  const left = Math.min(Math.max(8, menu.x - width / 2), window.innerWidth - width - 8)
  const groups = menu.items.filter(item => item.group).length
  const estimatedHeight = 38 * menu.items.length + 31 * groups + 48
  const top = menu.y + estimatedHeight > window.innerHeight - 8 ? Math.max(8, menu.y - estimatedHeight) : menu.y + 8

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={menu.title}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="fixed z-[130] py-1 overflow-y-auto"
      style={{ left, top, width, maxHeight: 'calc(100dvh - 16px)', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', boxShadow: '0 16px 40px rgba(0,0,0,0.45)' }}
    >
      <div className="px-3 py-2 text-xs font-semibold truncate" style={{ color: 'var(--color-text-muted)', borderBottom: '1px solid var(--color-border)' }}>{menu.title}</div>
      {menu.items.map((item, index) => (
        <Fragment key={item.label}>
        {item.group && <div className={`table-menu-group ${index ? '' : 'is-first'}`}>{item.group}</div>}
        <button
          type="button"
          role="menuitem"
          onClick={() => { item.onClick(); onClose() }}
          className="w-full text-left px-3 min-h-[38px] text-sm focus-visible:outline-none focus-visible:bg-[color:var(--color-accent-light)] hover:bg-[color:var(--color-accent-light)]"
          style={{ color: item.danger ? 'var(--r)' : 'var(--color-text)' }}
        >
          {item.label}
        </button>
        </Fragment>
      ))}
    </div>
  )
}
