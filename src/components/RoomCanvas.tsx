import { type Ref, useEffect, useImperativeHandle, useRef } from 'react'
import type { Colorway } from '../data/colorways'
import { createStage, type Cue, type Stage } from '../graphics/stage'
import { markRoomDrawn } from '../lib/pageReady'
import PixelIcon from './PixelIcon'

/** Ties the room camera's five shots to the sections of the page. */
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
  const [seatStart, seatEnd] = span('seat')
  return [
    { y: 0, stop: 0 },
    { y: ceilingStart, stop: 1 },
    { y: guitarsStart, stop: 2 },
    { y: recordsEnd, stop: 2 },
    { y: seatStart, stop: 3 },
    { y: seatEnd, stop: 3 },
    { y: end, stop: 4 },
  ]
}

/** What hand motions can do in the room. */
export interface RoomControls {
  /** Slaps the man, if the visitor is sitting next to him. */
  slap: () => void
}

interface RoomCanvasProps {
  controls: Ref<RoomControls>
  colorway: Colorway
  /** Whether the visitor is on the stool next to the man. */
  seated: boolean
  onSit: () => void
}

const RoomCanvas = ({ controls, colorway, seated, onSit }: RoomCanvasProps) => {
  const host = useRef<HTMLDivElement>(null)
  const seat = useRef<HTMLButtonElement>(null)
  const stage = useRef<Stage | null>(null)
  useImperativeHandle(controls, () => ({ slap: () => stage.current?.slap() }), [])

  useEffect(() => {
    if (!host.current) return
    let current: Stage
    try {
      current = createStage(host.current, markRoomDrawn, (box) => {
        if (!seat.current) return
        const { style } = seat.current
        style.visibility = box ? 'visible' : 'hidden'
        if (!box) return
        style.transform = `translate(${box.left}px, ${box.top}px)`
        style.width = `${box.width}px`
        style.height = `${box.height}px`
      })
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

  useEffect(() => {
    stage.current?.setSeated(seated)
  }, [seated])

  const light = () => stage.current?.setSeatHovered(true)
  const dim = () => stage.current?.setSeatHovered(false)

  return (
    <>
      <div ref={host} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-1 overflow-hidden" />
      {/* Laid over the free stool, which only exists as pixels. The stage moves it along. */}
      <button
        ref={seat}
        type="button"
        onClick={onSit}
        onPointerEnter={light}
        onPointerLeave={dim}
        onFocus={light}
        onBlur={dim}
        className="group invisible fixed top-0 left-0 z-12"
      >
        <span className="bob absolute bottom-full left-1/2 mb-1 flex -translate-x-1/2 flex-col items-center gap-1.5 whitespace-nowrap">
          <span className="border-2 border-white/80 bg-matte/95 px-3 py-1.5 text-lg leading-tight group-hover:text-light">Sit here</span>
          <PixelIcon name="down" />
        </span>
      </button>
    </>
  )
}

export default RoomCanvas
