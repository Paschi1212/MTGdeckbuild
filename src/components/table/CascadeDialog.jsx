import { useEffect, useState } from 'react'
import { useDialog } from '../../hooks/useDialog'
import { TableCard } from './TableCard'

// Cascade (702.85): the cards exiled from the top of the library, the hit marked in gold. The
// player casts it for free or not; the rest goes to the bottom in a random order. The exiled
// cards lie face up in exile meanwhile, so the others see them too.
// Every card has its own choice for the exceptions (Averna puts a land onto the battlefield
// tapped, another effect lets a different card be cast, a card goes to the hand …).
// Stays open until decided — also after a reload (board.cascade).
const CHOICES = [
  { key: 'cast', label: 'Gratis wirken', spell: true },
  { key: 'battlefield', label: 'Spielfeld' },
  { key: 'tapped', label: 'Spielfeld getappt' },
  { key: 'hand', label: 'Hand' },
  { key: 'graveyard', label: 'Friedhof' },
  { key: 'exile', label: 'Im Exil lassen' },
  { key: 'bottom', label: 'Unter Bibliothek' }
]
const isLand = (card) => /\bLand\b/.test(String(card?.type || '').split('//')[0])

export default function CascadeDialog({ board, playerName, onResolve, onHover }) {
  const current = board?.cascade
  const signature = current ? current.iids.join('|') : ''
  const defaults = () => (current?.hit ? { [current.hit]: 'cast' } : {})
  const [picks, setPicks] = useState(defaults)
  const box = useDialog(null, Boolean(current)) // has to be decided, so Esc doesn't close it
  // A new cascade (the next instance) starts with the defaults again.
  useEffect(() => { setPicks(defaults()) }, [signature]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!current) return null
  const exiled = current.iids.map(iid => board.exile.find(card => card.iid === iid)).filter(Boolean)
  const hit = exiled.find(card => card.iid === current.hit) || null
  const pickOf = (card) => picks[card.iid] || 'bottom'
  const choose = (card, key) => setPicks(prev => {
    const next = { ...prev }
    // Only one spell is cast for free.
    if (key === 'cast') for (const iid of Object.keys(next)) if (next[iid] === 'cast') delete next[iid]
    if (key === 'bottom') delete next[card.iid]
    else next[card.iid] = key
    return next
  })
  const cast = exiled.find(card => pickOf(card) === 'cast') || null
  const bottom = exiled.filter(card => pickOf(card) === 'bottom').length
  const special = exiled.some(card => pickOf(card) !== 'bottom' && !(card === hit && pickOf(card) === 'cast'))
  const unknownMv = cast && typeof cast.mv !== 'number'
  const twoFaced = cast && (cast.back?.image || cast.name.includes(' // '))
  const resolve = (chosen) => onResolve({ cast: Boolean(chosen.cast), picks: chosen.picks })

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" style={{ background: 'rgba(8,8,10,0.85)' }}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cascade-title"
        className="w-full max-w-4xl max-h-[88vh] flex flex-col"
        style={{ background: 'var(--color-surface)', border: '1px solid var(--gold)', borderRadius: 'var(--radius-md)' }}
      >
        <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--color-border)' }}>
          <h3 id="cascade-title" className="font-bold text-fg">
            Kaskade{current.source ? ` · ${current.source}` : ''}{playerName ? ` · ${playerName}` : ''}
          </h3>
          <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>
            Gesucht: eine Nichtland-Karte mit Manawert unter <strong className="text-fg tabular-nums">{current.mv}</strong>.
            {' '}<span className="tabular-nums">{exiled.length}</span> {exiled.length === 1 ? 'Karte' : 'Karten'} ins Exil geschickt – alle sehen sie.
            {current.left > 0 && <> Danach noch <strong className="text-fg">{current.left}×</strong> Kaskade.</>}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
            Für Ausnahmen (z. B. Averna: ein Land getappt aufs Spielfeld) kannst du unter jeder Karte wählen, wohin sie geht.
          </p>
        </div>

        <div className="overflow-y-auto p-4">
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
            {exiled.map(card => {
              const isHit = card === hit
              const pick = pickOf(card)
              const accent = pick === 'cast' ? 'var(--gold)' : pick !== 'bottom' ? 'var(--color-text)' : 'transparent'
              return (
                <div key={card.iid} className="flex flex-col items-center gap-1.5 p-1.5 text-xs font-semibold" style={{ border: `2px solid ${accent}`, borderRadius: 'var(--radius-sm)', color: isHit ? 'var(--gold)' : 'var(--color-text-muted)' }}>
                  <TableCard card={card} width={112} onHover={onHover} dim={pick === 'bottom'} />
                  <span className="tabular-nums text-center">
                    {isHit ? 'Treffer' : isLand(card) ? 'Land' : typeof card.mv === 'number' ? `Manawert ${card.mv}` : 'übersprungen'}
                    {isHit && typeof card.mv === 'number' ? ` · Manawert ${card.mv}` : ''}
                  </span>
                  <select
                    value={pick}
                    onChange={(e) => choose(card, e.target.value)}
                    aria-label={`${card.name}: wohin?`}
                    className="w-full text-xs px-1.5 min-h-[32px] font-normal"
                    style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text)' }}
                  >
                    {CHOICES.filter(choice => !choice.spell || !isLand(card)).map(choice => (
                      <option key={choice.key} value={choice.key}>{choice.label}</option>
                    ))}
                  </select>
                </div>
              )
            })}
          </div>
          {!hit && <p className="text-sm mt-3" style={{ color: 'var(--color-text-secondary)' }}>Keine passende Karte in der Bibliothek.</p>}
          {unknownMv && <p className="text-sm mt-3" style={{ color: 'var(--gold)' }}>Der Manawert von {cast.name} ist unbekannt – prüfe selbst, ob er unter {current.mv} liegt.</p>}
          {twoFaced && <p className="text-xs mt-3" style={{ color: 'var(--color-text-muted)' }}>Doppelseitig oder geteilt: kostenlos wirken darfst du nur einen Zauber mit Manawert unter {current.mv}.</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" style={{ borderTop: '1px solid var(--color-border)' }}>
          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {bottom > 0 ? `${bottom === 1 ? 'Eine Karte kommt' : `${bottom} Karten kommen in zufälliger Reihenfolge`} unter die Bibliothek.` : ''}
          </span>
          <div className="flex flex-wrap gap-2">
            {(hit || special) && (
              <button type="button" onClick={() => resolve({ picks: {} })} className="btn-secondary text-sm px-4 min-h-[44px]">
                {hit ? 'Nichts wirken, alle unter die Bibliothek' : 'Alle unter die Bibliothek'}
              </button>
            )}
            <button type="button" onClick={() => resolve({ cast, picks })} className="btn-primary text-sm px-5 min-h-[44px]">
              {special ? 'Auswahl übernehmen' : cast ? `${cast.name} kostenlos wirken` : 'Alle unter die Bibliothek'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
