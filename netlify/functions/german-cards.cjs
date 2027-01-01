/**
 * POST /.netlify/functions/german-cards  { names: [English card names] }  (up to 120)
 * → { [name]: { image, printedName, printedText } | null } — the German printing of each card, if there is one
 * (src/lib/cardLanguage.js; setting "Kartensprache" under Einstellungen).
 */
const { getGermanPrints } = require('./lib/scryfall-api.cjs')

const json = (statusCode, payload) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(payload)
})

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST { names } erwartet' })
  let names
  try {
    names = JSON.parse(event.body || '{}').names
  } catch {
    return json(400, { error: 'Ungültige Anfrage' })
  }
  if (!Array.isArray(names) || !names.length) return json(400, { error: 'names fehlt' })
  try {
    return json(200, await getGermanPrints(names.slice(0, 120).map(String)))
  } catch (error) {
    return json(502, { error: error.message })
  }
}
