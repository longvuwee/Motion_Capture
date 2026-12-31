import { profile } from '../data/profile'
import { useDotBuild } from '../hooks/useDotBuild'
import MusicPlayer from './MusicPlayer'

const Hero = () => {
  const text = useDotBuild<HTMLElement>()
  return (
    <section ref={text} className="flex min-h-svh flex-col justify-end px-6 pb-28 sm:px-10 md:landscape:justify-center md:landscape:pb-10 lg:px-16">
      {/* As wide as the name or the player, whichever is wider, with the other centered on it. */}
      <div className="flex w-full flex-col items-center sm:w-fit">
        <h1 className="mb-[42px] text-[clamp(6rem,12vw,12rem)] leading-[0.86] [@media(max-height:480px)]:text-6xl">{profile.name}</h1>
        <MusicPlayer />
      </div>
    </section>
  )
}

export default Hero
