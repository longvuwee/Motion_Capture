import { useLayoutEffect, useRef } from 'react'
import { dotMasks, showDots } from '../lib/dotMasks'
import { pageReady } from '../lib/pageReady'

/** How long the text takes to build up, in milliseconds. */
const DURATION = 500
/** How much of the element, or of the window, has to be in view before it starts. */
const IN_VIEW = 0.35

/** Hides an element, then builds it up dot by dot the first time it scrolls into view. */
export function useDotBuild<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  // A layout effect hides it before the browser paints. Opacity keeps it readable to screen readers.
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const { style } = element
    style.opacity = '0'
    let cancelled = false
    let frameId = 0

    const show = () => {
      for (const name of ['opacity', 'mask-image', 'mask-size']) style.removeProperty(name)
    }

    const build = async () => {
      const [masks] = await Promise.all([dotMasks(), pageReady()])
      if (cancelled) return
      if (!masks.images.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return show()

      let start = 0
      const draw = (now: number) => {
        start ||= now
        const share = (now - start) / DURATION
        if (share >= 1) return show()
        showDots(element, masks, share)
        style.removeProperty('opacity')
        frameId = requestAnimationFrame(draw)
      }
      frameId = requestAnimationFrame(draw)
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const seen = entry.intersectionRect.height
        if (!entry.isIntersecting) return
        if (entry.intersectionRatio < IN_VIEW && seen < window.innerHeight * IN_VIEW) return
        observer.disconnect()
        void build()
      },
      { threshold: [0, 0.1, 0.2, IN_VIEW] },
    )
    observer.observe(element)

    return () => {
      cancelled = true
      observer.disconnect()
      cancelAnimationFrame(frameId)
      show()
    }
  }, [])

  return ref
}
