import { useCallback, useEffect, useState } from 'react'
import { loadCardData } from '../lib/cardData'

/**
 * Scryfall data (image, colours, type …) for cards [{ name, scryfallId }], from the browser's
 * cache first. Returns { infoOf(card), ready } — `ready` once everything there is has arrived.
 */
export function useCardInfo(cards) {
  const [data, setData] = useState({ byId: {}, byName: {}, ready: false })
  const wanted = cards.map(card => card.scryfallId || card.name).join('|')
  useEffect(() => {
    let cancelled = false
    setData(previous => ({ ...previous, ready: false }))
    loadCardData({
      ids: cards.map(card => card.scryfallId),
      names: cards.filter(card => !card.scryfallId).map(card => card.name),
      isCancelled: () => cancelled,
      onUpdate: ({ byId, byName }) => { if (!cancelled) setData({ byId, byName, ready: false }) }
    }).then(() => { if (!cancelled) setData(previous => ({ ...previous, ready: true })) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted])
  const infoOf = useCallback(card => data.byId[card.scryfallId] || data.byName[card.name] || null, [data])
  return { infoOf, ready: data.ready }
}
