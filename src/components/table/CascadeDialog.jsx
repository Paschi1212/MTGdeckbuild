import { TableCard } from './TableCard'

// Cascade (702.85): the cards exiled from the top of the library, the hit marked in gold. The
// player casts it for free or not; the rest goes to the bottom in a random order. The exiled
// cards lie face up in exile meanwhile, so the others see them too.
// Stays open until decided — also after a reload (board.cascade).
export default function CascadeDialog({ board, playerName, onResolve, onHover }) {
  const current = board?.cascade
  if (!current) return null
  const exiled = current.iids.map(iid => board.exile.find(card => card.iid === iid)).filter(Boolean)
  const hit = exiled.find(card => card.iid === current.hit) || null
  const rest = exiled.length - (hit ? 1 : 0)
  const unknownMv = hit && typeof hit.mv !== 'number'
  const twoFaced = hit && (hit.back?.image || hit.name.includes(' // '))

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" style={{ background: 'rgba(8,8,10,0.85)' }}>
      <div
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
        </div>

        <div className="overflow-y-auto p-4">
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))' }}>
            {exiled.map(card => {
              const isHit = card === hit
              return (
                <div key={card.iid} className="flex flex-col items-center gap-1.5 p-1.5 text-xs font-semibold" style={{ border: `2px solid ${isHit ? 'var(--gold)' : 'transparent'}`, borderRadius: 'var(--radius-sm)', color: isHit ? 'var(--gold)' : 'var(--color-text-muted)' }}>
                  <TableCard card={card} width={112} onHover={onHover} dim={!isHit} />
                  <span className="tabular-nums">
                    {isHit ? 'Treffer' : /\bLand\b/.test(card.type || '') ? 'Land' : typeof card.mv === 'number' ? `Manawert ${card.mv}` : 'übersprungen'}
                    {isHit && typeof card.mv === 'number' ? ` · Manawert ${card.mv}` : ''}
                  </span>
                </div>
              )
            })}
          </div>
          {!hit && <p className="text-sm mt-3" style={{ color: 'var(--color-text-secondary)' }}>Keine passende Karte in der Bibliothek.</p>}
          {unknownMv && <p className="text-sm mt-3" style={{ color: 'var(--gold)' }}>Der Manawert von {hit.name} ist unbekannt – prüfe selbst, ob er unter {current.mv} liegt.</p>}
          {twoFaced && <p className="text-xs mt-3" style={{ color: 'var(--color-text-muted)' }}>Doppelseitig oder geteilt: kostenlos wirken darfst du nur einen Zauber mit Manawert unter {current.mv}.</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" style={{ borderTop: '1px solid var(--color-border)' }}>
          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {rest > 0 ? `${rest === 1 ? 'Die übrige Karte kommt' : `Die übrigen ${rest} Karten kommen in zufälliger Reihenfolge`} unter die Bibliothek.` : ''}
          </span>
          <div className="flex flex-wrap gap-2">
            {hit ? (
              <>
                <button type="button" onClick={() => onResolve(false)} className="btn-secondary text-sm px-4 min-h-[44px]">Nicht wirken</button>
                <button type="button" onClick={() => onResolve(true)} className="btn-primary text-sm px-5 min-h-[44px]">{hit.name} kostenlos wirken</button>
              </>
            ) : (
              <button type="button" onClick={() => onResolve(false)} className="btn-primary text-sm px-5 min-h-[44px]">Alle unter die Bibliothek</button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
