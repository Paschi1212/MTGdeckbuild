import { useEffect, useId, useRef } from 'react'
import { Link } from 'react-router-dom'

const OUTER = 'M3 325V130C3 74 57 34 117 4c60 30 114 70 114 126v195z'
const INNER = 'M13 315V132C13 82 62 44 117 17c55 27 104 65 104 115v183z'

/**
 * The commander's art in a pointed-arch window; it shifts a little against the pointer.
 * Leads somewhere (`link`: router { to, state }) or does something (`onClick`).
 */
export default function ArchWindow({ art, link, onClick, label }) {
  const Frame = link ? Link : 'button'
  const target = link ? { to: link.to, state: link.state } : { type: 'button', onClick, disabled: !onClick }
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
    <Frame ref={box} className="arch" {...target} aria-label={label}>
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
    </Frame>
  )
}
