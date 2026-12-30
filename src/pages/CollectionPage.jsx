import { useState, useEffect, useId, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { loadCollection } from '../lib/collection'
import { loadSecondaryCollections } from '../lib/secondaryCollections'
import { loadCardData } from '../lib/cardData'
import { canBeCommander } from '../lib/cardType'
import CardImage from '../components/CardImage'
import Icon from '../components/Icon'
import { COLORS, COLOR_NAMES, StoneButton } from '../components/LandStone'
import { useDialog } from '../hooks/useDialog'
import { useMoreOnScroll } from '../hooks/useMoreOnScroll'
import { formatCards, formatEuro, formatNumber } from '../lib/format'

const TYPE_OPTIONS = [
  ['Creature', 'Kreaturen'], ['Land', 'Länder'], ['Instant', 'Spontanzauber'], ['Sorcery', 'Hexereien'],
  ['Artifact', 'Artefakte'], ['Enchantment', 'Verzauberungen'], ['Planeswalker', 'Planeswalker'], ['Battle', 'Schlachten']
]
const NO_FILTERS = { text: '', colors: [], type: '', availability: 'all', reserved: false, commanders: false, binder: '', minQuantity: '', minPrice: '', maxPrice: '', minCmc: '', maxCmc: '' }

/** The filters in use as short labels, each with what to reset when it is taken off. */
function activeFilters(f) {
  const range = (min, max, unit) => (min && max ? `${min} bis ${max}${unit}` : min ? `ab ${min}${unit}` : `bis ${max}${unit}`)
  return [
    f.colors.length && { label: `Nur ${f.colors.map(color => (color === 'C' ? 'Farblos' : COLOR_NAMES[color])).join(', ')}`, reset: { colors: [] } },
    f.type && { label: TYPE_OPTIONS.find(([type]) => type === f.type)[1], reset: { type: '' } },
    f.availability !== 'all' && { label: f.availability === 'free' ? 'In keinem Deck' : 'In einem Deck', reset: { availability: 'all' } },
    f.binder && { label: f.binder, reset: { binder: '' } },
    f.text.trim() && { label: `Text: ${f.text.trim()}`, reset: { text: '' } },
    f.commanders && { label: 'Mögliche Commander', reset: { commanders: false } },
    f.reserved && { label: 'Reserved List', reset: { reserved: false } },
    (f.minCmc || f.maxCmc) && { label: `Manawert ${range(f.minCmc, f.maxCmc, '')}`, reset: { minCmc: '', maxCmc: '' } },
    (f.minPrice || f.maxPrice) && { label: `Preis ${range(f.minPrice, f.maxPrice, ' €')}`, reset: { minPrice: '', maxPrice: '' } },
    f.minQuantity && { label: `Mindestens ${f.minQuantity} Stück`, reset: { minQuantity: '' } }
  ].filter(Boolean)
}

const PRICE_SORTS = {
  none: { label: 'Wie in ManaBox', fn: null },
  priceAsc: { label: 'Günstigste zuerst', fn: (a, b) => a.purchasePrice - b.purchasePrice },
  priceDesc: { label: 'Teuerste zuerst', fn: (a, b) => b.purchasePrice - a.purchasePrice },
  nameAsc: { label: 'Name', fn: (a, b) => a.name.localeCompare(b.name) }
}

// Where every copy of a card lies — ordner by ordner, decks apart — and how many are still free
// (not built into a deck). Matched by front-face name, like everywhere else in the app.
function cardCopies(collection, name) {
  const key = String(name || '').split('//')[0].trim().toLowerCase()
  const places = new Map()
  for (const card of collection?.cards || []) {
    if (String(card.name || '').split('//')[0].trim().toLowerCase() !== key) continue
    const inDeck = card.binderType === 'deck'
    const label = card.binderName || 'ohne Ordner'
    const id = `${inDeck ? 'deck' : 'binder'}:${label}`
    const entry = places.get(id) || { label, inDeck, quantity: 0 }
    entry.quantity += card.quantity || 0
    places.set(id, entry)
  }
  const list = [...places.values()].sort((a, b) => (a.inDeck - b.inDeck) || b.quantity - a.quantity || a.label.localeCompare(b.label))
  const total = list.reduce((sum, p) => sum + p.quantity, 0)
  const inDecks = list.filter(p => p.inDeck).reduce((sum, p) => sum + p.quantity, 0)
  return { list, total, inDecks, free: total - inDecks }
}

function CardModal({ card, resolved, copies, onClose, onPrev, onNext }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowLeft') onPrev()
      if (e.key === 'ArrowRight') onNext()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onPrev, onNext])
  const box = useDialog(onClose)

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.75)' }}
      onClick={onClose}
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label={card.name}
      tabIndex={-1}
    >
      <button
        onClick={(e) => { e.stopPropagation(); onPrev() }}
        className="card-turn left-4"
        aria-label="Vorherige Karte"
      >
        <Icon name="arrow" size={22} className="rotate-180" />
      </button>

      <div
        className="overflow-y-auto max-w-sm w-full max-h-full"
        style={{ backgroundColor: 'var(--surface-solid)', border: '1px solid var(--border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-black/20">
          {resolved?.image ? (
            <CardImage name={card.name} src={resolved.image} className="w-full h-auto" />
          ) : (
            <div className="aspect-[5/7] flex items-center justify-center text-cmd-muted">Kein Bild gefunden</div>
          )}
        </div>
        <div className="p-4">
          <div className="font-bold text-fg text-lg mb-1">{card.name}</div>
          <div className="text-sm text-cmd-muted mb-1">{resolved?.typeLine || card.rarity}</div>
          {resolved?.reserved && (
            <div className="text-xs font-semibold mb-1" style={{ color: 'var(--gold)' }}>Reserved List – wird nie nachgedruckt</div>
          )}
          <div className="flex justify-between items-center mt-2">
            <span className="text-sm text-cmd-muted">Anzahl: {card.quantity}</span>
            <span className="font-semibold" style={{ color: 'var(--g)' }}>{formatEuro(card.purchasePrice)}</span>
          </div>
          {copies && (
            <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
              <div className="text-sm font-semibold text-fg">
                {copies.free > 0
                  ? <span style={{ color: 'var(--g)' }}>{copies.free} von {copies.total} frei</span>
                  : <span style={{ color: 'var(--r)' }}>Kein Exemplar frei</span>}
                {copies.inDecks > 0 && <span className="font-normal text-cmd-muted"> · {copies.inDecks} in Decks verbaut</span>}
              </div>
              <ul className="mt-1.5 space-y-1 text-sm">
                {copies.list.map(place => (
                  <li key={`${place.inDeck}:${place.label}`} className="flex justify-between gap-3">
                    <span className="min-w-0 text-fg-2">
                      {place.inDeck ? 'Deck ' : 'Ordner '}<span className="font-medium text-fg">{place.label}</span>
                      {place.label === card.binderName && <span className="text-xs text-cmd-muted"> · diese Karte</span>}
                    </span>
                    <span className="tabular-nums flex-shrink-0" style={{ color: place.inDeck ? 'var(--color-text-muted)' : 'var(--color-text)' }}>
                      {place.quantity}×{place.inDeck ? ' verbaut' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex gap-2 mt-4 sm:hidden">
            <button onClick={onPrev} className="btn-secondary flex-1 text-sm">Vorherige</button>
            <button onClick={onNext} className="btn-secondary flex-1 text-sm">Nächste</button>
          </div>
          <button data-autofocus onClick={onClose} className="btn-secondary w-full mt-2 text-sm">Schließen</button>
        </div>
      </div>

      <button
        onClick={(e) => { e.stopPropagation(); onNext() }}
        className="card-turn right-4"
        aria-label="Nächste Karte"
      >
        <Icon name="arrow" size={22} />
      </button>
    </div>
  )
}

export default function CollectionPage() {
  const navigate = useNavigate()
  const location = useLocation()

  const [myCollection] = useState(loadCollection)
  const [secondaryCollections] = useState(loadSecondaryCollections)
  // 'mine' or a friend collection's id — same search/filter UI works unchanged for either,
  // since both are the same parseCollectionCsv() shape. Never merged, purely a view switch.
  const [source, setSource] = useState('mine')
  const collection = source === 'mine' ? myCollection : secondaryCollections.find(c => c.id === source) || myCollection

  // A card picked in the menu's search arrives here as the filter — also when already on this page.
  const [search, setSearch] = useState(location.state?.search || '')
  useEffect(() => { if (location.state?.search) setSearch(location.state.search) }, [location.key, location.state])
  // All filters in one place; text: rules text (Scryfall's English oracle text), e.g. "proliferate".
  const [filters, setFilters] = useState(NO_FILTERS)
  const change = (part) => setFilters(previous => ({ ...previous, ...part }))
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filterPanel = useId()
  const [imageMap, setImageMap] = useState({ byId: {}, byName: {} })
  const [loadingImages, setLoadingImages] = useState(true)
  // Cards whose image/price didn't come back (Scryfall rate limit) — retried automatically
  // once after Scryfall's 60 s lockout, and on demand.
  const [missingImages, setMissingImages] = useState({ ids: [], names: [] })
  const [retryToken, setRetryToken] = useState(0)
  const [sortBy, setSortBy] = useState('none')
  const [modalIndex, setModalIndex] = useState(null)

  // Built from whatever binders/decks actually exist in this collection — not hardcoded, so
  // it works for any ManaBox export, not just folder names like "Nr 2"/"Nr 3" this app
  // happened to be tested with.
  const binderOptions = useMemo(() => {
    if (!collection?.cards) return []
    const typeByName = new Map()
    for (const c of collection.cards) {
      if (c.binderName && !typeByName.has(c.binderName)) typeByName.set(c.binderName, c.binderType)
    }
    return [...typeByName.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [collection])

  useEffect(() => {
    if (!collection?.cards?.length) {
      setLoadingImages(false)
      return
    }

    const ids = collection.cards.map(c => c.scryfallId).filter(Boolean)
    // A card with no Scryfall ID (blank in the CSV, or an export whose "Scryfall ID" column
    // was named/cased differently — e.g. a different ManaBox app version/locale, observed
    // live: both of a friend's uploaded collections had none) is looked up by name instead.
    const namesWithoutId = collection.cards.filter(c => !c.scryfallId).map(c => c.name)

    let cancelled = false
    setLoadingImages(true)
    loadCardData({
      ids,
      names: namesWithoutId,
      isCancelled: () => cancelled,
      onUpdate: ({ byId, byName }) => {
        // The by-name lookup returns colorIdentity, not colors (the by-ID field this page's
        // color filter reads) — close enough a stand-in for cards only resolvable by name.
        const byNameWithColors = Object.fromEntries(
          Object.entries(byName).map(([name, entry]) => [name, { ...entry, colors: entry.colors ?? entry.colorIdentity }])
        )
        setImageMap({ byId, byName: byNameWithColors })
      }
    })
      .then(missing => { if (!cancelled) setMissingImages(missing) })
      .finally(() => { if (!cancelled) setLoadingImages(false) })

    return () => { cancelled = true }
  }, [collection, retryToken])

  const missingCount = missingImages.ids.length + missingImages.names.length

  // One automatic retry after Scryfall's lockout has passed.
  const [autoRetried, setAutoRetried] = useState(false)
  useEffect(() => {
    if (loadingImages || missingCount === 0 || autoRetried) return
    const timer = setTimeout(() => { setAutoRetried(true); setRetryToken(t => t + 1) }, 65000)
    return () => clearTimeout(timer)
  }, [loadingImages, missingCount, autoRetried])

  // Prefer the by-ID match (exact printing) and fall back to by-name (any printing) — a card
  // with no Scryfall ID in the CSV only ever has a by-name entry to find.
  const resolveCard = (card) => imageMap.byId[card.scryfallId] ?? imageMap.byName[card.name]

  const toggleColor = (color) => change({ colors: filters.colors.includes(color) ? filters.colors.filter(other => other !== color) : [...filters.colors, color] })

  const reservedCount = useMemo(
    () => new Set((collection?.cards || []).filter(c => resolveCard(c)?.reserved).map(c => c.name)).size,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [collection, imageMap]
  )

  const commanderCount = useMemo(
    () => new Set((collection?.cards || []).filter(c => canBeCommander(resolveCard(c))).map(c => c.name)).size,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [collection, imageMap]
  )

  const visibleCards = useMemo(() => {
    if (!collection?.cards) return []
    const { text: textSearch, colors: selectedColors, type: selectedType, availability, reserved: reservedOnly, commanders: commandersOnly, binder: selectedBinder, minQuantity, minPrice, maxPrice, minCmc, maxCmc } = filters

    let result = collection.cards

    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter(c => c.name.toLowerCase().includes(q))
    }

    // Every word must appear somewhere in the rules text ("draw card" finds "draw a card");
    // a phrase in quotes must appear exactly.
    if (textSearch.trim()) {
      const terms = [...textSearch.toLowerCase().matchAll(/"([^"]+)"|(\S+)/g)].map(m => m[1] || m[2])
      result = result.filter(c => {
        const text = String(resolveCard(c)?.oracleText || '').toLowerCase()
        return text && terms.every(term => text.includes(term))
      })
    }

    if (selectedColors.length > 0) {
      result = result.filter(c => {
        // Subset match, not overlap: a card must not contain any color OUTSIDE the
        // selection (picking Blue+White was showing Red/White cards too, since they
        // do contain White — just not exclusively).
        const cardColorList = (resolveCard(c)?.colors || '').split(' ').filter(Boolean)
        if (cardColorList.length === 0) return selectedColors.includes('C')
        return cardColorList.every(cc => selectedColors.includes(cc))
      })
    }

    if (selectedType) {
      result = result.filter(c => resolveCard(c)?.typeLine?.includes(selectedType))
    }

    if (reservedOnly) result = result.filter(c => resolveCard(c)?.reserved)
    if (commandersOnly) result = result.filter(c => canBeCommander(resolveCard(c)))

    if (availability === 'free') {
      result = result.filter(c => c.binderType !== 'deck')
    } else if (availability === 'built') {
      result = result.filter(c => c.binderType === 'deck')
    }

    if (selectedBinder) {
      result = result.filter(c => c.binderName === selectedBinder)
    }

    if (minQuantity) {
      result = result.filter(c => c.quantity >= Number(minQuantity))
    }

    if (minPrice) {
      result = result.filter(c => c.purchasePrice >= Number(minPrice))
    }

    if (maxPrice) {
      result = result.filter(c => c.purchasePrice <= Number(maxPrice))
    }

    if (minCmc) {
      result = result.filter(c => (resolveCard(c)?.cmc ?? 0) >= Number(minCmc))
    }

    if (maxCmc) {
      result = result.filter(c => (resolveCard(c)?.cmc ?? 0) <= Number(maxCmc))
    }

    const sortFn = PRICE_SORTS[sortBy]?.fn
    if (sortFn) {
      result = [...result].sort(sortFn)
    }

    return result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collection, search, filters, sortBy, imageMap])
  const { shown, more } = useMoreOnScroll(visibleCards)

  if (!collection) {
    return (
      <div className="page empty max-w-3xl mx-auto">
        <h1>Deine Sammlung ist noch leer</h1>
        <p>Lies deine Karten aus ManaBox ein, dann findest du hier jede davon wieder und siehst, in welchem Ordner oder Deck sie steckt.</p>
        <button type="button" onClick={() => navigate('/upload')} className="btn-primary">Sammlung hochladen</button>
      </div>
    )
  }

  const active = activeFilters(filters)
  const copies = visibleCards.reduce((sum, card) => sum + (card.quantity || 1), 0)
  const everything = !search.trim() && !active.length
  const number = (key, label, props = {}) => (
    <input type="number" min="0" className="text-input" aria-label={label} placeholder={key.startsWith('min') ? 'von' : 'bis'} value={filters[key]} onChange={(event) => change({ [key]: event.target.value })} {...props} />
  )

  return (
    <div className="page">
      <h1>{source === 'mine' ? 'Deine Sammlung' : `Sammlung von ${collection.label}`}</h1>

      <div className="find-bar">
        <label className="field">
          <Icon name="search" size={18} />
          <span className="sr-only">Karte suchen</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Kartenname" autoComplete="off" />
        </label>
        <button type="button" className="btn-secondary" aria-expanded={filtersOpen} aria-controls={filterPanel} onClick={() => setFiltersOpen(open => !open)}>
          <Icon name="filter" size={18} />Filter{active.length > 0 ? ` (${active.length})` : ''}
        </button>
        <label className="find-sort">
          <span>Reihenfolge</span>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            {Object.entries(PRICE_SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {secondaryCollections.length > 0 && (
          <label className="find-sort">
            <span>Sammlung</span>
            <select value={source} onChange={(event) => { setSource(event.target.value); change({ binder: '' }) }}>
              <option value="mine">Meine</option>
              {secondaryCollections.map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </select>
          </label>
        )}
      </div>

      <div id={filterPanel} className="filters" hidden={!filtersOpen}>
        <div className="filter is-wide" role="group" aria-label="Farben">
          <h2>Farben</h2>
          <div className="stones">
            {COLORS.map(color => <StoneButton key={color} color={color} pressed={filters.colors.includes(color)} onClick={() => toggleColor(color)} />)}
            <button type="button" className="toggle" aria-pressed={filters.colors.includes('C')} onClick={() => toggleColor('C')}>Farblos</button>
          </div>
        </div>
        <label className="filter"><h2>Kartentyp</h2>
          <select value={filters.type} onChange={(event) => change({ type: event.target.value })}>
            <option value="">Alle</option>
            {TYPE_OPTIONS.map(([type, label]) => <option key={type} value={type}>{label}</option>)}
          </select>
        </label>
        <label className="filter"><h2>Verbaut</h2>
          <select value={filters.availability} onChange={(event) => change({ availability: event.target.value })}>
            <option value="all">Egal</option>
            <option value="free">In keinem Deck</option>
            <option value="built">In einem Deck</option>
          </select>
        </label>
        <label className="filter"><h2>Ordner oder Deck</h2>
          <select value={filters.binder} onChange={(event) => change({ binder: event.target.value })}>
            <option value="">Alle</option>
            {[['deck', 'Decks'], ['binder', 'Ordner']].map(([kind, label]) => {
              const entries = binderOptions.filter(([, type]) => (type === 'deck') === (kind === 'deck'))
              return entries.length > 0 && <optgroup key={kind} label={label}>{entries.map(([name]) => <option key={name} value={name}>{name}</option>)}</optgroup>
            })}
          </select>
        </label>
        <label className="filter is-wide"><h2>Englischer Kartentext</h2>
          <input type="text" className="text-input" placeholder='z. B. proliferate oder "draw a card"' value={filters.text} onChange={(event) => change({ text: event.target.value })} />
          {filters.text.trim() && loadingImages && <p>Die Kartentexte laden noch, es werden mehr Treffer.</p>}
        </label>
        <div className="filter" role="group" aria-label="Manawert"><h2>Manawert</h2><div className="range">{number('minCmc', 'Manawert von')}{number('maxCmc', 'Manawert bis')}</div></div>
        <div className="filter" role="group" aria-label="Preis in Euro"><h2>Preis in Euro</h2><div className="range">{number('minPrice', 'Preis von', { step: 0.5 })}{number('maxPrice', 'Preis bis', { step: 0.5 })}</div></div>
        <label className="filter"><h2>Stückzahl ab</h2>{number('minQuantity', 'Mindestens so viele Exemplare', { min: 1, placeholder: '1' })}</label>
        <div className="filter is-wide">
          <h2>Nur bestimmte Karten</h2>
          <div className="toggles">
            <button type="button" className="toggle" aria-pressed={filters.commanders} onClick={() => change({ commanders: !filters.commanders })} title="Legendäre Kreaturen und andere Karten, die ein Deck anführen dürfen">
              Mögliche Commander{commanderCount > 0 && <span>{formatNumber(commanderCount)}</span>}
            </button>
            <button type="button" className="toggle" aria-pressed={filters.reserved} onClick={() => change({ reserved: !filters.reserved })} title="Diese Karten druckt Wizards nie wieder nach">
              Reserved List{reservedCount > 0 && <span>{formatNumber(reservedCount)}</span>}
            </button>
          </div>
        </div>
      </div>

      <div className="found" aria-live="polite">
        <p>{everything ? `${formatCards(collection.totalCards)}` : `${formatCards(copies)} gefunden`}</p>
        {active.map(entry => (
          <button key={entry.label} type="button" className="chip" onClick={() => change(entry.reset)} aria-label={`Filter „${entry.label}“ entfernen`}>{entry.label}<Icon name="close" size={14} /></button>
        ))}
        {active.length > 1 && <button type="button" className="text-link" onClick={() => setFilters(NO_FILTERS)}>Alle entfernen</button>}
      </div>

      {!loadingImages && missingCount > 0 && (
        <p className="found-note">
          Für {formatCards(missingCount)} {missingCount === 1 ? 'fehlt' : 'fehlen'} noch Bild und Text, Scryfall hat gebremst.{!autoRetried && ' Neuer Versuch in etwa einer Minute.'}{' '}
          <button type="button" onClick={() => setRetryToken(t => t + 1)} className="text-link">Jetzt laden</button>
        </p>
      )}

      {visibleCards.length === 0 ? (
        <div className="empty">
          <p>{loadingImages && active.length ? 'Noch kein Treffer, die Kartendaten laden noch.' : `Keine Karte passt${search.trim() ? ` zu „${search.trim()}“` : ''}${active.length ? ' mit diesen Filtern' : ''}.`}</p>
          <button type="button" className="btn-secondary" onClick={() => { setSearch(''); setFilters(NO_FILTERS) }}>Alle Karten zeigen</button>
        </div>
      ) : (
        <ul className="card-grid">
          {visibleCards.slice(0, shown).map((card, index) => {
            const resolved = resolveCard(card)
            const inDeck = card.binderType === 'deck'
            return (
              <li key={`${card.scryfallId || card.name}-${index}`}>
                <button type="button" className="deck-card" onClick={() => setModalIndex(index)} aria-label={`${card.quantity > 1 ? `${card.quantity} ` : ''}${card.name}${inDeck ? `, im Deck ${card.binderName}` : ''}`}>
                  {resolved?.image ? <CardImage name={card.name} src={resolved.image} alt="" loading="lazy" /> : <span>{card.name}</span>}
                  {card.quantity > 1 && <strong>{card.quantity}×</strong>}
                </button>
                <p>{formatEuro(card.purchasePrice)}{inDeck && <span title={card.binderName}>{card.binderName}</span>}</p>
              </li>
            )
          })}
        </ul>
      )}
      <div ref={more} />

      {modalIndex !== null && visibleCards[modalIndex] && (
        <CardModal
          card={visibleCards[modalIndex]}
          resolved={resolveCard(visibleCards[modalIndex])}
          copies={cardCopies(collection, visibleCards[modalIndex].name)}
          onClose={() => setModalIndex(null)}
          onPrev={() => setModalIndex(i => (i - 1 + visibleCards.length) % visibleCards.length)}
          onNext={() => setModalIndex(i => (i + 1) % visibleCards.length)}
        />
      )}
    </div>
  )
}
