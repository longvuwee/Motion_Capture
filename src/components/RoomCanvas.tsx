import { useEffect, useRef } from 'react'
import type { Colorway } from '../data/colorways'
import { createStage, type Cue, type Stage } from '../graphics/stage'
import { markRoomDrawn } from '../lib/pageReady'

/** Ties the room camera's four shots to the sections of the page. */
function measureCues(): Cue[] {
  const end = document.documentElement.scrollHeight - window.innerHeight
  /** Scroll positions where a section first fills the window, and where it starts to leave. */
  const span = (id: string) => {
    const box = document.getElementById(id)?.getBoundingClientRect()
    if (!box) return [end, end]
    const top = Math.min(end, box.top + window.scrollY)
    return [top, Math.min(end, Math.max(top, box.bottom + window.scrollY - window.innerHeight))]
  }
  const [ceilingStart, ceilingEnd] = span('ceiling')
  // The record players start to scroll in partway through the turn to the guitars, and are most of the way up when it ends.
  const guitarsStart = ceilingEnd + window.innerHeight * 0.6
  // With no songs there are no record players, so the camera moves straight on.
  const recordsEnd = document.getElementById('records') ? span('records')[1] : guitarsStart
  return [
    { y: 0, stop: 0 },
    { y: ceilingStart, stop: 1 },
    { y: guitarsStart, stop: 2 },
    { y: recordsEnd, stop: 2 },
    { y: end, stop: 3 },
  ]
}

const RoomCanvas = ({ colorway }: { colorway: Colorway }) => {
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<Stage | null>(null)

  useEffect(() => {
    if (!host.current) return
    let current: Stage
    try {
      current = createStage(host.current, markRoomDrawn)
    } catch {
      // No WebGL: the page keeps its flat room-color background.
      markRoomDrawn()
      return
    }
    stage.current = current

    const observer = new ResizeObserver(() => current.setCues(measureCues()))
    observer.observe(document.body)
    return () => {
      observer.disconnect()
      current.dispose()
      stage.current = null
    }
  }, [])

  useEffect(() => {
    stage.current?.setColors(colorway)
  }, [colorway])

  return (
    <div ref={host} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-1 overflow-hidden" />
  )
}

export default RoomCanvas
