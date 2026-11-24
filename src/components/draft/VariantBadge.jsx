// The tag on a special print (Borderless, Showcase, Extended Art, Full-Art) — and a foil-like
// one for a serialized card, the jackpot of a draft. Sits on the art's top right corner, below
// the title bar, so name and mana cost stay readable.
export default function VariantBadge({ card, small = false }) {
  if (!card?.v) return null
  const serial = card.serial
  return (
    <span
      className={`absolute ${small ? 'right-1 text-[9px]' : 'right-1.5 text-[10px]'} font-bold px-1.5 py-px whitespace-nowrap pointer-events-none`}
      style={{
        top: '13%',
        borderRadius: 3,
        ...(serial
          ? { background: 'linear-gradient(110deg, #f6d365, #fda085 30%, #a18cd1 60%, #84fab0)', color: '#1d1f24', boxShadow: '0 0 0 1px rgba(0,0,0,0.35)' }
          : { background: 'rgba(29,31,36,0.85)', color: '#f2ede2' })
      }}
    >
      {card.v}
    </span>
  )
}
