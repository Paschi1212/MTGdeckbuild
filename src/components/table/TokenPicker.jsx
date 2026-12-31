import { useEffect, useRef, useState } from 'react'
import { useDialog } from '../../hooks/useDialog'
import { commonTokens, searchTokens } from '../../lib/table/tokens'

// "Spielmarke erschaffen": the usual tokens as pictures right away, every token Scryfall knows by
// its German or English name (lib/table/tokens.js), or a token of your own without a picture.

export default function TokenPicker({ onCreate, onClose }) {
  const [term, setTerm] = useState('')
  const [results, setResults] = useState([])
  const [state, setState] = useState('loading') // idle | loading | error
  const [error, setError] = useState('')
  const [chosen, setChosen] = useState(null)
  const [count, setCount] = useState(1)
  const [own, setOwn] = useState({ name: '', pt: '' })
  const requestRef = useRef(0)

  // Nothing typed: the usual ones. Typing searches after a short pause (Scryfall asks for few,
  // spaced requests).
  const typed = term.trim().length >= 2
  useEffect(() => {
    const request = ++requestRef.current
    const load = (promise) => promise
      .then(found => { if (request === requestRef.current) { setResults(found); setState('idle') } })
      .catch(err => { if (request === requestRef.current) { setResults([]); setError(err.message); setState('error') } })
    setChosen(null)
    setState('loading')
    if (!typed) { load(commonTokens()); return undefined }
    const timer = setTimeout(() => load(searchTokens(term)), 450)
    return () => clearTimeout(timer)
  }, [term, typed])

  const box = useDialog(onClose)

  const create = ({ label, ...template }) => { onCreate(template, count); onClose() }

  return (
    <div className="fixed inset-0 z-[115] flex items-center justify-center p-3" style={{ background: 'rgba(8,8,10,0.85)' }} onClick={onClose}>
      <div
        ref={box}
        tabIndex={-1}
        aria-modal="true"
        className="w-full max-w-4xl max-h-[90vh] flex flex-col"
        style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Spielmarke erschaffen"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3" style={{ borderBottom: '1px solid var(--color-border)' }}>
          <h3 className="font-bold text-fg">Spielmarke erschaffen</h3>
          <button type="button" onClick={onClose} className="btn-secondary text-sm px-4 min-h-[40px]">Schließen</button>
        </div>

        <div className="px-4 pt-3 space-y-3">
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Alle Spielmarken durchsuchen, z. B. Schlange oder Snake"
            className="w-full text-fg rounded-xl p-2.5 text-sm min-h-[44px]"
            data-autofocus
            aria-label="Spielmarke suchen"
          />
        </div>

        <div className="overflow-y-auto px-4 py-3 flex-1 min-h-[min(420px,50vh)]">
          {state === 'loading' && !results.length && <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Lädt …</p>}
          {state === 'error' && <p className="text-sm" style={{ color: 'var(--r)' }}>{error}</p>}
          {state === 'idle' && results.length === 0 && (
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Keine Spielmarke mit diesem Namen gefunden. Versuch den englischen Namen oder leg unten eine eigene an.</p>
          )}
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' }}>
            {results.map(token => {
              const on = chosen?.id === token.id
              return (
                <button
                  key={token.id}
                  type="button"
                  onClick={() => setChosen(token)}
                  onDoubleClick={() => create(token)}
                  className="text-left"
                  title={`${token.typeLine}${token.text ? `\n${token.text}` : ''}`}
                  aria-pressed={on}
                >
                  <img src={token.image} alt={token.name} className="w-full block" style={{ borderRadius: 6, outline: on ? '3px solid var(--gold)' : 'none', outlineOffset: 2 }} loading="lazy" />
                  <span className="block text-xs mt-1 leading-tight" style={{ color: 'var(--color-text-secondary)' }}>{token.label}{token.pt ? ` ${token.pt}` : ''}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="px-4 py-3 flex flex-wrap items-center gap-3" style={{ borderTop: '1px solid var(--color-border)' }}>
          <label className="flex items-center gap-2 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            Anzahl
            <input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} className="w-20 text-fg rounded-xl p-2 text-sm min-h-[40px] tabular-nums" />
          </label>
          <button type="button" onClick={() => chosen && create(chosen)} disabled={!chosen} className="btn-primary text-sm px-5 min-h-[44px]">
            {chosen ? `${count}× ${chosen.label} erschaffen` : 'Spielmarke wählen'}
          </button>
          <details className="basis-full">
            <summary className="cursor-pointer text-xs" style={{ color: 'var(--color-text-muted)' }}>Eigene Spielmarke ohne Bild</summary>
            <form
              className="flex flex-wrap gap-2 mt-2"
              onSubmit={(e) => { e.preventDefault(); if (own.name.trim()) create({ name: own.name.trim(), image: null, pt: own.pt.trim() || null }) }}
            >
              <input value={own.name} onChange={(e) => setOwn(prev => ({ ...prev, name: e.target.value }))} placeholder="Name, z. B. Drache" className="flex-1 min-w-[160px] text-fg rounded-xl p-2 text-sm min-h-[40px]" aria-label="Name der Spielmarke" />
              <input value={own.pt} onChange={(e) => setOwn(prev => ({ ...prev, pt: e.target.value }))} placeholder="4/4" className="w-24 text-fg rounded-xl p-2 text-sm min-h-[40px]" aria-label="Stärke/Widerstand" />
              <button type="submit" disabled={!own.name.trim()} className="btn-secondary text-sm px-4 min-h-[40px]">Erschaffen</button>
            </form>
          </details>
        </div>
      </div>
    </div>
  )
}
