import { useSyncExternalStore } from 'react'
import { getStyle, subscribeAppearance } from '../lib/appearance'
import { getScenery, subscribeScenery } from '../lib/scenery'

/** The chosen style ('lands' | 'standard' | 'tavern' | 'modern'), live. */
export const useStyle = () => useSyncExternalStore(subscribeAppearance, getStyle)
/** The state of the landscape behind the start page (lib/scenery.js), live. */
export const useScenery = () => useSyncExternalStore(subscribeScenery, getScenery)
