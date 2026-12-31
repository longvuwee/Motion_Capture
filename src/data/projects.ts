export interface Project {
  id: string
  title: string
  role: string
  dates: string
  description: string
  stack: string[]
  image: { src: string; alt: string }
  link: { label: string; href: string }
}

export const projects: Project[] = [
  {
    id: 'blue-seagull',
    title: 'Blue Seagull Group',
    role: 'Frontend Engineering Intern',
    dates: 'Aug 2026 – Present',
    description: 'Frontend for the makers of Laridae, virtual workstations that run pro software remotely.',
    stack: ['Next.js', 'React', 'TypeScript', 'Tailwind', 'AWS Cognito', 'Vitest', 'Playwright', 'Figma'],
    image: {
      src: '/projects/blue-seagull.webp',
      alt: 'Blue Seagull Group homepage introducing Laridae, virtual workstations for pro software',
    },
    link: { label: 'Visit site', href: 'https://blueseagull.org/' },
  },
  {
    id: 'artisanal',
    title: 'Artisanal',
    role: 'Local marketplace platform',
    dates: 'Feb 2026 – Present',
    description: 'Browse nearby farmers markets and shop what their vendors are selling.',
    stack: ['React', 'TypeScript', 'Python', 'FastAPI', 'Pydantic', 'Supabase', 'Docker', 'AWS'],
    image: {
      src: '/projects/artisanal.webp',
      alt: 'Artisanal Express showing the Frisco Rotary Farmers Market page with a grid of local products',
    },
    link: { label: 'Visit site', href: 'https://artisanalexpress-testing-b19w.vercel.app/' },
  },
  {
    id: 'firecastx',
    title: 'FireCastX',
    role: 'Raytheon senior project',
    dates: 'Aug 2025 – Dec 2025',
    description: 'A 3D wildfire map that plays back how a fire spreads, hour by hour.',
    stack: ['React', 'JavaScript', 'Supabase', 'PostgreSQL', 'Python', 'Flask', 'OpenGlobus'],
    image: {
      src: '/projects/firecastx.webp',
      alt: 'FireCastX map of central California with a wildfire spread heatmap and layer controls',
    },
    link: { label: 'View code', href: 'https://github.com/longvuwee/Raytheon-Team-B-Group-7' },
  },
]
