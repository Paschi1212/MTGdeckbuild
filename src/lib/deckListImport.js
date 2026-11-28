import Papa from 'papaparse'

// Parses common plain-text decklist exports (Moxfield, Archidekt, EDHREC, MTGGoldfish, MTG Arena,
// or a hand-typed list) into {commander, cards, side, name}. Formats vary a lot in the wild — this
// covers the conventions that actually show up across sites rather than any one exact export
// shape: "1 Sol Ring" / "4x Island" / bare "Sol Ring", trailing set/collector info in parens or
// brackets, a "*CMDR*"/"*Commander*" marker or a "Commander" section header, "//"/"#" comments,
// MTG Arena's "About / Name …" header, Sideboard/Maybeboard/Companion sections (kept as the
// deck's sideboard, outside the 99) and Tokens (skipped).
const SECTION_HEADER_RE = /^(about|commander|deck|mainboard|maindeck|companion|sideboard|maybeboard|considering|tokens?)s?:?\s*$/i
// Sideboard, maybeboard and companion go to the deck's sideboard; tokens aren't cards to own.
const SIDE_SECTIONS = new Set(['sideboard', 'maybeboard', 'considering', 'companion'])
const SKIPPED_SECTIONS = new Set(['token', 'tokens'])
const LINE_QTY_RE = /^(\d+)\s*x?\s+(.+)$/i
const TRAILING_SET_RE = /\s*[([][A-Za-z0-9]{2,6}[)\]]\s*[\w-]*\s*$/
const CMDR_MARKER_RE = /\s*\*?\b(cmdr|commander)\b\*?\s*$/i
// Any other trailing "*word*" marker some exports append (*F*, *Foil*, *Etched*, ...) — the
// commander marker above is checked and stripped first, so this only ever catches the rest.
const TRAILING_STAR_MARKER_RE = /\s*\*[A-Za-z]+\*\s*$/
// Archidekt's text export: "1x Sol Ring (cmr) 472 *F* [Ramp,Artifact] ^Have,#37d67a^" — the
// categories in brackets say Commander ("[Commander{top}]") or not in the deck ("{noDeck}",
// Maybeboard/Sideboard); ^…^ are colour tags.
const ARCHIDEKT_CATEGORIES_RE = /\s*\[([^\]]*)\]\s*$/
const ARCHIDEKT_TAG_RE = /\s*\^[^^]*\^/g

function addCard(cards, name, count, scryfallId = '') {
  const existing = cards.find(c => c.name.toLowerCase() === name.toLowerCase())
  if (existing) existing.count += count
  else cards.push({ name, count, scryfallId })
}

export function parseDeckListText(text) {
  const lines = (text || '').split(/\r?\n/)
  const cards = []
  const side = []
  let commander = null
  let name = ''
  let currentSection = 'deck'

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith('//') || line.startsWith('#')) continue

    const header = line.match(SECTION_HEADER_RE)
    if (header) {
      currentSection = header[1].toLowerCase()
      continue
    }
    if (currentSection === 'about') {
      const deckName = line.match(/^name\s+(.+)$/i)
      if (deckName) name = deckName[1].trim()
      continue
    }
    if (SKIPPED_SECTIONS.has(currentSection)) continue

    let body = line.replace(ARCHIDEKT_TAG_RE, '').trim()
    let isCommanderLine = currentSection === 'commander'
    let toSide = SIDE_SECTIONS.has(currentSection)
    const categories = body.match(ARCHIDEKT_CATEGORIES_RE)?.[1]
    if (categories !== undefined) {
      body = body.replace(ARCHIDEKT_CATEGORIES_RE, '').trim()
      if (/\{noDeck\}|maybeboard|sideboard|considering/i.test(categories)) toSide = true
      else if (/(^|,)\s*commander\b/i.test(categories)) isCommanderLine = true
    }
    if (CMDR_MARKER_RE.test(body)) {
      isCommanderLine = true
      body = body.replace(CMDR_MARKER_RE, '').trim()
    }

    let quantity = 1
    let cardName = body
    const qtyMatch = body.match(LINE_QTY_RE)
    if (qtyMatch) {
      quantity = parseInt(qtyMatch[1], 10) || 1
      cardName = qtyMatch[2]
    }
    // Foil/etched markers sit behind the set code in some exports — off first, then the set.
    cardName = cardName.replace(TRAILING_STAR_MARKER_RE, '').replace(TRAILING_SET_RE, '').replace(TRAILING_STAR_MARKER_RE, '').trim()
    if (!cardName) continue

    if (toSide) {
      addCard(side, cardName, quantity)
      continue
    }
    if (isCommanderLine) {
      commander = commander ? `${commander} + ${cardName}` : cardName
      continue
    }
    addCard(cards, cardName, quantity)
  }

  return { commander, cards, side, name }
}

