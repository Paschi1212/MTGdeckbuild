/**
 * GET /.netlify/functions/gif-search?q=<words>   (without q: what's trending)
 * GIFs for reactions at the game table, from GIPHY: { gifs: [{ id, title, preview, url, width,
 * height }] }. Needs the environment variable GIPHY_API_KEY (free key: developers.giphy.com →
 * Create an App → API). Without it: 503 { error, missingKey: true } — the table then offers only
 * quick reactions and own stickers.
 *
 * Only for signed-in players (the key is ours). Rated pg-13, German search.
 */
import { parseSessionCookie } from './lib/session.js'

const json = (statusCode, payload, cache = 'no-store') => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': cache },
  body: JSON.stringify(payload)
})

const pick = (gif) => {
  const small = gif.images?.fixed_width_small || gif.images?.fixed_width || {}
  const shown = gif.images?.fixed_height || gif.images?.downsized || {}
  return {
    id: gif.id,
    title: gif.title || '',
    preview: small.webp || small.url,
    url: shown.webp || shown.url,
    width: Number(shown.width) || null,
    height: Number(shown.height) || null
  }
}

// The same search again within 15 minutes comes from here — GIPHY's free key allows only about
// 100 requests an hour (kept while the function instance stays warm).
const CACHE_MS = 15 * 60 * 1000
const recent = new Map()

export const handler = async (event) => {
  if (!parseSessionCookie(event.headers.cookie)) return json(401, { error: 'Bitte anmelden.' })
  const key = process.env.GIPHY_API_KEY
  if (!key) return json(503, { error: 'Für die GIF-Suche fehlt der GIPHY-Schlüssel (GIPHY_API_KEY).', missingKey: true })

  const q = String(event.queryStringParameters?.q || '').trim().slice(0, 50)
  const cacheKey = q.toLowerCase()
  const hit = recent.get(cacheKey)
  if (hit && Date.now() - hit.at < CACHE_MS) return json(200, { gifs: hit.gifs }, 'private, max-age=300')

  const params = new URLSearchParams({ api_key: key, limit: '24', rating: 'pg-13', bundle: 'messaging_non_clips' })
  if (q) { params.set('q', q); params.set('lang', 'de') }
  try {
    const response = await fetch(`https://api.giphy.com/v1/gifs/${q ? 'search' : 'trending'}?${params}`)
    if (response.status === 429) return json(429, { error: 'GIPHY-Limit für diese Stunde erreicht – gleich noch mal versuchen.' })
    if (response.status === 401 || response.status === 403) return json(502, { error: 'GIPHY lehnt den Schlüssel ab – ist GIPHY_API_KEY richtig eingetragen?' })
    if (!response.ok) return json(502, { error: `GIPHY antwortet mit ${response.status}` })
    const data = await response.json()
    const gifs = (data.data || []).map(pick).filter(gif => gif.url && gif.preview)
    recent.set(cacheKey, { at: Date.now(), gifs })
    if (recent.size > 200) recent.delete(recent.keys().next().value)
    return json(200, { gifs }, 'private, max-age=300')
  } catch (err) {
    return json(502, { error: `GIPHY nicht erreichbar: ${err.message}` })
  }
}
