import { useEffect, useMemo, useRef, useState } from 'react'
import { parseDeckListText, parseDeckCsv, deckFromCsvRows, parseDekXml } from '../lib/deckListImport'
import { loadCollection, getAvailableQuantities } from '../lib/collection'
import { canBeCommander } from '../lib/cardType'
import CommanderSearchInput from './CommanderSearchInput'
import { formatNumber } from '../lib/format'

const SOURCES = [['file', 'Datei'], ['text', 'Text'], ['link', 'Link']]
const NAME_CHUNK = 150

const fieldStyle = { background: 'var(--color-bg)', border: '1px solid var(--color-border)', color: 'var(--color-text)', borderRadius: 'var(--radius-sm)' }
const tabStyle = (on) => ({
  background: on ? 'var(--color-accent)' : 'var(--color-surface)',
  color: on ? 'var(--color-bg)' : 'var(--color-text)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-sm)'
})

// Card details by name from Scryfall (through our function), in chunks.
async function lookUp(names) {
  const found = {}
  for (let i = 0; i < names.length; i += NAME_CHUNK) {
    const response = await fetch('/.netlify/functions/get-card-price', { method: 'POST', body: JSON.stringify({ names: names.slice(i, i + NAME_CHUNK) }) })
    if (response.ok) Object.assign(found, await response.json())
  }
  // Keyed by the real card name; matched case-insensitively against what the list says.
  const byLower = {}
  for (const entry of Object.values(found)) if (entry?.name) byLower[entry.name.toLowerCase()] = entry
  for (const [key, entry] of Object.entries(found)) if (entry) byLower[key.toLowerCase()] = entry
  return byLower
}

/**
 * Bring a deck in: a file (Archidekt/Moxfield/ManaBox CSV or text export, MTGO .dek), pasted
 * text, or an Archidekt link. A preview shows what was understood — commander, card count,
 * unknown names, what's in the collection — before it is saved as a draft.
 */
