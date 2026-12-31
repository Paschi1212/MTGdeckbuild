import { useEffect, useSyncExternalStore } from 'react'
import { getStyle, subscribeAppearance } from '../lib/appearance'
import { getBackdrop, setLight, subscribeBackdrop } from '../lib/backdrop'

/** The chosen style ('lands' | 'standard' | 'tavern' | 'modern'), live. */
export const useStyle = () => useSyncExternalStore(subscribeAppearance, getStyle)
/** The state of the map behind the pages (lib/backdrop.js), live. */
export const useBackdrop = () => useSyncExternalStore(subscribeBackdrop, getBackdrop)

/** While this page is open, the background takes the light of its deck. `off`: the page around does it. */
export function useDeckLight(art, off = false) {
  useEffect(() => {
    if (off) return undefined
    setLight(art)
    return () => setLight(null)
  }, [art, off])
}
