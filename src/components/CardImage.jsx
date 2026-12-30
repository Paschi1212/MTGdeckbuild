import { useState } from 'react'
import { useLocalizedCard } from '../lib/cardLanguage'

/**
 * A card picture in the chosen card language (Einstellungen → Kartensprache): `name` is the
 * card's English name, `src` its English picture. Falls back to `src` if the German one fails,
 * and to the card's name if no picture loads at all.
 * `large`: the bigger Scryfall size (lightbox). All other props go to the <img>.
 */
export default function CardImage({ name, src, alt, large = false, ...rest }) {
  const local = useLocalizedCard(name, src)
  const [failed, setFailed] = useState(null)
  let url = local.german && failed !== local.image ? local.image : src
  if (url && large) url = url.replace('/normal/', '/large/')
  if (!url) return null
  if (failed === src && !(local.german && failed !== local.image)) {
    return <span className={`card-noimage ${rest.className || ''}`} style={rest.style}>{local.printedName || name || alt}</span>
  }
  return (
    <img
      src={url}
      alt={alt ?? (local.printedName || name || '')}
      onError={() => setFailed(url === local.image ? local.image : src)}
      {...rest}
    />
  )
}
