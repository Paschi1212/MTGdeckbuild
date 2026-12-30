// The five colours as polished stones with a sign of their land: wheat, waves, dead tree, peak,
// fir. Our own signs — the official mana symbols stay with Wizards of the Coast.
export const COLORS = ['W', 'U', 'B', 'R', 'G']
export const COLOR_NAMES = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün' }

const SIGNS = {
  W: 'M12 21V7M12 7c-2-1.5-2-3.5 0-5 2 1.5 2 3.5 0 5M12 12c-3 .3-4.7-1.2-4.8-4 2.9-.2 4.6 1.2 4.8 4M12 12c3 .3 4.7-1.2 4.8-4-2.9-.2-4.6 1.2-4.8 4M12 17c-3 .3-4.7-1.2-4.8-4 2.9-.2 4.6 1.2 4.8 4M12 17c3 .3 4.7-1.2 4.8-4-2.9-.2-4.6 1.2-4.8 4',
  U: 'M3 9c3-4 6-4 9 0s6 4 9 0M3 16c3-4 6-4 9 0s6 4 9 0',
  B: 'M12 21v-9M12 14 6 8V4M8.5 10.5H4.5M12 12l5-5V3M15 9h4.5M12 12V6',
  R: 'M2.5 19 9 6l4 7.5 2.5-4L21.5 19zM7 10l2 2 1.8-2',
  G: 'M12 2.5 7.5 9H10l-4.5 6H9l-3 3.5h12L15 15h3.5L14 9h2.5zM12 18.5V22'
}

const Sign = ({ color }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[color]} /></svg>

export function LandStone({ color }) {
  return <span className="stone" style={{ '--c': `var(--land-${color})` }}><Sign color={color} /></span>
}

export function StoneButton({ color, pressed, ...props }) {
  return (
    <button type="button" className="stone" style={{ '--c': `var(--land-${color})` }} aria-pressed={pressed} aria-label={COLOR_NAMES[color]} title={COLOR_NAMES[color]} {...props}>
      <Sign color={color} />
    </button>
  )
}

/** A colour identity ("WBR"). `slots`: always five places, so the colours of a list line up. */
export function Stones({ colors, slots = false }) {
  const present = COLORS.filter(color => (colors || '').includes(color))
  const label = colors == null ? 'Farben unbekannt' : present.length ? `Farben: ${present.map(color => COLOR_NAMES[color]).join(', ')}` : 'Farblos'
  return (
    <span className="stones" role="img" aria-label={label} title={colors == null ? undefined : label}>
      {(slots ? COLORS : present).map(color => (present.includes(color)
        ? <LandStone key={color} color={color} />
        : <span key={color} className="stone-slot" />))}
    </span>
  )
}
