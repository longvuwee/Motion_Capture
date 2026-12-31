import { profile } from '../data/profile'
import { useDotBuild } from '../hooks/useDotBuild'
import PixelIcon from './PixelIcon'

const Contact = () => {
  const text = useDotBuild<HTMLDivElement>()
  return (
    // The space below the text is for the music bar and the corner buttons.
    <footer className="flex min-h-svh flex-col justify-end px-6 pb-44 sm:px-10 md:pb-28 lg:px-16">
      <div ref={text} className="flex flex-col">
        <h2 className="max-w-[17ch] pb-2 text-5xl leading-none md:text-7xl [@media(max-height:480px)]:max-w-[24ch] [@media(max-height:480px)]:text-4xl">Thank you for visiting my interactable website</h2>
        <p className="mt-5 max-w-[36ch] text-lg leading-snug text-pretty">The best way to reach me is email.</p>
        <a href={`mailto:${profile.email}`} className="text-link mt-4 self-start text-xl font-semibold md:text-2xl">
          {profile.email}
        </a>
        <ul className="mt-4 flex gap-7">
          {profile.links.map((link) => (
            <li key={link.label}>
              <a href={link.href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2.5 hover:text-light">
                <PixelIcon name={link.icon} />
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  )
}

export default Contact
