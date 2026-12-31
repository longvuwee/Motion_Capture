import type { CSSProperties } from 'react'
import type { MusicPlayerState } from '../hooks/useMusicPlayer'
import PixelIcon from './PixelIcon'

/** The pieces shared by the full player and the bar at the bottom of the window. */
interface PartProps {
  player: MusicPlayerState
  className?: string
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

const filled = (share: number) => ({ '--filled': `${share * 100}%` }) as CSSProperties

const skipButton = 'grid size-11 place-items-center hover:text-light active:translate-y-px'

export const ArtistLine = ({ player }: PartProps) => (
  <p className="truncate leading-tight text-white/80">{player.failed ? 'This song couldn’t load' : player.song.artist}</p>
)

export const PlayButtons = ({ player, className = '' }: PartProps) => (
  <div className={`flex items-center gap-1 ${className}`}>
    <button type="button" aria-label="Previous song" onClick={player.previous} className={skipButton}>
      <PixelIcon name="previous" />
    </button>
    <button
      type="button"
      aria-label={player.playing ? 'Pause' : 'Play'}
      onClick={player.toggle}
      className="grid h-11 w-14 place-items-center bg-light text-on-light hover:bg-white hover:text-matte active:translate-y-px"
    >
      <PixelIcon name={player.playing ? 'pause' : 'play'} />
    </button>
    <button type="button" aria-label="Next song" onClick={player.next} className={skipButton}>
      <PixelIcon name="next" />
    </button>
  </div>
)

export const SeekBar = ({ player, className = '' }: PartProps) => {
  const { time, duration } = player
  return (
    <div className={`items-center gap-3 text-sm ${className}`}>
      <span className="min-w-8">{clock(time)}</span>
      <input
        type="range"
        aria-label="Position in song"
        aria-valuetext={`${clock(time)} of ${clock(duration)}`}
        min={0}
        max={duration || 1}
        step={0.1}
        value={Math.min(time, duration || 1)}
        disabled={!duration}
        onChange={(event) => player.seek(Number(event.target.value))}
        style={filled(duration ? time / duration : 0)}
        className="pixel-range flex-1"
      />
      <span className="min-w-8 text-right">{duration ? clock(duration) : '–:––'}</span>
    </div>
  )
}

/** Hidden on phones: they have volume buttons, and iPhones ignore volume set by a page. */
export const VolumeSlider = ({ player, className = '' }: PartProps) => (
  <label className={`items-center gap-2.5 pointer-coarse:hidden ${className}`}>
    <span className="sr-only">Volume</span>
    <PixelIcon name="volume" />
    <input
      type="range"
      min={0}
      max={1}
      step={0.05}
      value={player.volume}
      onChange={(event) => player.setVolume(Number(event.target.value))}
      style={filled(player.volume)}
      className="pixel-range w-20"
    />
  </label>
)
