import { useEffect, useRef } from 'react'
import type { Gesture } from '../data/gestures'
import { drawGesture, stillTime } from '../lib/drawGesture'

/** Size of one drawn pixel in CSS pixels, to match the site's dithered look. */
const DOT_SIZE = 2
const WIDTH = 112
const HEIGHT = 104

/** Loops a hand motion, or shows it held still for visitors who prefer less movement. */
const GestureAnimation = ({ gesture }: { gesture: Gesture }) => {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    // Live, so the hand follows the room's light color as it changes.
    const styles = getComputedStyle(element)
    const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frameId = 0
    const draw = (now: number) => {
      const time = lessMotion.matches ? stillTime(gesture) : now
      drawGesture(context, gesture, time, element.width, element.height, styles.color)
      frameId = requestAnimationFrame(draw)
    }
    frameId = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frameId)
  }, [gesture])

  return (
    <canvas
      ref={canvas}
      width={WIDTH / DOT_SIZE}
      height={HEIGHT / DOT_SIZE}
      style={{ width: WIDTH, height: HEIGHT }}
      className="shrink-0 text-light [image-rendering:pixelated]"
      aria-hidden="true"
    />
  )
}

export default GestureAnimation
