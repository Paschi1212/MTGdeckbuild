import { useState } from 'react'
import Icon from '../Icon'
import { useDialog } from '../../hooks/useDialog'
import { TableCard } from './TableCard'

// A pile opened up: graveyard, exile (anyone's, read-only for others), searching your library,
// or looking at its top cards. `actions(card)` → buttons per card; `footer` → buttons below.
// `closeLabel`: the button at the top (and a click beside the window) — "Fertig" where closing
// applies what was chosen.
export default function ZoneViewer({ title, hint, cards, actions, footer, onClose, onHover, closeLabel = 'Schließen' }) {
  const box = useDialog(onClose)
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" style={{ background: 'rgba(8,8,10,0.85)' }} onClick={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="w-full max-w-4xl max-h-[85vh] flex flex-col"
        style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3" style={{ borderBottom: '1px solid var(--color-border)' }}>
          <div>
            <h3 className="font-bold text-fg">{title} <span className="font-normal tabular-nums" style={{ color: 'var(--color-text-muted)' }}>({cards.length})</span></h3>
            {hint && <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{hint}</p>}
          </div>
          <button type="button" onClick={onClose} className="btn-secondary text-sm px-4 min-h-[40px]">{closeLabel}</button>
        </div>
        <div className="overflow-y-auto p-4">
          {cards.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Leer.</p>
          ) : (
            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>
              {cards.map((card, index) => (
                <div key={card.iid} className="flex flex-col items-center gap-1.5">
                  <TableCard card={{ ...card, tapped: false }} width={130} onHover={onHover} />
                  {actions && <div className="flex flex-wrap justify-center gap-1">{actions(card, index)}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
        {footer && <div className="flex flex-wrap justify-end gap-2 px-4 py-3" style={{ borderTop: '1px solid var(--color-border)' }}>{footer}</div>}
      </div>
    </div>
  )
}

export function SmallButton({ children, onClick, title }) {
  return (
    <button type="button" onClick={onClick} title={title} className="btn-secondary text-xs px-2 min-h-[32px]">{children}</button>
  )
}

/** Looking at the top N: keep on top (in order), send to the bottom, or to the graveyard. */
// `revealed`: the cards are face up for everyone (revealed from the library) — same choices,
// the heading says so.
const CHOICES = ['keep', 'bottom', 'hand', 'field', 'grave', 'exile']
const CHOICE_LABEL = { keep: 'oben', bottom: 'unten', hand: 'Hand', field: 'Spielfeld', grave: 'Friedhof', exile: 'Exil' }

// However the window is left — "Fertig" below, the button at the top, a click beside it — the
// choices count (all "oben" = everything stays as it was). `onClose` is no longer used for that.
export function TopCardsViewer({ cards: cardsNow, onDone, onHover, revealed = false }) {
  // The cards as they were when the window opened — the library may change meanwhile (the automatic
  // draw); board.js only moves what is still in the library.
  const [cards] = useState(cardsNow)
  const [decision, setDecision] = useState(() => Object.fromEntries(cards.map(card => [card.iid, 'keep'])))
  const [order, setOrder] = useState(cards.map(card => card.iid))
  const byId = Object.fromEntries(cards.map(card => [card.iid, card]))
  const ordered = order.map(iid => byId[iid])
  const moveUp = (index) => setOrder(prev => {
    if (index === 0) return prev
    const next = [...prev]
    ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
    return next
  })
  const pick = (choice) => ordered.filter(card => decision[card.iid] === choice)
  const finish = () => onDone({
    keep: pick('keep'), bottom: pick('bottom'), hand: pick('hand'), field: pick('field'), grave: pick('grave'), exile: pick('exile')
  })
  return (
    <ZoneViewer
      title={revealed ? `Aufgedeckt – alle sehen ${cards.length === 1 ? 'diese Karte' : 'diese Karten'}` : 'Oberste Karten der Bibliothek'}
      hint="Links liegt oben, der Pfeil ändert die Reihenfolge. Je Karte wählen, wohin sie kommt. Was nach unten geht, kommt in dieser Reihenfolge unter die Bibliothek (die letzte ganz unten)."
      cards={ordered}
      onClose={finish}
      closeLabel="Fertig"
      onHover={onHover}
      actions={(card, index) => (
        <>
          {CHOICES.map(choice => (
            <button
              key={choice}
              type="button"
              onClick={() => setDecision(prev => ({ ...prev, [card.iid]: choice }))}
              className="text-xs px-2 min-h-[32px]"
              aria-pressed={decision[card.iid] === choice}
              style={{
                background: decision[card.iid] === choice ? 'var(--color-accent)' : 'var(--color-surface)',
                color: decision[card.iid] === choice ? 'var(--color-bg)' : 'var(--color-text)',
                border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)'
              }}
            >
              {CHOICE_LABEL[choice]}
            </button>
          ))}
          {index > 0 && <SmallButton onClick={() => moveUp(index)} title="Eine Position nach oben"><Icon name="up" size={15} /></SmallButton>}
        </>
      )}
      footer={<button type="button" onClick={finish} className="btn-primary text-sm px-5 min-h-[40px]">{revealed ? 'Fertig – wieder verdecken' : 'Fertig'}</button>}
    />
  )
}
