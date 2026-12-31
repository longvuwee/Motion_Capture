import { projects, type Project } from '../data/projects'
import { useDotBuild } from '../hooks/useDotBuild'
import type { Hsv } from '../lib/color'
import NegativeImage from './NegativeImage'

const ProjectText = ({ project }: { project: Project }) => {
  const text = useDotBuild<HTMLDivElement>()
  return (
    <div ref={text} className="flex flex-1 flex-col p-6">
      <h3 className="text-4xl leading-none">{project.title}</h3>
      <p className="mt-1 font-semibold">{project.role}</p>
      <p className="text-sm text-white/80">{project.dates}</p>
      <p className="mt-4 leading-snug text-pretty">{project.description}</p>
      <p className="mt-4 mb-6 text-sm leading-relaxed text-pretty text-white/80">
        {project.stack.join(', ')}
      </p>
      <a
        href={project.link.href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-link mt-auto self-start font-semibold after:absolute after:inset-0"
      >
        {project.link.label}
        <span className="sr-only">: {project.title}</span>
      </a>
    </div>
  )
}

const ProjectGrid = ({ room }: { room: Hsv }) => {
  const heading = useDotBuild<HTMLHeadingElement>()
  return (
    <section id="projects" className="mx-auto max-w-7xl px-6 pt-24 pb-40 sm:px-10 lg:px-16">
      {/* The padding keeps the tail of the j inside the box, which is all the dots can draw. */}
      <h2 ref={heading} className="pb-5 text-7xl leading-none md:text-8xl">
        Projects
      </h2>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {projects.map((project) => (
          <article
            key={project.id}
            className="group relative flex flex-col border border-white/10 bg-black/40 backdrop-blur-md transition-colors duration-200 focus-within:border-white/50 hover:border-white/50"
          >
            <NegativeImage src={project.image.src} alt={project.image.alt} room={room} />
            <ProjectText project={project} />
          </article>
        ))}
      </div>
    </section>
  )
}

export default ProjectGrid