export default function DeckImportDialog({ onClose, onImport }) {
  const [source, setSource] = useState('file')
  const [text, setText] = useState('')
  const [link, setLink] = useState('')
  const [csv, setCsv] = useState(null) // { rows, binders } of an uploaded CSV
  const [binder, setBinder] = useState('')
  const [parsed, setParsed] = useState(null) // { commander, cards, name }
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [info, setInfo] = useState(null) // card details by lower-case name
  const [deckName, setDeckName] = useState('')
  const [commander, setCommander] = useState('')
  const [commanderInput, setCommanderInput] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef(null)
  const [collection] = useState(loadCollection)

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const accept = (result, fallbackName = '') => {
    if (!result?.cards?.length && !result?.commander) {
      setError('Keine Karten erkannt. Erwartet wird eine Liste wie „1 Sol Ring“ pro Zeile, eine CSV mit Spalte „Name“ oder eine .dek-Datei.')
      return
    }
    setError('')
    setParsed(result)
    setDeckName(result.name || fallbackName || result.commander || '')
    setCommander(result.commander || '')
  }

  const readFile = async (file) => {
    if (!file) return
    setFileName(file.name)
    setParsed(null)
    setInfo(null)
    const content = await file.text()
    const base = file.name.replace(/\.[^.]+$/, '')
    if (/\.csv$/i.test(file.name) || /^[^\n]*,[^\n]*\bname\b/i.test(content.split('\n')[0])) {
      const result = parseDeckCsv(content)
      if (result.error) { setError(result.error); return }
      // A ManaBox collection export holds many binders — one of them is the deck.
      if (result.binders.length > 1) {
        setCsv(result)
        setBinder('')
        setError('')
        return
      }
      setCsv(null)
      accept(deckFromCsvRows(result.rows), base)
    } else if (/\.dek$/i.test(file.name) || /<Cards\b/i.test(content)) {
      setCsv(null)
      accept(parseDekXml(content), base)
    } else {
      setCsv(null)
      accept(parseDeckListText(content), base)
    }
  }

  const chooseBinder = (name) => {
    setBinder(name)
    if (name) accept(deckFromCsvRows(csv.rows, name), name)
  }

  const loadLink = async () => {
    setBusy(true)
    setError('')
    setParsed(null)
    try {
      const response = await fetch(`/.netlify/functions/import-deck?url=${encodeURIComponent(link.trim())}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `Fehler ${response.status}`)
      accept(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Check the names against Scryfall once the list is understood.
  useEffect(() => {
    if (!parsed) return undefined
    let cancelled = false
    setInfo(null)
    const names = [...new Set([...parsed.cards.map(c => c.name), ...(parsed.side || []).map(c => c.name), ...String(parsed.commander || '').split(' + ').filter(Boolean)])]
    lookUp(names).then(found => { if (!cancelled) setInfo(found) }).catch(() => { if (!cancelled) setInfo({}) })
    return () => { cancelled = true }
  }, [parsed])

  const commanderNames = commander.split(' + ').map(n => n.trim().toLowerCase()).filter(Boolean)
  const deckCards = useMemo(() => (parsed?.cards || [])
    .filter(card => !commanderNames.includes(card.name.toLowerCase()))
    .map(card => ({ ...card, name: info?.[card.name.toLowerCase()]?.name || card.name })), [parsed, info, commander]) // eslint-disable-line react-hooks/exhaustive-deps

  const candidates = useMemo(() => (info ? (parsed?.cards || [])
    .map(card => info[card.name.toLowerCase()])
    .filter(entry => entry && canBeCommander(entry))
    .map(entry => entry.name) : []), [info, parsed])

  // No commander marked and exactly one possible one in the list: that's it.
  useEffect(() => {
    if (!commander && candidates.length === 1) setCommander(candidates[0])
  }, [candidates]) // eslint-disable-line react-hooks/exhaustive-deps

  const unknown = info ? deckCards.filter(card => !info[card.name.toLowerCase()]).map(card => card.name) : []
  const total = deckCards.reduce((sum, c) => sum + c.count, 0) + (commanderNames.length || 0)
  const available = useMemo(() => getAvailableQuantities(collection, binder || null), [collection, binder])
  const missing = deckCards.map(card => ({ ...card, missing: Math.max(0, card.count - (available.get(card.name)?.available || 0)) }))
  const ownedCount = missing.reduce((sum, c) => sum + (c.count - c.missing), 0)
  const missingCount = missing.reduce((sum, c) => sum + c.missing, 0)
  const buyTotal = info ? missing.reduce((sum, c) => sum + c.missing * (info[c.name.toLowerCase()]?.eur || 0), 0) : 0

  // Sideboard / maybeboard of the source — kept beside the deck, outside the 99.
  const sideCards = (parsed?.side || []).map(card => ({ ...card, name: info?.[card.name.toLowerCase()]?.name || card.name }))
  const sideCount = sideCards.reduce((sum, c) => sum + c.count, 0)

  const save = () => {
    const asDraftCard = (card, side) => ({
      name: card.name,
      count: card.count,
      price: info?.[card.name.toLowerCase()]?.eur || 0,
      ...(card.scryfallId ? { scryfallId: card.scryfallId } : {}),
      ...(side ? { side: true } : {})
    })
    onImport({
      name: deckName.trim() || commander || 'Importiertes Deck',
      commander: commander.trim(),
      cards: [...deckCards.map(card => asDraftCard(card, false)), ...sideCards.map(card => asDraftCard(card, true))]
    })
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-start sm:items-center justify-center p-0 sm:p-6 overflow-y-auto" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Deck importieren" className="w-full max-w-2xl p-5 sm:p-6" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="m-0 text-lg font-bold">Deck importieren</h2>
          <button type="button" onClick={onClose} className="btn-secondary text-sm px-3 py-1.5">Schließen</button>
        </div>

        <div className="flex gap-1.5 mb-4" role="tablist">
          {SOURCES.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={source === id} onClick={() => { setSource(id); setError('') }} className="flex-1 text-sm font-semibold min-h-[40px]" style={tabStyle(source === id)}>{label}</button>
          ))}
        </div>

        {source === 'file' && (
          <div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); readFile(e.dataTransfer.files?.[0]) }}
              className="w-full p-6 text-center"
              style={{ border: `2px dashed ${dragOver ? 'var(--color-accent)' : 'var(--color-border)'}`, borderRadius: 'var(--radius-md)', background: 'var(--color-bg)' }}
            >
              <span className="block font-semibold text-fg">{fileName || 'Datei wählen oder hierher ziehen'}</span>
              <span className="block text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                Archidekt-Export (.txt oder .csv), Moxfield-Export, ManaBox-CSV, MTG-Arena-Liste, MTGO .dek
              </span>
            </button>
            <input ref={fileRef} type="file" accept=".txt,.csv,.dek,.dec,text/plain,text/csv" className="hidden" onChange={(e) => { readFile(e.target.files?.[0]); e.target.value = '' }} />
            {csv && (
              <label className="block mt-3">
                <span className="text-sm block mb-1" style={{ color: 'var(--color-text-secondary)' }}>Die CSV enthält mehrere Ordner/Decks – welches importieren?</span>
                <select value={binder} onChange={(e) => chooseBinder(e.target.value)} className="w-full px-2.5 py-2 text-sm" style={fieldStyle}>
                  <option value="">Bitte wählen …</option>
                  {csv.binders.map(name => <option key={name} value={name}>{name} ({csv.rows.filter(r => r.binder === name).reduce((s, r) => s + r.count, 0)} Karten)</option>)}
                </select>
              </label>
            )}
          </div>
        )}

        {source === 'text' && (
          <div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'1 Isshin, Two Heavens as One *CMDR*\n1 Sol Ring\n4x Island\n…'}
              className="w-full p-3 text-sm font-mono h-44 resize-y"
              style={fieldStyle}
            />
            <p className="text-xs mt-1 mb-2" style={{ color: 'var(--color-text-muted)' }}>
              Formate von Archidekt, Moxfield, MTG Arena, EDHREC, MTGGoldfish oder von Hand. Commander per „Commander“-Abschnitt, *CMDR* oder [Commander] – oder unten wählen.
            </p>
            <button type="button" onClick={() => { setFileName(''); setCsv(null); accept(parseDeckListText(text)) }} disabled={!text.trim()} className="btn-secondary text-sm px-4 min-h-[40px]">Liste lesen</button>
          </div>
        )}

        {source === 'link' && (
          <div>
            <div className="flex gap-2">
              <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://archidekt.com/decks/…" className="flex-1 min-w-0 px-3 py-2 text-sm" style={fieldStyle} />
              <button type="button" onClick={loadLink} disabled={!link.trim() || busy} className="btn-secondary text-sm px-4">{busy ? 'Lädt …' : 'Laden'}</button>
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
              Öffentliche Archidekt-Decks. Moxfield erlaubt keinen Abruf per Link – dort als Text oder CSV exportieren.
            </p>
          </div>
        )}

        {error && <p className="text-sm mt-3" style={{ color: 'var(--r)' }}>{error}</p>}

        {parsed && (
          <div className="mt-5 pt-5 space-y-4" style={{ borderTop: '1px solid var(--color-border)' }}>
            <label className="block">
              <span className="text-sm block mb-1" style={{ color: 'var(--color-text-secondary)' }}>Name</span>
              <input value={deckName} onChange={(e) => setDeckName(e.target.value)} className="w-full px-3 py-2 text-sm" style={fieldStyle} />
            </label>

            <div>
              <span className="text-sm block mb-1" style={{ color: 'var(--color-text-secondary)' }}>Commander</span>
              {commander ? (
                <p className="m-0 text-sm flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-fg">{commander}</span>
                  <button type="button" onClick={() => setCommander('')} className="text-xs underline underline-offset-2" style={{ color: 'var(--color-text-secondary)' }}>ändern</button>
                </p>
              ) : (
                <>
                  {candidates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {candidates.slice(0, 12).map(name => (
                        <button key={name} type="button" onClick={() => setCommander(name)} className="text-xs px-2.5 py-1.5" style={tabStyle(false)}>{name}</button>
                      ))}
                    </div>
                  )}
                  <CommanderSearchInput value={commanderInput} onChange={setCommanderInput} onSubmit={(name) => { setCommander(name); setCommanderInput('') }} placeholder={candidates.length ? 'oder anderen Commander suchen …' : 'Commander suchen …'} className="w-full text-fg rounded-xl p-2.5 text-sm" />
                </>
              )}
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm m-0">
              <div><dt className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Karten</dt><dd className="m-0 font-semibold tabular-nums" style={{ color: total === 100 ? 'var(--g)' : 'var(--gold)' }}>{total}/100</dd></div>
              <div><dt className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Hast du frei</dt><dd className="m-0 font-semibold tabular-nums text-fg">{collection ? ownedCount : '–'}</dd></div>
              <div><dt className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Fehlen</dt><dd className="m-0 font-semibold tabular-nums" style={{ color: missingCount ? 'var(--r)' : 'var(--g)' }}>{collection ? missingCount : '–'}</dd></div>
              <div><dt className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Zukauf ca.</dt><dd className="m-0 font-semibold tabular-nums text-fg">{info ? `${formatNumber(Math.round(buyTotal))} €` : '…'}</dd></div>
            </dl>

            {sideCount > 0 && (
              <p className="text-sm m-0" style={{ color: 'var(--color-text-secondary)' }}>
                Sideboard/Maybeboard: {sideCount} {sideCount === 1 ? 'Karte' : 'Karten'} – kommen ins Sideboard des Entwurfs, nicht in die 100.
              </p>
            )}
            {!info && <p className="text-xs m-0" style={{ color: 'var(--color-text-muted)' }}>Prüfe die Kartennamen bei Scryfall …</p>}
            {unknown.length > 0 && (
              <p className="text-sm m-0" style={{ color: 'var(--r)' }}>
                Nicht gefunden ({unknown.length}): {unknown.slice(0, 12).join(', ')}{unknown.length > 12 ? ' …' : ''} – kommen trotzdem mit, im Editor korrigierbar.
              </p>
            )}

            <button type="button" onClick={save} disabled={!deckCards.length} className="btn-primary w-full min-h-[44px]">
              Als Entwurf speichern und im Editor öffnen
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
