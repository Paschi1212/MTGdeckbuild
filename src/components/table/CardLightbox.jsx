import { useEffect, useState } from 'react'
import { counterLabel } from '../../lib/table/board'
import CardImage from '../CardImage'

// One card big enough to read every word — from the card menu ("Groß anzeigen") or a right-click
// on someone else's card. Click anywhere or Esc closes it. Double-faced cards: "Andere Seite
// ansehen" shows the face that's down (only here — the card on the table stays as it is).
export default function CardLightbox({ card, onClose }) {
  const [otherSide, setOtherSide] = useState(false)
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const hasBack = Boolean(card.back?.image)
  const face = otherSide && hasBack ? { name: card.back.name, image: card.back.image, rotated: card.back.rotated } : card
  const counters = Object.entries(card.counters || {}).filter(([, value]) => value)
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={face.name}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center gap-3 p-4 cursor-zoom-out"
      style={{ background: 'rgba(8,8,10,0.88)' }}
      onClick={onClose}
      onContextMenu={(event) => { event.preventDefault(); onClose() }}
    >
      {face.image ? (
        <CardImage
          name={card.token ? null : face.name}
          src={face.image}
          large
          className="block max-w-[92vw] w-auto"
          style={{ height: 'min(80vh, 700px)', borderRadius: 18, boxShadow: '0 12px 40px rgba(0,0,0,0.6)', transform: face.rotated ? 'rotate(180deg)' : 'none' }}
        />
      ) : (
        <div className="flex items-center justify-center text-center px-6" style={{ width: 'min(80vw, 360px)', aspectRatio: '5 / 7', background: '#1d1f24', color: '#fff', borderRadius: 18 }}>
          <span className="text-lg font-semibold">{face.name}</span>
        </div>
      )}
      <div className="text-sm text-center" style={{ color: 'rgba(255,255,255,0.85)' }}>
        <span className="font-semibold">{face.name}</span>
        {otherSide && ' · andere Seite'}
        {card.token && ' · Spielmarke'}
        {card.tapped && ' · getappt'}
        {counters.length > 0 && <> · {counters.map(([key, value]) => `${value}× ${counterLabel(key)}`).join(', ')}</>}
        {hasBack && (
          <button
            type="button"
            onClick={(event) => { event.stopPropagation(); setOtherSide(v => !v) }}
            className="block mx-auto mt-2 px-4 min-h-[40px] text-sm font-semibold cursor-pointer"
            style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', border: '1px solid rgba(255,255,255,0.35)', borderRadius: 8 }}
          >
            {otherSide ? 'Zurück zur Seite auf dem Tisch' : 'Andere Seite ansehen'}
          </button>
        )}
        <span className="block text-xs mt-1" style={{ color: 'rgba(255,255,255,0.55)' }}>Klicken oder Esc zum Schließen</span>
      </div>
    </div>
  )
}
