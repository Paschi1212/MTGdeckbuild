import { useEffect, useRef, useState } from 'react'
import {
  QUICK, searchGifs, loadStickers, saveStickers, imageToSticker, MAX_STICKERS, reactionsMuted, setReactionsMuted
} from '../../lib/table/reactions'
import { randomId } from '../../lib/table/realtime'

const TABS = [
  { key: 'quick', label: 'Schnell' },
  { key: 'gif', label: 'GIF' },
  { key: 'sticker', label: 'Sticker' }
]

function QuickTab({ onSend }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {QUICK.map(quick => (
        <button key={quick.id} type="button" onClick={() => onSend({ kind: 'quick', id: quick.id })} className="btn-secondary text-sm min-h-[40px] px-2 text-left">
          {quick.text}
        </button>
      ))}
    </div>
  )
}

function GifTab({ onSend }) {
  const [query, setQuery] = useState('')
  const [gifs, setGifs] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      setLoading(true)
      searchGifs(query.trim())
        .then(list => { if (!cancelled) { setGifs(list); setError(null) } })
        .catch(err => { if (!cancelled) setError(err) })
        .finally(() => { if (!cancelled) setLoading(false) })
    }, query ? 400 : 0)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [query])

  if (error?.missingKey) {
    return (
      <p className="text-sm m-0 leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>
        Die GIF-Suche ist noch nicht eingerichtet: Es fehlt ein GIPHY-Schlüssel auf dem Server.
        Schnellreaktionen und eigene Sticker gehen trotzdem.
      </p>
    )
  }
  return (
    <div>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="GIFs suchen, z. B. „nein“ oder „Applaus“"
        autoFocus
        className="w-full text-sm px-3 min-h-[40px] mb-2 text-fg"
        style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
      />
      {error && <p className="text-sm m-0 mb-2" style={{ color: 'var(--r)' }}>{error.message}</p>}
      <div className="grid grid-cols-3 gap-1 max-h-[260px] overflow-y-auto" aria-busy={loading}>
        {(gifs || []).map(gif => (
          <button key={gif.id} type="button" onClick={() => onSend({ kind: 'gif', url: gif.url, title: gif.title })} title={gif.title} className="block aspect-square overflow-hidden" style={{ background: 'var(--color-bg)', borderRadius: 4 }}>
            <img src={gif.preview} alt={gif.title} loading="lazy" className="w-full h-full object-cover block" />
          </button>
        ))}
        {gifs && !gifs.length && !loading && <p className="col-span-3 text-sm m-0 py-4 text-center" style={{ color: 'var(--color-text-muted)' }}>Nichts gefunden.</p>}
        {!gifs && loading && <p className="col-span-3 text-sm m-0 py-4 text-center" style={{ color: 'var(--color-text-muted)' }}>Lädt …</p>}
      </div>
      <p className="text-[10px] m-0 mt-1.5 text-right" style={{ color: 'var(--color-text-muted)' }}>Powered by GIPHY</p>
    </div>
  )
}

function StickerTab({ onSend }) {
  const [stickers, setStickers] = useState(loadStickers)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef(null)

  const add = async (file) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const url = await imageToSticker(file)
      const next = [{ id: randomId(8), url }, ...stickers].slice(0, MAX_STICKERS)
      if (!saveStickers(next)) throw new Error('Der Speicher dieses Browsers ist voll.')
      setStickers(next)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }
  const remove = (id) => {
    const next = stickers.filter(s => s.id !== id)
    saveStickers(next)
    setStickers(next)
    if (!next.length) setEditing(false)
  }

  return (
    <div>
      {stickers.length ? (
        <div className="grid grid-cols-4 gap-1.5 mb-2">
          {stickers.map(sticker => (
            <div key={sticker.id} className="relative">
              <button type="button" onClick={() => (editing ? remove(sticker.id) : onSend({ kind: 'sticker', url: sticker.url }))} className="block w-full aspect-square p-1" style={{ background: 'var(--color-bg)', borderRadius: 6, outline: editing ? '1px dashed var(--r)' : 'none' }} title={editing ? 'Sticker löschen' : 'Senden'}>
                <img src={sticker.url} alt="" className="w-full h-full object-contain block" />
              </button>
              {editing && <span aria-hidden className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center text-xs font-bold pointer-events-none" style={{ background: 'var(--r)', color: '#fff', borderRadius: '50%' }}>×</span>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm m-0 mb-2 leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>
          Noch keine Sticker. Lade ein Bild hoch – es wird auf 256 px verkleinert und mit deinem Konto gespeichert.
        </p>
      )}
      {error && <p className="text-sm m-0 mb-2" style={{ color: 'var(--r)' }}>{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy || stickers.length >= MAX_STICKERS} className="btn-secondary text-sm min-h-[36px] px-3 flex-1">
          {busy ? 'Verkleinere …' : stickers.length >= MAX_STICKERS ? `Höchstens ${MAX_STICKERS} Sticker` : 'Bild hochladen'}
        </button>
        {stickers.length > 0 && (
          <button type="button" onClick={() => setEditing(v => !v)} aria-pressed={editing} className="text-xs underline px-1" style={{ color: editing ? 'var(--r)' : 'var(--color-text-muted)' }}>
            {editing ? 'Fertig' : 'Löschen …'}
          </button>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => add(e.target.files?.[0])} />
    </div>
  )
}

/**
 * "Reaktion" in the turn bar: a quick phrase, a GIF or an own sticker for everyone at the table.
 * `onSend(reaction)`; `onMutedChange(muted)` when the others' reactions are hidden or shown again.
 */
export default function ReactionPicker({ onSend, onMutedChange }) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('quick')
  const [muted, setMuted] = useState(reactionsMuted)
  const rootRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [open])

  const send = (reaction) => { onSend(reaction); setOpen(false) }
  const toggleMuted = (value) => { setMuted(value); setReactionsMuted(value); onMutedChange?.(value) }

  return (
    <div ref={rootRef} className="relative">
      <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-haspopup="dialog" className="btn-secondary text-sm px-3 min-h-[40px]" title="Eine Reaktion an alle am Tisch">
        Reaktion
      </button>
      {open && (
        <div role="dialog" aria-label="Reaktion senden" className="table-pop absolute right-0 top-full mt-2 z-[97] max-xl:fixed max-xl:left-auto max-xl:right-2 max-xl:top-auto max-xl:bottom-2 w-[320px] max-w-[calc(100vw-24px)] p-3" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)' }}>
          <div role="tablist" className="flex gap-1 mb-3">
            {TABS.map(t => (
              <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className="text-sm font-semibold px-3 min-h-[34px] flex-1" style={{ borderRadius: 'var(--radius-sm)', background: tab === t.key ? 'var(--color-bg)' : 'transparent', color: tab === t.key ? 'var(--color-text)' : 'var(--color-text-muted)', border: `1px solid ${tab === t.key ? 'var(--color-border)' : 'transparent'}` }}>
                {t.label}
              </button>
            ))}
          </div>
          {tab === 'quick' && <QuickTab onSend={send} />}
          {tab === 'gif' && <GifTab onSend={send} />}
          {tab === 'sticker' && <StickerTab onSend={send} />}
          <label className="flex items-center gap-2 text-xs mt-3 pt-2 cursor-pointer" style={{ borderTop: '1px solid var(--color-border)', color: 'var(--color-text-muted)' }}>
            <input type="checkbox" checked={muted} onChange={(e) => toggleMuted(e.target.checked)} />
            Reaktionen der anderen auf diesem Gerät ausblenden
          </label>
        </div>
      )}
    </div>
  )
}
