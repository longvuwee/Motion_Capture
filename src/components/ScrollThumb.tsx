import { type PointerEvent, useEffect, useRef } from 'react'

const SHORTEST = 48

/** How far the page can scroll, how long the bar is, and how far the bar can move, in pixels. */
function measure() {
  const pageHeight = document.documentElement.scrollHeight
  const length = Math.max(SHORTEST, window.innerHeight ** 2 / pageHeight)
  return { scrollable: pageHeight - window.innerHeight, length, room: window.innerHeight - length }
}

/**
 * The page's scrollbar without the strip behind it, so the room runs to the edge of the window.
 * index.css hides the browser's own bar while this is on the page. Touch screens keep theirs.
 */
const ScrollThumb = () => {
  const thumb = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointer: number; scroll: number } | null>(null)

  useEffect(() => {
    const place = () => {
      if (!thumb.current) return
      const { scrollable, length, room } = measure()
      const { style } = thumb.current
      style.visibility = scrollable > 0 ? 'visible' : 'hidden'
      style.height = `${length}px`
      style.transform = `translateY(${scrollable > 0 ? (window.scrollY / scrollable) * room : 0}px)`
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(document.body)
    window.addEventListener('scroll', place, { passive: true })
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', place)
      window.removeEventListener('resize', place)
    }
  }, [])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointer: event.clientY, scroll: window.scrollY }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const { scrollable, room } = measure()
    const moved = ((event.clientY - drag.current.pointer) / room) * scrollable
    window.scrollTo({ top: drag.current.scroll + moved, behavior: 'instant' })
  }

  // Wider than it looks, so it's easy to grab. The keyboard and wheel still scroll the page itself.
  return (
    <div
      ref={thumb}
      aria-hidden="true"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onLostPointerCapture={() => {
        drag.current = null
      }}
      className="scroll-thumb invisible fixed top-0 right-0 z-30 w-4 touch-none py-1 pr-1 pl-1 pointer-coarse:hidden"
    >
      <div className="h-full rounded-full bg-light" />
    </div>
  )
}

export default ScrollThumb
