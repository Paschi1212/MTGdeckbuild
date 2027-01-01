// Card language ("Kartensprache" under Einstellungen): English (the default) or German. Only the
// pictures (and the printed German name) change — card names inside the app stay English, so
// deck lists, EDHREC, imports and the game table keep working, and everyone at a table sees
// their own choice.
//
// German pictures are looked up when a card is shown (CardImage → useLocalizedCard): names wait a
// moment, then go to /.netlify/functions/german-cards together; answers are kept in this
// browser (IndexedDB, 30 days). No German print → the English picture stays.

import { useEffect, useState } from 'react'

const LANG_KEY = 'mtg_card_language'
const EVENT = 'mtg-card-language'
export const CARD_LANGUAGES = [
  { id: 'en', label: 'Englisch', hint: 'Die Originalkarten, wie Scryfall sie zeigt.' },
  { id: 'de', label: 'Deutsch', hint: 'Deutsche Drucke, wo es sie gibt – sonst bleibt die Karte englisch.' }
]

export function getCardLanguage() {
  try { return localStorage.getItem(LANG_KEY) === 'de' ? 'de' : 'en' } catch { return 'en' }
}
export function setCardLanguage(lang) {
  try { localStorage.setItem(LANG_KEY, lang === 'de' ? 'de' : 'en') } catch {}
  window.dispatchEvent(new Event(EVENT))
}
export function useCardLanguage() {
  const [lang, setLang] = useState(getCardLanguage)
  useEffect(() => {
    const update = () => setLang(getCardLanguage())
    window.addEventListener(EVENT, update)
    window.addEventListener('storage', update)
    return () => { window.removeEventListener(EVENT, update); window.removeEventListener('storage', update) }
  }, [])
  return lang
}

// ── Lookups ──
const DB_NAME = 'mtg-card-de'
const STORE = 'cards'
const TTL_MS = 30 * 24 * 60 * 60 * 1000
const BATCH_WAIT_MS = 120
const MAX_BATCH = 120

const known = new Map() // lower-case name → { image, printedName, printedText } | null
const waiting = new Map() // lower-case name → original name
const inFlight = new Set()
const listeners = new Set()
let timer = null
let dbPromise = null

function openDb() {
  if (dbPromise) return dbPromise
  dbPromise = new Promise(resolve => {
    try {
      const request = indexedDB.open(DB_NAME, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return dbPromise
}

async function readStored(keys) {
  const db = await openDb()
  const hits = new Map()
  if (!db || !keys.length) return hits
  return new Promise(resolve => {
    const tx = db.transaction(STORE, 'readonly')
    const store = tx.objectStore(STORE)
    const now = Date.now()
    for (const key of keys) {
      const request = store.get(key)
      // Stored before the printed text came along: asked once more.
      request.onsuccess = () => { const { t, d } = request.result || {}; if (t && now - t < TTL_MS && (!d || 'printedText' in d)) hits.set(key, d) }
    }
    tx.oncomplete = () => resolve(hits)
    tx.onerror = () => resolve(hits)
  })
}

async function store(entries) {
  const db = await openDb()
  if (!db || !entries.length) return
  const tx = db.transaction(STORE, 'readwrite')
  const objects = tx.objectStore(STORE)
  const t = Date.now()
  for (const [key, d] of entries) objects.put({ t, d }, key)
}

const notify = () => { for (const listener of listeners) listener() }

async function flush() {
  timer = null
  const batch = [...waiting.entries()].slice(0, MAX_BATCH)
  for (const [key] of batch) { waiting.delete(key); inFlight.add(key) }
  if (waiting.size) timer = setTimeout(flush, BATCH_WAIT_MS)
  if (!batch.length) return

  const stored = await readStored(batch.map(([key]) => key))
  for (const [key, value] of stored) { known.set(key, value); inFlight.delete(key) }
  const missing = batch.filter(([key]) => !stored.has(key))
  if (stored.size) notify()
  if (!missing.length) return

  try {
    const response = await fetch('/.netlify/functions/german-cards', { method: 'POST', body: JSON.stringify({ names: missing.map(([, name]) => name) }) })
    const data = response.ok ? await response.json() : {}
    const fresh = []
    for (const [key, name] of missing) {
      if (name in data) {
        known.set(key, data[name])
        fresh.push([key, data[name]])
      }
    }
    store(fresh)
  } catch { /* offline: English pictures stay, asked again next visit */ }
  for (const [key] of missing) inFlight.delete(key)
  notify()
}

function request(name) {
  const key = name.toLowerCase()
  if (known.has(key) || inFlight.has(key) || waiting.has(key)) return
  waiting.set(key, name)
  if (!timer) timer = setTimeout(flush, BATCH_WAIT_MS)
}

/**
 * The card as this person wants to see it: { image, printedName } — the German print when the
 * card language is German and there is one, otherwise the given `image`.
 */
export function useLocalizedCard(name, image) {
  const lang = useCardLanguage()
  const [, setVersion] = useState(0)
  const key = name ? String(name).toLowerCase() : null
  useEffect(() => {
    if (lang !== 'de' || !key || known.has(key)) return undefined
    const listener = () => { if (known.has(key)) setVersion(v => v + 1) }
    listeners.add(listener)
    request(String(name))
    return () => listeners.delete(listener)
  }, [lang, key]) // eslint-disable-line react-hooks/exhaustive-deps
  const german = lang === 'de' && key ? known.get(key) : null
  return german?.image ? { image: german.image, printedName: german.printedName || null, rotated: Boolean(german.rotated), german: true } : { image, printedName: null, rotated: false, german: false }
}

/** What is known of a card's German print right now, for text outside of React: null if English. */
export const germanCard = (name) => (name && getCardLanguage() === 'de' ? known.get(String(name).toLowerCase()) || null : null)

/** Rerenders whenever more German cards have arrived; the number is a key for caches. */
export function useGermanCards() {
  const lang = useCardLanguage()
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (lang !== 'de') return undefined
    const listener = () => setVersion(v => v + 1)
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, [lang])
  return `${lang}${version}`
}
