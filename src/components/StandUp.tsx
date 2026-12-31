import { useEffect, useEffectEvent } from 'react'
import { useDotToggle } from '../hooks/useDotToggle'

/** The way off the stool. While someone is sitting the page can't scroll, so this is always on screen then. */
const StandUp = ({ seated, onStand }: { seated: boolean; onStand: () => void }) => {
  const holder = useDotToggle<HTMLDivElement>(seated)
  const stand = useEffectEvent(onStand)

  useEffect(() => {
    if (!seated) return
    const root = document.documentElement
    root.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) stand()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      root.style.removeProperty('overflow')
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [seated])

  return (
    <div ref={holder} className="invisible pointer-events-none fixed inset-x-0 bottom-40 z-15 flex justify-center md:bottom-24 [@media(max-height:480px)]:bottom-20">
      <button
        type="button"
        onClick={onStand}
        className="bob font-display pointer-events-auto border-2 border-white/80 bg-matte/95 px-5 pt-1.5 pb-2.5 text-4xl leading-none tracking-normal [@media(max-height:480px)]:text-2xl hover:text-light"
      >
        Stand up
      </button>
    </div>
  )
}

export default StandUp
