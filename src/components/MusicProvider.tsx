import { type ReactNode, type Ref, useImperativeHandle } from 'react'
import { songs } from '../data/songs'
import { MusicContext } from '../hooks/useMusic'
import { type MusicControls, useMusicPlayer } from '../hooks/useMusicPlayer'
import { useSpacebar } from '../hooks/useSpacebar'

/** Plays the music for everything inside it. `controls` is for hand motions. */
const MusicProvider = ({ controls, children }: { controls: Ref<MusicControls>; children: ReactNode }) => {
  const player = useMusicPlayer(songs)
  useImperativeHandle(controls, () => ({ toggle: player.toggle, next: player.next, changeVolume: player.changeVolume }))
  useSpacebar(player.toggle)

  return (
    <MusicContext value={player}>
      {songs.length > 0 && <audio {...player.audioProps} />}
      {children}
    </MusicContext>
  )
}

export default MusicProvider
