import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { songs } from '../data/songs'
import { type MusicControls, useMusicPlayer } from '../hooks/useMusicPlayer'
import { useSpacebar } from '../hooks/useSpacebar'
import MusicBar from './MusicBar'
import { ArtistLine, PlayButtons, SeekBar, VolumeSlider } from './MusicParts'
import PixelIcon from './PixelIcon'
import PixelRecord from './PixelRecord'

const MusicPlayer = ({ controls }: { controls: Ref<MusicControls> }) => {
  const player = useMusicPlayer(songs)
  useImperativeHandle(controls, () => ({ toggle: player.toggle, next: player.next, changeVolume: player.changeVolume }))
  useSpacebar(player.toggle)

  const card = useRef<HTMLElement>(null)
  /** True once the last of the card has scrolled off the top of the window. */
  const [passed, setPassed] = useState(false)
  useEffect(() => {
    if (!card.current) return
    const observer = new IntersectionObserver(([entry]) =>
      setPassed(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0),
    )
    observer.observe(card.current)
    return () => observer.disconnect()
  }, [])

  if (!songs.length) return null

  return (
    <section ref={card} aria-label="Music player" className="w-full max-w-[25rem] sm:w-[25rem] border-2 border-white/80 bg-matte/80 p-4">
      <audio {...player.audioProps} />

      <div className="flex items-center gap-4">
        <PixelRecord spinning={player.playing} />
        <div className="min-w-0" aria-live="polite">
          <p className="font-display truncate pb-1 text-4xl leading-none tracking-normal">{player.song.title}</p>
          <ArtistLine player={player} />
        </div>
      </div>

      <SeekBar player={player} className="mt-3 flex" />

      <div className="mt-2 flex items-center">
        <PlayButtons player={player} className="-ml-3" />
        <VolumeSlider player={player} className="ml-auto flex" />
      </div>

      <ul className="mt-3 max-h-36 overflow-y-auto border-t-2 border-white/25 pt-2 max-sm:hidden [@media(max-height:560px)]:hidden">
        {songs.map((entry, i) => (
          <li key={entry.url}>
            <button
              type="button"
              aria-current={i === player.index}
              onClick={() => player.play(i)}
              className="group flex h-9 w-full items-center gap-3 text-left hover:text-light aria-current:text-light"
            >
              <span className={i === player.index ? '' : 'invisible'}>
                <PixelIcon name="play" scale={1} />
              </span>
              <span className="truncate">{entry.title}</span>
              <span className="ml-auto max-w-1/2 shrink-0 truncate text-sm text-white/80 group-hover:text-light group-aria-current:text-light">{entry.artist}</span>
            </button>
          </li>
        ))}
      </ul>

      <MusicBar player={player} visible={passed} />
    </section>
  )
}

export default MusicPlayer
