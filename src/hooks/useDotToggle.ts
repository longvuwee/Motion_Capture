import { useLayoutEffect, useRef } from 'react'
import { dotMasks, showDots } from '../lib/dotMasks'
import { pageReady } from '../lib/pageReady'

/** How long the element takes to build up and to break apart, in milliseconds. */
const APPEAR = 1400
const DISAPPEAR = 450

/** Builds an element up dot by dot when `visible` turns true, and breaks it apart when it turns false. */
export function useDotToggle<T extends HTMLElement>(visible: boolean) {
  const ref = useRef<T>(null)
  /** 0 is hidden, 1 is whole. Kept, so a change of direction carries on from what is already there. */
  const shown = useRef(0)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    let cancelled = false
    let frameId = 0

    // Hidden this way, its buttons can't be reached with the Tab key or a screen reader either.
    const hideWhenEmpty = () => {
      element.style.visibility = shown.current > 0 ? 'visible' : 'hidden'
    }
    hideWhenEmpty()

    const run = async () => {
      const [masks] = await Promise.all([dotMasks(), pageReady()])
      if (cancelled) return
      const target = visible ? 1 : 0
      const instant = !masks.images.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches
      let last = 0
      const draw = (now: number) => {
        const passed = last ? now - last : 0
        last = now
        if (instant) shown.current = target
        else if (visible) shown.current = Math.min(1, shown.current + passed / APPEAR)
        else shown.current = Math.max(0, shown.current - passed / DISAPPEAR)
        showDots(element, masks, shown.current)
        hideWhenEmpty()
        if (shown.current !== target) frameId = requestAnimationFrame(draw)
      }
      frameId = requestAnimationFrame(draw)
    }
    void run()

    return () => {
      cancelled = true
      cancelAnimationFrame(frameId)
    }
  }, [visible])

  return ref
}
