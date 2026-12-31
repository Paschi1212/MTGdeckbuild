import { useEffect, useRef, useState } from 'react'
import { isCombatStep, stepLabel } from '../../lib/table/game'

// "Extra" in the turn bar: an extra turn for a player (Time Warp, Nexus of Fate …) or an
// additional combat phase in this turn (Relentless Assault, Aurelia, Moraug …). Rules 500.7 /
// 500.8: an extra turn comes right after this one (the newest first), an additional phase right
// after the current step. Pending extra turns are listed and can be struck again.
export default function ExtraTurnMenu({ state, players, nameOf, canUntap, onExtraTurn, onCancelExtra, onExtraCombat }) {
  const [open, setOpen] = useState(false)
  const { turn } = state
  const current = stepLabel(turn.steps, turn.step)
  // "After this main phase, an additional combat phase followed by an additional main phase" is
  // the usual wording; during combat it's mostly "after this phase, an additional combat phase".
  const [withMain, setWithMain] = useState(!isCombatStep(turn.step))
  const [untap, setUntap] = useState(false)
  useEffect(() => { if (open) { setWithMain(!isCombatStep(turn.step)); setUntap(false) } }, [open, turn.step])
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false) }
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', onKey) }
  }, [open])
  const pending = state.extraTurns || []

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} className="btn-secondary text-sm px-3 min-h-[40px] whitespace-nowrap" title="Extra-Zug oder zusätzliche Kampfphase">
        {pending.length ? `Extra-Züge (${pending.length})` : 'Extra-Zug, Extra-Kampf …'}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Extra-Zug oder Kampfphase"
          className="table-pop absolute right-0 z-[60] mt-2 w-[300px] max-xl:fixed max-xl:left-auto max-xl:right-2 max-xl:top-auto max-xl:bottom-2 max-w-[calc(100vw-2rem)] p-3 space-y-3 text-sm"
          style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', boxShadow: '0 16px 40px rgba(0,0,0,0.45)' }}
        >
          <section>
            <h3 className="font-semibold text-fg mb-1">Extra-Zug</h3>
            <p className="text-xs mb-2" style={{ color: 'var(--color-text-muted)' }}>Kommt direkt nach diesem Zug, danach geht die Reihenfolge normal weiter.</p>
            <div className="flex flex-wrap gap-1.5">
              {players.map(seat => (
                <button key={seat.playerId} type="button" onClick={() => onExtraTurn(seat.playerId)} className="text-xs px-2.5 min-h-[34px]" style={{ background: 'var(--color-bg)', border: `1px solid ${seat.playerId === turn.player ? 'var(--gold)' : 'var(--color-border)'}`, borderRadius: 'var(--radius-sm)', color: 'var(--color-text)' }}>
                  für {seat.name}
                </button>
              ))}
            </div>
            {pending.length > 0 && (
              <ol className="mt-2 space-y-1">
                {[...pending].reverse().map((item, index) => (
                  <li key={item.id} className="flex items-center gap-2 text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                    <span className="flex-1">{index === 0 ? 'Als Nächstes' : `Danach (${index + 1}.)`}: Extra-Zug für <strong className="text-fg">{nameOf(item.target)}</strong></span>
                    <button type="button" onClick={() => onCancelExtra(item.id)} className="underline" style={{ color: 'var(--color-text-muted)' }} aria-label={`Extra-Zug für ${nameOf(item.target)} streichen`}>streichen</button>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {state.phase === 'playing' && (
            <section style={{ borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
              <h3 className="font-semibold text-fg mb-1">Zusätzliche Kampfphase</h3>
              <p className="text-xs mb-2" style={{ color: 'var(--color-text-muted)' }}>In diesem Zug von {nameOf(turn.player)}, direkt nach „{current}“.</p>
              <label className="flex items-start gap-2 text-xs mb-1.5 cursor-pointer" style={{ color: 'var(--color-text-secondary)' }}>
                <input type="checkbox" checked={withMain} onChange={(e) => setWithMain(e.target.checked)} className="mt-0.5" />
                <span>danach eine zusätzliche Hauptphase <span style={{ color: 'var(--color-text-muted)' }}>(z. B. Relentless Assault, Moraug)</span></span>
              </label>
              {canUntap && (
                <label className="flex items-start gap-2 text-xs mb-2 cursor-pointer" style={{ color: 'var(--color-text-secondary)' }}>
                  <input type="checkbox" checked={untap} onChange={(e) => setUntap(e.target.checked)} className="mt-0.5" />
                  <span>alle eigenen Kreaturen enttappen <span style={{ color: 'var(--color-text-muted)' }}>(z. B. Aggravated Assault, Aurelia)</span></span>
                </label>
              )}
              <button type="button" onClick={() => { onExtraCombat({ withMain, untap: canUntap && untap }); setOpen(false) }} className="btn-primary w-full text-sm min-h-[40px]">
                Kampfphase einfügen
              </button>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
