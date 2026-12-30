import { useState, useRef, useEffect } from 'react'
import Icon from './Icon'
import { readApiError } from '../lib/apiError'
import { aiFetch, isClaudeActive, getClaudeModelLabel, getBridgeTarget } from '../lib/aiMode'

const HISTORY_LIMIT = 10

// `floatingBottom` lifts the floating button/panel above a page's own bottom bar. With `open` and
// `onOpenChange` the page opens it from a button of its own, and there is no floating one.
export default function ChatWidget({ commander, cards, onAction, contextNote, embedded = false, collectionSampleNames, bulkBuild = false, onReply, autoSendMessage, autoSendBuildSpec, floatingBottom = 'calc(24px + var(--tabbar-h, 0px))', open: openFromPage, onOpenChange }) {
  const [ownOpen, setOwnOpen] = useState(embedded)
  const open = openFromPage ?? ownOpen
  const setOpen = onOpenChange || setOwnOpen
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  // With Claude a full deck build takes minutes. The field stays open meanwhile: a message
  // typed then waits here and goes out as soon as the answer is in.
  const [queued, setQueued] = useState(null)
  const [loadingSince, setLoadingSince] = useState(null)
  const [, setTick] = useState(0)
  const scrollRef = useRef(null)

  useEffect(() => {
    if (!loading) return undefined
    const timer = setInterval(() => setTick(t => t + 1), 1000)
    return () => clearInterval(timer)
  }, [loading])
  const waited = loadingSince ? Math.max(0, Math.floor((Date.now() - loadingSince) / 1000)) : 0
  const waitedLabel = `${Math.floor(waited / 60)}:${String(waited % 60).padStart(2, '0')}`

  useEffect(() => {
    if (!open) return
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, loading, open])

  // Lets a caller (e.g. the questionnaire handoff) start the conversation with a ready-made
  // first message instead of requiring the user to type it themselves.
  useEffect(() => {
    // With the questionnaire's structured answers the server builds directly from them.
    if (autoSendMessage) handleSend(autoSendMessage, autoSendBuildSpec)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSend = async (textOverride, buildSpec) => {
    const trimmed = (textOverride ?? input).trim()
    if (!trimmed) return
    if (loading) {
      // Still answering the last message — send this one right after.
      setQueued(trimmed)
      setInput('')
      return
    }

    const history = messages.slice(-HISTORY_LIMIT).map(m => ({ role: m.role, text: m.text }))
    setMessages(prev => [...prev, { role: 'user', text: trimmed }])
    setInput('')
    setLoading(true)
    setLoadingSince(Date.now())
    setError(null)

    try {
      const response = await aiFetch('/.netlify/functions/chat-assistant', {
        method: 'POST',
        body: JSON.stringify({ commander, cards, message: trimmed, history, enableActions: !!onAction, contextNote, collectionSampleNames, bulkBuild, ...(buildSpec ? { buildSpec } : {}) })
      })

      if (response.ok) {
        const data = await response.json()
        if (data.actions?.length) {
          const landActions = data.actions.filter(a => a.isLand === true)
          console.log(
            `[ChatWidget] received ${data.actions.length} actions — land actions: ${landActions.length}, land quantity sum: ${landActions.reduce((s, a) => s + (a.quantity || 1), 0)}, total quantity sum: ${data.actions.reduce((s, a) => s + (a.quantity || 1), 0)}`,
            data.actions
          )
        }
        setMessages(prev => [...prev, { role: 'assistant', text: data.reply }])
        if (onAction && data.actions?.length) {
          data.actions.forEach(onAction)
        }
        if (onReply && data.reply) {
          onReply(data.reply)
        }
      } else {
        setError(await readApiError(response))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // The answer is in: now the waiting message goes out.
  useEffect(() => {
    if (loading || !queued) return
    const next = queued
    setQueued(null)
    handleSend(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, queued])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  if (!open && onOpenChange) return null
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed right-6 z-[90] w-14 h-14 rounded-full flex items-center justify-center text-2xl shadow-lg transition hover:-translate-y-1"
        style={{ bottom: floatingBottom, backgroundColor: 'var(--color-accent)', color: 'var(--color-bg)', boxShadow: 'var(--shadow-lg)' }}
        title="Schnellhilfe öffnen"
        aria-label="Schnellhilfe öffnen"
      >
        <Icon name="chat" size={26} />
      </button>
    )
  }

  return (
    <div
      className={embedded ? 'flex flex-col rounded-2xl overflow-hidden' : 'fixed right-3 sm:right-6 z-[90] flex flex-col rounded-2xl overflow-hidden'}
      style={embedded
        ? {
          width: '100%',
          height: 560,
          backgroundColor: 'var(--surface-solid)',
          border: '1px solid var(--border)'
        }
        : {
          bottom: floatingBottom,
          width: 360,
          maxWidth: '90vw',
          height: 500,
          maxHeight: '70vh',
          backgroundColor: 'var(--surface-solid)',
          border: '1px solid var(--border)',
          boxShadow: '0 24px 48px -16px rgba(0,0,0,0.6)'
        }}
    >
      <div
        className="flex items-center justify-between px-4 py-3 flex-shrink-0"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <div className="font-bold text-fg text-sm">
          {embedded ? 'Deck bauen' : 'Schnellhilfe'}
        </div>
        {!embedded && (
          <button type="button" onClick={() => setOpen(false)} className="tool -my-2 -mr-3" aria-label="Schnellhilfe schließen"><Icon name="close" size={18} /></button>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.length === 0 && (
          <p className="text-xs text-cmd-muted leading-relaxed">
            {commander
              ? onAction
                ? `Frag mich zu deinem Deck mit ${commander} — z.B. "Was fehlt noch?" oder sag direkt "Füge Sol Ring hinzu"/"Entferne X" und ich ändere das Deck für dich.`
                : `Frag mich zu deinem Deck mit ${commander} — z.B. "Was fehlt noch?" oder "Womit kann ich Karte X ersetzen?"`
              : 'Frag mich alles rund um Commander-Deckbau — sobald ein Deck offen ist, kenne ich auch den Kontext.'}
          </p>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className="rounded-xl px-3 py-2 text-sm leading-snug max-w-[85%] whitespace-pre-wrap"
              style={m.role === 'user'
                ? { backgroundColor: 'var(--color-accent-light)', color: 'var(--color-text)' }
                : { backgroundColor: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
            >
              {m.text}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="rounded-xl px-3 py-2 text-sm text-cmd-muted" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
              {bulkBuild ? '…baut Kartenladung auf, kann etwas dauern' : '…denkt nach'}
              {isClaudeActive() && ` (Claude ${getClaudeModelLabel()} prüft Karten, bis zu einigen Minuten)`}
              {isClaudeActive() && (
                <span className="block text-xs mt-0.5">
                  Läuft auf {getBridgeTarget() === 'remote' ? 'deinem PC' : 'diesem PC'} · <span className="tabular-nums">{waitedLabel}</span> · du kannst schon weiterschreiben
                </span>
              )}
            </div>
          </div>
        )}

        {queued && (
          <div className="flex justify-end">
            <div className="rounded-xl px-3 py-2 text-sm leading-snug max-w-[85%] whitespace-pre-wrap" style={{ border: '1px dashed var(--u)', color: 'var(--text)' }}>
              {queued}
              <span className="block text-xs mt-1 text-cmd-muted">
                Wird gesendet, sobald die Antwort da ist ·{' '}
                <button type="button" onClick={() => { setInput(queued); setQueued(null) }} className="underline">bearbeiten</button>
              </span>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl px-3 py-2 text-xs" style={{ backgroundColor: 'rgba(239,106,99,0.1)', border: '1px solid rgba(239,106,99,0.35)', color: 'var(--r)' }}>
            {error}
          </div>
        )}
      </div>

      <div className="flex gap-2 p-3 flex-shrink-0" style={{ borderTop: '1px solid var(--border)' }}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={loading ? 'Schon weiterschreiben – geht nach der Antwort raus…' : 'Frage stellen…'}
          className="flex-1 text-fg rounded-xl px-3 py-2 text-sm"
          style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--border)' }}
        />
        <button
          onClick={() => handleSend()}
          disabled={!input.trim() || Boolean(loading && queued)}
          className="btn-primary px-4 text-sm"
          title={loading ? 'Wird nach der laufenden Antwort gesendet' : 'Senden'}
          aria-label="Senden"
        >
          <Icon name={loading ? 'clock' : 'arrow'} size={18} />
        </button>
      </div>
    </div>
  )
}
