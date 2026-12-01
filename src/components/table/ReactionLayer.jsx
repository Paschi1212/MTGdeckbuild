import { useEffect, useLayoutEffect, useState } from 'react'

// Where a reaction shows: centred near the top of the sender's board, inside the window. If the
// board isn't on screen (scrolled away, zoom open), at the top of the window under the bar.
function placeFor(playerId) {
  const board = document.querySelector(`[data-seat-board="${CSS.escape(playerId)}"]`)
  const rect = board?.getBoundingClientRect()
  const visible = rect && rect.bottom > 80 && rect.top < window.innerHeight - 80
  const x = visible ? rect.left + rect.width / 2 : window.innerWidth / 2
  const y = visible ? Math.max(rect.top + 24, 72) : 96
  return { x: Math.min(Math.max(x, 130), window.innerWidth - 130), y: Math.min(y, window.innerHeight - 220) }
}

function Bubble({ reaction, name }) {
  const [place, setPlace] = useState(() => placeFor(reaction.by))
  useLayoutEffect(() => {
    const update = () => setPlace(placeFor(reaction.by))
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [reaction.by])

  return (
    <div className="reaction-pop fixed pointer-events-none" style={{ left: place.x, top: place.y, transform: 'translateX(-50%)', zIndex: 95 }}>
      {reaction.kind === 'quick' ? (
        <div className="px-4 py-2.5 text-center" style={{ background: 'var(--color-surface)', border: '2px solid var(--gold)', borderRadius: 14, boxShadow: 'var(--shadow-lg)', maxWidth: 240 }}>
          <span className="block text-[11px] font-semibold" style={{ color: 'var(--color-text-muted)' }}>{name}</span>
          <span className="block text-base font-bold text-fg leading-snug">{reaction.text}</span>
        </div>
      ) : (
        <figure className="m-0 flex flex-col items-center">
          <img
            src={reaction.url}
            alt={reaction.title || (reaction.kind === 'sticker' ? 'Sticker' : 'GIF')}
            className="block"
            style={{
              maxWidth: reaction.kind === 'sticker' ? 160 : 240,
              maxHeight: reaction.kind === 'sticker' ? 160 : 180,
              borderRadius: reaction.kind === 'gif' ? 10 : 0,
              boxShadow: reaction.kind === 'gif' ? 'var(--shadow-lg)' : 'none',
              filter: reaction.kind === 'sticker' ? 'drop-shadow(0 4px 10px rgba(0,0,0,.35))' : 'none'
            }}
          />
          <figcaption className="mt-1 px-2 py-0.5 text-[11px] font-semibold" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 999, color: 'var(--color-text-secondary)' }}>{name}</figcaption>
        </figure>
      )}
    </div>
  )
}

/** The reactions on screen: each over its sender's board for a few seconds (aria-live for screen readers). */
export default function ReactionLayer({ reactions, nameOf }) {
  const [announce, setAnnounce] = useState('')
  const latest = reactions[reactions.length - 1]
  useEffect(() => {
    if (latest) setAnnounce(`${nameOf(latest.by)}: ${latest.kind === 'quick' ? latest.text : latest.kind === 'gif' ? `GIF ${latest.title || ''}` : 'Sticker'}`)
  }, [latest?.key]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {reactions.map(reaction => <Bubble key={reaction.key} reaction={reaction} name={nameOf(reaction.by)} />)}
      <span className="sr-only" aria-live="polite">{announce}</span>
    </>
  )
}
