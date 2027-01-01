import { useState } from 'react'
import { useLocalizedCard } from '../lib/cardLanguage'

/**
 * A card picture in the chosen card language (Einstellungen → Kartensprache): `name` is the
 * card's English name, `src` its English picture. Falls back to `src` if the German one fails,
 * and to the card's name if no picture loads at all.
 * `large`: the bigger Scryfall size (lightbox), `small`: the little one (146 px wide), sharper on
 * small cards. All other props go to the <img>.
 */
export default function CardImage({ name, src, alt, large = false, small = false, ...rest }) {
  const local = useLocalizedCard(name, src)
  const [failed, setFailed] = useState(null)
  const [tooSmall, setTooSmall] = useState(false) // no little picture of this card: take the usual one
  let url = local.german && failed !== local.image ? local.image : src
  if (url && large) url = url.replace('/normal/', '/large/')
  if (url && small && !tooSmall) url = url.replace('/normal/', '/small/')
  if (!url) return null
  if (failed === src && !(local.german && failed !== local.image)) {
    return <span className={`card-noimage ${rest.className || ''}`} style={rest.style}>{local.printedName || name || alt}</span>
  }
  return (
    <img
      src={url}
      alt={alt ?? (local.printedName || name || '')}
      onError={() => (small && !tooSmall ? setTooSmall(true) : setFailed(url === local.image ? local.image : src))}
      {...rest}
    />
  )
}
