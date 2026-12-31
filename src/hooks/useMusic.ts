import { createContext, use } from 'react'
import type { MusicPlayerState } from './useMusicPlayer'

/** Filled in by MusicProvider. */
export const MusicContext = createContext<MusicPlayerState | null>(null)

/** The one music player that everything on the page controls. */
export function useMusic() {
  const player = use(MusicContext)
  if (!player) throw new Error('useMusic needs a MusicProvider around it')
  return player
}
