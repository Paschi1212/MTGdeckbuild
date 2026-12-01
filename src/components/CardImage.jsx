import { useState } from 'react'
import { useLocalizedCard } from '../lib/cardLanguage'

/**
 * A card picture in the chosen card language (Einstellungen → Kartensprache): `name` is the
 * card's English name, `src` its English picture. Falls back to `src` if the German one fails.
 * `large`: the bigger Scryfall size (lightbox). All other props go to the <img>.
 */
export default function CardImage({ name, src, alt, large = false, ...rest }) {
  const local = useLocalizedCard(name, src)
  const [failed, setFailed] = useState(null)
  let url = local.german && failed !== local.image ? local.image : src
  if (url && large) url = url.replace('/normal/', '/large/')
  if (!url) return null
  return (
    <img
      src={url}
      alt={alt ?? (local.printedName || name || '')}
      onError={() => { if (local.german) setFailed(local.image) }}
      {...rest}
    />
  )
}
