import { createPortal } from 'react-dom'
import { useDotToggle } from '../hooks/useDotToggle'
import type { MusicPlayerState } from '../hooks/useMusicPlayer'
import { ArtistLine, PlayButtons, SeekBar, VolumeSlider } from './MusicParts'
import PixelRecord from './PixelRecord'

/**
 * The player as one row at the bottom of the window, for when the full one has scrolled away.
 * It sits beside the corner buttons, or above them where there isn't room.
 * Drawn straight into the body, because the hero around the full player hides itself until it's scrolled to.
 */
const MusicBar = ({ player, visible }: { player: MusicPlayerState; visible: boolean }) => {
  const bar = useDotToggle<HTMLElement>(visible)
  return createPortal(
    <section
      ref={bar}
      aria-label="Music player bar"
      className="invisible fixed inset-x-4 bottom-19 z-15 flex items-center gap-3 border-2 border-white/80 bg-matte/95 p-1.5 pr-3 sm:inset-x-6 sm:bottom-21 md:right-[25.5rem] md:bottom-3.5 md:max-w-3xl"
    >
      <PixelRecord spinning={player.playing} scale={2} />
      <div className="min-w-0 flex-1 lg:max-w-52">
        <p className="font-display truncate pb-0.5 text-2xl leading-none tracking-normal">{player.song.title}</p>
        <ArtistLine player={player} />
      </div>
      <PlayButtons player={player} className="shrink-0" />
      <SeekBar player={player} className="hidden min-w-0 flex-1 sm:flex md:hidden lg:flex" />
      <VolumeSlider player={player} className="hidden xl:flex" />
    </section>,
    document.body,
  )
}

export default MusicBar
