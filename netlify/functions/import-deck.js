/**
 * GET /.netlify/functions/import-deck?url=<deck link>
 * A public deck from Archidekt as { source, name, commander, cards: [{ name, count,
 * scryfallId }], side: [...] } — the browser can't read those sites itself (CORS). Sideboard and
 * maybeboard come as `side`; two commanders come as "A + B".
 *
 * Source (checked live): archidekt.com/api/decks/<id>/. Moxfield refuses automated requests,
 * so its decks come in through its own text/CSV export.
 */

const HEADERS = { 'User-Agent': 'MTGCommanderDeckBuilder/1.0 (+https://github.com/Paschi1212/MTGdeckbuild)', Accept: 'application/json' }

const json = (statusCode, payload) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(payload)
})

function add(cards, name, count, scryfallId) {
  if (!name) return
  const existing = cards.find(c => c.name === name)
  if (existing) existing.count += count
  else cards.push({ name, count, scryfallId: scryfallId || '' })
}

async function fromArchidekt(id) {
  const response = await fetch(`https://archidekt.com/api/decks/${encodeURIComponent(id)}/`, { headers: HEADERS })
  if (response.status === 404) throw Object.assign(new Error('Deck bei Archidekt nicht gefunden – ist es öffentlich?'), { status: 404 })
  if (!response.ok) throw new Error(`Archidekt antwortet mit ${response.status}`)
  const deck = await response.json()
  // Categories like "Maybeboard" or "Sideboard" are marked as not part of the deck — those cards
  // become the deck's sideboard.
  const outside = new Set((deck.categories || []).filter(c => c.includedInDeck === false).map(c => c.name))
  const commanders = []
  const cards = []
  const side = []
  for (const entry of deck.cards || []) {
    const name = entry.card?.oracleCard?.name
    const categories = entry.categories || []
    if (!name) continue
    if (categories.length && categories.every(c => outside.has(c))) add(side, name, entry.quantity || 1, entry.card?.uid)
    else if (categories.includes('Commander')) commanders.push(name)
    else add(cards, name, entry.quantity || 1, entry.card?.uid)
  }
  return { source: 'Archidekt', name: deck.name || '', commander: commanders.join(' + '), cards, side }
}

export const handler = async (event) => {
  const raw = String(event.queryStringParameters?.url || '').trim()
  let url
  try { url = new URL(raw) } catch { return json(400, { error: 'Bitte einen vollständigen Link einfügen (https://…).' }) }
  const host = url.hostname.replace(/^www\./, '')
  try {
    // Moxfield blocks automated requests — its own export (text or CSV) works instead.
    if (host === 'moxfield.com') {
      return json(400, { error: 'Moxfield lässt keine automatischen Abrufe zu. Exportiere das Deck dort als Text oder CSV und füge es unter „Text“ ein bzw. lade die Datei unter „Datei“ hoch.' })
    }
    if (host === 'archidekt.com') {
      const id = url.pathname.match(/\/decks\/(\d+)/)?.[1]
      if (!id) return json(400, { error: 'Kein Archidekt-Decklink (archidekt.com/decks/…).' })
      return json(200, await fromArchidekt(id))
    }
    return json(400, { error: 'Links gehen von Archidekt. Von anderen Seiten (Moxfield, EDHREC, MTGGoldfish …): dort die Liste als Text exportieren und unter „Text“ einfügen.' })
  } catch (error) {
    console.error('[API] import-deck:', error)
    return json(error.status || 502, { error: error.message || 'Deck konnte nicht geladen werden.' })
  }
}
