import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from './Icon'
import CommanderSearchResultsModal from './CommanderSearchResultsModal'
import { loadCollection } from '../lib/collection'
import { loadDraftDecks } from '../lib/draftDecks'
import { listDecks, deckLink } from '../lib/deckOverview'
import { formatCards } from '../lib/format'

const EACH = 5

// One field for everything a player looks for from any page: one of the own decks, a card in the
// collection, or a commander to start a new deck with (all of Magic, asked from the server).
export default function GlobalSearch() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [own, setOwn] = useState(null) // read on first use: parsing a big collection takes a moment
  const [commanders, setCommanders] = useState([])
  const [status, setStatus] = useState('idle') // idle | loading | ready | error
  const [active, setActive] = useState(0)
  const [pictures, setPictures] = useState(null)
  const box = useRef(null)
  const input = useRef(null)
  const text = query.trim()
  const needle = text.toLowerCase()

  const start = () => {
    const collection = loadCollection()
    const copies = new Map()
    for (const card of collection?.cards || []) copies.set(card.name, (copies.get(card.name) || 0) + card.quantity)
    setOwn({ decks: listDecks(collection, loadDraftDecks()), cards: [...copies] })
    setOpen(true)
  }
  const close = () => { setOpen(false); setQuery('') }

  useEffect(() => {
    setActive(0)
    if (text.length < 2) { setCommanders([]); setStatus('idle'); return undefined }
    let cancelled = false
    setStatus('loading')
    const timer = setTimeout(() => {
      fetch(`/.netlify/functions/get-commander-autocomplete?q=${encodeURIComponent(text)}`)
        .then(response => (response.ok ? response.json() : Promise.reject(new Error(response.status))))
        .then(data => { if (!cancelled) { setCommanders(data.commanders || []); setStatus('ready') } })
        .catch(() => { if (!cancelled) { setCommanders([]); setStatus('error') } })
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [text])

  const startWith = (commander) => {
    sessionStorage.setItem('selectedCommander', commander)
    setPictures(null)
    close()
    navigate('/strategy', { state: { commander } })
  }

  const groups = useMemo(() => {
    if (needle.length < 2 || !own) return []
    const startsFirst = (a, b) => (b.toLowerCase().startsWith(needle) - a.toLowerCase().startsWith(needle)) || a.localeCompare(b)
    const decks = own.decks
      .filter(deck => `${deck.name} ${deck.commander}`.toLowerCase().includes(needle))
      .slice(0, EACH)
      .map(deck => ({
        id: deck.key,
        label: deck.name,
        note: deck.kind === 'draft' ? 'Entwurf' : deck.commander && deck.commander !== deck.name ? deck.commander : 'Deck',
        go: () => { const { to, state } = deckLink(deck); close(); navigate(to, { state }) }
      }))
    const cards = own.cards
      .filter(([name]) => name.toLowerCase().includes(needle))
      .sort((a, b) => startsFirst(a[0], b[0]))
      .slice(0, EACH)
      .map(([name, count]) => ({ id: `card:${name}`, label: name, note: formatCards(count), go: () => { close(); navigate('/collection', { state: { search: name } }) } }))
    const leaders = commanders.slice(0, EACH).map(card => ({ id: `commander:${card.name}`, label: card.name, note: 'Neues Deck', go: () => startWith(card.name) }))
    if (commanders.length > 1) leaders.push({ id: 'pictures', label: `${commanders.length} Commander mit Bildern ansehen`, go: () => setPictures({ query: text, results: commanders }) })
    return [
      { label: 'Deine Decks', items: decks },
      { label: 'In deiner Sammlung', items: cards },
      { label: 'Commander', items: leaders }
    ].filter(group => group.items.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needle, own, commanders])

  const items = groups.flatMap(group => group.items)
  const showList = open && needle.length >= 2

  const onKeyDown = (event) => {
    if (event.key === 'Escape') { close(); input.current?.blur(); return }
    if (!items.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setActive(index => (index + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length)
    }
    if (event.key === 'Enter') { event.preventDefault(); items[active]?.go() }
  }

  return (
    <div
      ref={box}
      className={`search ${open ? 'is-open' : ''}`}
      onBlur={(event) => { if (!box.current.contains(event.relatedTarget) && !pictures) setOpen(false) }}
    >
      <button
        type="button"
        className="tool search-toggle"
        aria-label="Suchen"
        title="Suchen"
        aria-expanded={open}
        onClick={() => { if (open) close(); else { start(); requestAnimationFrame(() => input.current?.focus()) } }}
      >
        <Icon name={open ? 'close' : 'search'} />
      </button>
      <div className="search-drop">
        <label className="field">
          <Icon name="search" size={18} />
          <span className="sr-only">Karte, Deck oder Commander suchen</span>
          <input
            ref={input}
            type="search"
            role="combobox"
            aria-expanded={showList}
            aria-controls="search-results"
            aria-autocomplete="list"
            aria-activedescendant={showList && items[active] ? `search-${active}` : undefined}
            autoComplete="off"
            placeholder="Karte, Deck, Commander"
            value={query}
            onFocus={() => { if (!open) start() }}
            onChange={(event) => { if (!open) start(); setQuery(event.target.value) }}
            onKeyDown={onKeyDown}
          />
        </label>
        {showList && (
          <div id="search-results" role="listbox" aria-label="Treffer" className="menu search-results">
            {groups.map(group => (
              <div key={group.label} role="group" aria-label={group.label}>
                <p className="menu-title" aria-hidden="true">{group.label}</p>
                {group.items.map(item => {
                  const index = items.indexOf(item)
                  return (
                    <button
                      key={item.id}
                      id={`search-${index}`}
                      type="button"
                      role="option"
                      aria-selected={index === active}
                      tabIndex={-1}
                      className="menu-item"
                      onPointerMove={() => setActive(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={item.go}
                    >
                      <span className="menu-label">{item.label}</span>
                      {item.note && <span className="menu-note">{item.note}</span>}
                    </button>
                  )
                })}
              </div>
            ))}
            {status === 'loading' && <p className="menu-title">Suche Commander …</p>}
            {status === 'error' && <p className="menu-title">Die Commander-Suche antwortet gerade nicht.</p>}
            {status === 'ready' && items.length === 0 && <p className="menu-title">Nichts gefunden zu „{text}“.</p>}
          </div>
        )}
      </div>
      {pictures && (
        <CommanderSearchResultsModal
          query={pictures.query}
          results={pictures.results}
          onSelect={startWith}
          onClose={() => setPictures(null)}
        />
      )}
    </div>
  )
}
