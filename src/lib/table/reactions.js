// Reactions at the game table: a quick phrase, a GIF (GIPHY, via /.netlify/functions/gif-search)
// or an own sticker pops up over the sender's board for a few seconds. They are a moment, not
// part of the game: sent as a broadcast ('react'), never stored in the game's events.
//
// What arrives is checked (sanitizeReaction): GIFs only from GIPHY's media servers, stickers only
// as small inline images — nothing else gets loaded from a message.

import { scheduleCloudPush } from '../cloudSync'

export const REACTION_MS = 4500
export const MIN_GAP_MS = 2000 // per sender: reactions closer together are dropped

export const QUICK = [
  { id: 'hi', text: 'Hallo!' },
  { id: 'nice', text: 'Gut gespielt' },
  { id: 'think', text: 'Moment, ich überlege …' },
  { id: 'oops', text: 'Ups' },
  { id: 'ouch', text: 'Autsch' },
  { id: 'thanks', text: 'Danke' },
  { id: 'wow', text: 'Wow' },
  { id: 'gg', text: 'Gutes Spiel' }
]

const GIF_URL = /^https:\/\/(media\d*|i)\.giphy\.com\/[\w./-]+\.(gif|webp)(\?[\w=&.-]*)?$/i
const STICKER_URL = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/
export const MAX_STICKER_CHARS = 80000 // ~60 KB image

/** A reaction as it may be shown, or null. */
export function sanitizeReaction(raw, seatIds) {
  if (!raw || typeof raw !== 'object' || !seatIds.includes(raw.by)) return null
  if (raw.kind === 'quick') {
    const quick = QUICK.find(q => q.id === raw.id)
    return quick ? { by: raw.by, kind: 'quick', text: quick.text } : null
  }
  if (raw.kind === 'gif') {
    return typeof raw.url === 'string' && GIF_URL.test(raw.url) ? { by: raw.by, kind: 'gif', url: raw.url, title: String(raw.title || '').slice(0, 80) } : null
  }
  if (raw.kind === 'sticker') {
    return typeof raw.url === 'string' && raw.url.length <= MAX_STICKER_CHARS && STICKER_URL.test(raw.url) ? { by: raw.by, kind: 'sticker', url: raw.url } : null
  }
  return null
}

// ── GIF search ──
export async function searchGifs(query) {
  const response = await fetch(`/.netlify/functions/gif-search${query ? `?q=${encodeURIComponent(query)}` : ''}`, { credentials: 'include' })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data.error || `Fehler ${response.status}`), { missingKey: Boolean(data.missingKey) })
  return data.gifs || []
}

// ── Own stickers (synced with the account, like the decks) ──
const STICKERS_KEY = 'mtg_table_stickers'
export const MAX_STICKERS = 12

export function loadStickers() {
  try {
    const list = JSON.parse(localStorage.getItem(STICKERS_KEY) || '[]')
    return Array.isArray(list) ? list.filter(s => s?.id && typeof s.url === 'string' && STICKER_URL.test(s.url)) : []
  } catch {
    return []
  }
}

export function saveStickers(list) {
  try {
    localStorage.setItem(STICKERS_KEY, JSON.stringify(list.slice(0, MAX_STICKERS)))
    scheduleCloudPush()
    return true
  } catch {
    return false
  }
}

/**
 * An image file → a sticker: fitted into 256 × 256 px (aspect kept, transparent edges stay
 * transparent), WebP if the browser can, small enough to send. Animated GIFs become still.
 */
export async function imageToSticker(file) {
  if (!file?.type?.startsWith('image/')) throw new Error('Bitte ein Bild wählen (PNG, JPG, WebP, GIF).')
  const bitmap = await createImageBitmap(file)
  for (const size of [256, 200, 160]) {
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.85, 0.7, 0.55]) {
      let url = canvas.toDataURL('image/webp', quality)
      if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/png')
      if (url.length <= MAX_STICKER_CHARS) return url
    }
  }
  throw new Error('Das Bild ist selbst verkleinert noch zu groß – versuch ein einfacheres Motiv.')
}

// ── Muting (this device) ──
const MUTE_KEY = 'mtg_table_reactions_muted'
export const reactionsMuted = () => { try { return localStorage.getItem(MUTE_KEY) === '1' } catch { return false } }
export const setReactionsMuted = (muted) => { try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0') } catch {} }
