import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../Icon'
import { Stones } from '../LandStone'
import { artCrop } from '../../lib/table/decks'
import { DECK_SIZE, analysisLink, colorParts, deckLink, deckState, leaderLabel } from '../../lib/deckOverview'
import { lights } from '../../lib/scenery'
import { useCardInfo } from '../../hooks/useCardInfo'

const OUTER = 'M3 325V130C3 74 57 34 117 4c60 30 114 70 114 126v195z'
const INNER = 'M13 315V132C13 82 62 44 117 17c55 27 104 65 104 115v183z'

// The commander's art in a pointed-arch window; it shifts a little against the pointer.
function ArchWindow({ art, link, label }) {
  const id = useId()
  const box = useRef(null)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const move = (event) => {
      if (event.pointerType === 'touch') return
      box.current?.style.setProperty('--px', `${(0.5 - event.clientX / window.innerWidth) * 12}px`)
      box.current?.style.setProperty('--py', `${(0.5 - event.clientY / window.innerHeight) * 8}px`)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])
  return (
    <Link ref={box} className="arch" to={link.to} state={link.state} aria-label={label}>
      <svg viewBox="0 0 234 328" aria-hidden="true">
        <defs>
          <clipPath id={`${id}a`}><path d={INNER} /></clipPath>
          <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#f0d596" /><stop offset=".5" stopColor="#b98a42" /><stop offset="1" stopColor="#7d5a28" />
          </linearGradient>
        </defs>
        <path d={OUTER} className="arch-ground" />
        <g clipPath={`url(#${id}a)`}>
          {art
            ? <image href={art} x="-90" y="8" width="420" height="312" preserveAspectRatio="xMidYMid slice" />
            : <path className="arch-empty" d="M117 120l26 40-26 40-26-40zM117 60v44M117 216v70" />}
        </g>
        <path className="arch-rim" d={OUTER} fill="none" stroke={`url(#${id}b)`} strokeWidth="2.5" />
        <path d={INNER} fill="none" stroke={`url(#${id}b)`} />
        <path d="m117-3 5 7-5 7-5-7zM3 318l5 7-5 7-5-7zM231 318l5 7-5 7-5-7z" fill="#dcb469" />
      </svg>
    </Link>
  )
}

const HEIGHTS = [3, 1, 4, 2, 5, 2, 3] // sleeves never line up perfectly

// The deck seen from the side: one strip per card, by colour; free places stay open.
function CardEdges({ parts, size, ready }) {
  const [shown, setShown] = useState(null)
  const missing = Math.max(0, DECK_SIZE - size)
  const all = missing ? [...parts, { id: 'free', label: missing === 1 ? 'Platz frei' : 'Plätze frei', count: missing }] : parts
  let n = 0
  return (
    <div className="edges-block">
      <div
        className={`edges ${shown ? 'is-sorted' : ''}`}
        role="img"
        aria-label={`${size} von ${DECK_SIZE} Karten${ready ? `: ${all.map(part => `${part.count} ${part.label}`).join(', ')}` : ''}`}
      >
        {all.flatMap(part => Array.from({ length: part.count }, (_, i) => (
          <span
            key={`${part.id}${i}`}
            className={`${part.id === 'free' ? 'is-free' : ''} ${shown === part.id ? 'is-shown' : ''}`}
            style={{ '--c': `var(--land-${part.id})`, '--h': HEIGHTS[(n++ * 5) % 7] }}
          />
        )))}
      </div>
      <ul className="edges-legend">
        {ready
          ? all.map(part => (
            <li key={part.id} className={part.id === 'free' ? 'is-free' : ''} style={{ '--c': `var(--land-${part.id})` }} onPointerEnter={() => setShown(part.id)} onPointerLeave={() => setShown(null)}>
              {part.count} {part.label}
            </li>
          ))
          : <li className="is-free">Lese die Farben von {size} Karten …</li>}
      </ul>
    </div>
  )
}

/** The deck the player worked on last: what it is, how far it is, and on with it. */
export default function CurrentDeck({ deck, leader, colors }) {
  const { infoOf, ready } = useCardInfo(deck.cards)
  const known = ready || deck.cards.every(card => infoOf(card))
  const parts = useMemo(() => colorParts(deck.cards, infoOf), [deck, infoOf])
  const state = deckState(deck)
  const open = deckLink(deck)
  const edit = deckLink(deck, { edit: true })
  const analyse = analysisLink(deck)
  return (
    <section className="current" aria-labelledby="current-name">
      <ArchWindow art={artCrop(leader?.image)} link={open} label={`${deck.name} öffnen`} />
      <div className="current-body">
        <div className="current-title">
          <h1 id="current-name" className={deck.name.length > 22 ? 'is-long' : undefined}>{deck.name}</h1>
          <p className="current-who">
            {colors != null && <Stones colors={colors} />}
            <span>{leaderLabel(deck)}</span>
            <span className={state.open ? 'is-open' : ''}>{state.text}</span>
          </p>
        </div>
        {deck.size > 0 && <CardEdges parts={parts} size={deck.size} ready={known} />}
        <div className="acts">
          <Link className="btn-primary" to={edit.to} state={edit.state} {...lights(colors || '')}>
            Weiterbauen<Icon name="arrow" size={18} />
          </Link>
          {deck.size > 0 && <Link className="btn-secondary" to={analyse.to} state={analyse.state}>Deck analysieren</Link>}
        </div>
      </div>
    </section>
  )
}
