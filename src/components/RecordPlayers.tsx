import { type Song, songs } from '../data/songs'
import { useDotBuild } from '../hooks/useDotBuild'
import { useMusic } from '../hooks/useMusic'
import PixelIcon from './PixelIcon'
import PixelTurntable from './PixelTurntable'

const RecordPlayer = ({ song, index }: { song: Song; index: number }) => {
  const text = useDotBuild<HTMLDivElement>()
  const player = useMusic()
  const active = player.index === index
  const playing = active && player.playing
  // The needle stays down while a song is paused partway through.
  const needleDown = active && (player.playing || player.time > 0)
  const progress = player.duration ? player.time / player.duration : 0

  return (
    <li className="group relative border border-white/10 bg-black/40 backdrop-blur-md transition-colors duration-200 focus-within:border-white/50 hover:border-white/50">
      <PixelTurntable spinning={playing} progress={needleDown ? progress : null} marks={(index % 4) + 1} />
      <div ref={text} className="flex items-center gap-4 p-5">
        <div className={`min-w-0 flex-1 group-hover:text-light ${active ? 'text-light' : ''}`}>
          <h3 className="pb-1 text-4xl leading-none">{song.title}</h3>
          <p className="leading-tight">{active && player.failed ? 'This song couldn’t load' : song.artist}</p>
        </div>
        {/* Its ::after covers the whole card, so pressing the record player works too.
            Don't move the button while it's pressed: a transform shrinks the ::after to the button, and the click is lost. */}
        <button
          type="button"
          aria-label={`${playing ? 'Pause' : 'Play'} ${song.title}`}
          onClick={() => (active ? player.toggle() : player.play(index))}
          className="grid h-11 w-14 shrink-0 place-items-center bg-light text-on-light group-hover:bg-white group-hover:text-matte after:absolute after:inset-0"
        >
          <PixelIcon name={playing ? 'pause' : 'play'} />
        </button>
      </div>
    </li>
  )
}

/** A record player for every song in src/music. */
const RecordPlayers = () => {
  const heading = useDotBuild<HTMLHeadingElement>()
  if (!songs.length) return null
  return (
    <section id="records" className="mx-auto flex min-h-svh max-w-7xl flex-col justify-center px-6 pt-24 pb-40 sm:px-10 lg:px-16">
      <h2 ref={heading} className="pb-5 text-center text-6xl leading-none sm:text-7xl md:text-8xl">
        Record players
      </h2>
      <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {songs.map((song, index) => (
          <RecordPlayer key={song.url} song={song} index={index} />
        ))}
      </ul>
    </section>
  )
}

export default RecordPlayers