// CSV exports (ManaBox, Moxfield, Archidekt, Deckbox, spreadsheets): the columns are found by
// name, whatever their order. A board/category column sorts out commander and sideboard; a
// ManaBox export with several binders lists them so one can be chosen.
const COLUMN = {
  name: ['name', 'card name', 'cardname', 'card'],
  count: ['quantity', 'count', 'qty', 'amount', 'anzahl'],
  scryfallId: ['scryfall id', 'scryfallid', 'scryfall_id'],
  board: ['board', 'section', 'category', 'categories', 'zone'],
  binder: ['binder name', 'binder', 'deck', 'list']
}

export function parseDeckCsv(text) {
  const { data, meta } = Papa.parse(text, { header: true, skipEmptyLines: true, transformHeader: h => h.trim() })
  const find = (names) => meta.fields?.find(field => names.includes(field.toLowerCase()))
  const col = Object.fromEntries(Object.entries(COLUMN).map(([key, names]) => [key, find(names)]))
  if (!col.name) return { error: 'In der CSV fehlt eine Spalte „Name“.' }

  const rows = data.map(row => ({
    name: String(row[col.name] || '').trim(),
    count: Math.max(1, parseInt(row[col.count], 10) || 1),
    scryfallId: col.scryfallId ? String(row[col.scryfallId] || '').trim() : '',
    board: col.board ? String(row[col.board] || '').toLowerCase() : '',
    binder: col.binder ? String(row[col.binder] || '').trim() : ''
  })).filter(row => row.name)
  const binders = [...new Set(rows.map(row => row.binder).filter(Boolean))]
  return { rows, binders }
}

/** CSV rows (optionally of one binder) as {commander, cards, side}. */
export function deckFromCsvRows(rows, binder = '') {
  const cards = []
  const side = []
  const commanders = []
  for (const row of rows) {
    if (binder && row.binder !== binder) continue
    if (/token/.test(row.board)) continue
    if (/side|maybe|consider|nodeck|companion/.test(row.board)) { addCard(side, row.name, row.count, row.scryfallId); continue }
    if (/commander/.test(row.board)) { if (!commanders.includes(row.name)) commanders.push(row.name); continue }
    addCard(cards, row.name, row.count, row.scryfallId)
  }
  return { commander: commanders.join(' + ') || null, cards, side, name: binder }
}

// MTGO .dek (XML): <Cards Quantity="1" Sideboard="false" Name="Sol Ring" />
export function parseDekXml(text) {
  const cards = []
  const side = []
  for (const match of String(text).matchAll(/<Cards\b[^>]*>/gi)) {
    const attr = (key) => match[0].match(new RegExp(`${key}="([^"]*)"`, 'i'))?.[1] || ''
    const cardName = attr('Name').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").trim()
    if (cardName) addCard(attr('Sideboard') === 'true' ? side : cards, cardName, Math.max(1, parseInt(attr('Quantity'), 10) || 1))
  }
  return { commander: null, cards, side, name: '' }
}
