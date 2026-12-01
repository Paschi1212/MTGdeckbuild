import { useEffect, useState } from 'react'
import { TableCard } from './TableCard'
import { openSpells } from '../../lib/table/game'

// Seconds to answer before the window passes by itself (unless you said you respond).
export const AUTO_PASS_SECONDS = 15

/**
 * Arena mode: a spell cast at the table opens a window for everyone else — "Antworten" (then
 * cast your answer: it goes on top of the stack) or "Passen". The spell is done when all others
 * passed. Shown bottom right: the open stack, newest on top; your own prompt big.
 * `me`: this player; `send(type, fields)`: an event as this player.
 */
export default function SpellStack({ state, ids, me, nameOf, send, onCountered, onHover }) {
  const open = openSpells(state, ids)
  const mine = open.filter(item => item.by !== me && !item.passed[me]).reverse() // newest first
  const prompt = mine[0]
  const [seenAt, setSeenAt] = useState({})
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!prompt) return undefined
    setSeenAt(prev => (prev[prompt.id] ? prev : { ...prev, [prompt.id]: Date.now() }))
    const timer = setInterval(() => setTick(t => t + 1), 500)
    return () => clearInterval(timer)
  }, [prompt?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const responding = prompt?.responding?.[me]
  const left = prompt && seenAt[prompt.id] ? Math.max(0, AUTO_PASS_SECONDS - Math.floor((Date.now() - seenAt[prompt.id]) / 1000)) : AUTO_PASS_SECONDS
  useEffect(() => {
    if (prompt && !responding && seenAt[prompt.id] && left === 0) send('pass', { castId: prompt.id })
  }, [left, prompt?.id, responding]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!open.length) return null
  const waitingFor = (item) => ids.filter(id => id !== item.by && !state.players[id]?.out && !item.passed[id])

  return (
    <div className="fixed z-[96] right-3 bottom-3 w-[300px] max-w-[calc(100vw-24px)] flex flex-col gap-2" aria-live="polite">
      {prompt && (
        <section className="p-3" style={{ background: 'var(--color-surface)', border: '2px solid var(--gold)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)' }} aria-label="Antworten?">
          <div className="flex gap-3">
            <TableCard card={{ ...prompt.card, tapped: false }} width={74} onHover={onHover} />
            <div className="min-w-0 text-sm">
              <p className="m-0 text-xs" style={{ color: 'var(--color-text-muted)' }}>{nameOf(prompt.by)} wirkt</p>
              <p className="m-0 font-bold text-fg leading-snug">{prompt.card.name}</p>
              <p className="m-0 mt-1 text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                {responding ? 'Du antwortest – spiel jetzt deine Karte aus. Fertig? Dann passen.' : `Antworten? Sonst passt du in ${left} s.`}
              </p>
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            {!responding && <button type="button" onClick={() => send('respond', { castId: prompt.id })} className="btn-secondary text-sm flex-1 min-h-[40px]">Antworten</button>}
            <button type="button" onClick={() => send('pass', { castId: prompt.id })} className="btn-primary text-sm flex-1 min-h-[40px]">Passen</button>
          </div>
        </section>
      )}
      <section className="p-2" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-md)' }} aria-label="Stapel">
        <h4 className="text-[11px] font-semibold mb-1 px-1" style={{ color: 'var(--color-text-muted)' }}>Stapel – oben wird zuerst aufgelöst</h4>
        <ul className="m-0 p-0 list-none space-y-1">
          {[...open].reverse().map(item => (
            <li key={item.id} className="flex items-center gap-2 text-xs px-1">
              <span className="font-semibold text-fg truncate flex-1" title={item.card.name}>{item.card.name}</span>
              <span className="whitespace-nowrap" style={{ color: 'var(--color-text-muted)' }}>
                {nameOf(item.by)} · wartet auf {waitingFor(item).map(id => `${nameOf(id)}${item.responding[id] ? ' (antwortet)' : ''}`).join(', ')}
              </span>
              {item.by === me && (
                <button type="button" onClick={() => onCountered(item)} className="underline whitespace-nowrap" style={{ color: 'var(--r)' }} title="Der Zauber wurde neutralisiert – die Karte kommt auf den Friedhof">neutralisiert</button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
