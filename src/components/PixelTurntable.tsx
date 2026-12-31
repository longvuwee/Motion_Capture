import { useEffect, useRef } from 'react'
import { blueNoise, NOISE_SIZE } from '../graphics/blueNoise'

const WIDTH = 144
const HEIGHT = 108
const FPS = 12
/** Seconds for one turn of the record. */
const TURN = 2.4

const PLATTER = { x: 58, y: 51, radius: 46 }
const RECORD_RADIUS = 43
const LABEL_RADIUS = 14
const PIVOT = { x: 122, y: 22 }
const ARM_LENGTH = 62
/** Directions the arm points in, in radians: parked beside the record, on the first groove, and on the last. */
const PARKED = 1.84
const FIRST_GROOVE = 2.1
const LAST_GROOVE = 2.48
/** How far the arm swings per frame. */
const ARM_STEP = 0.05

const INK = 10
const WHITE = 255
/** Steps from ink to white. The furniture in the room uses the same grays. */
const STEPS = 4
/** A hole in the drawing, which shows the light color behind the canvas. */
const LIGHT = -1

/** Distance from a point to a line that starts at the pivot. */
function fromArm(x: number, y: number, direction: number, start: number, end: number) {
  const [dx, dy] = [x - PIVOT.x, y - PIVOT.y]
  const along = Math.min(end, Math.max(start, dx * Math.cos(direction) + dy * Math.sin(direction)))
  return Math.hypot(dx - Math.cos(direction) * along, dy - Math.sin(direction) * along)
}

/** Brightness 0-1 of the record and platter, or LIGHT, at a distance and angle from the middle. */
function recordTone(radius: number, angle: number, marks: number) {
  if (radius > RECORD_RADIUS) return radius > PLATTER.radius - 1.2 ? 0 : 0.6
  if (radius < LABEL_RADIUS) {
    if (radius < 1.6) return 1
    // Dark marks on the label, a different number on each record.
    return radius > 5 && radius < 11 && Math.cos(angle * marks) > 0.8 ? 0 : LIGHT
  }
  if (radius < LABEL_RADIUS + 2) return 0
  const ring = Math.round(radius)
  const groove = ring % 4 === 0
  // Two streaks of shine, one brighter so a half turn doesn't look like a whole one.
  const across = Math.cos(angle + 0.8)
  const shine = Math.max(0, (Math.abs(across) - 0.9) / 0.1) * (across > 0 ? 1 : 0.5)
  // Each groove has a gap in a different place, which shows the turning between the streaks.
  return Math.max(shine * (groove ? 0.45 : 0.95), groove && Math.cos(angle - ring) < 0.75 ? 0.22 : 0)
}

function toneAt(x: number, y: number, turn: number, arm: number, marks: number) {
  // The arm lies over everything else, outlined so it reads on both the record and the case.
  const tube = fromArm(x, y, arm, 0, ARM_LENGTH) - 1
  const head = fromArm(x, y, arm, ARM_LENGTH - 8, ARM_LENGTH) - 2.6
  const weight = fromArm(x, y, arm, -12, -7) - 3.4
  const edge = Math.min(tube, head, weight)
  if (edge < 0) return head < 0 ? 0.75 : 1
  if (edge < 1.3) return 0
  const toPivot = Math.hypot(x - PIVOT.x, y - PIVOT.y)
  if (toPivot < 9) return toPivot > 7.5 ? 0 : 0.7

  const [dx, dy] = [x - PLATTER.x, y - PLATTER.y]
  const radius = Math.hypot(dx, dy)
  if (radius < PLATTER.radius) return recordTone(radius, Math.atan2(dy, dx) - turn, marks)

  // The start button, and the speed slider under the arm.
  const button = Math.max(Math.abs(x - 11), Math.abs(y - 91))
  if (button < 6) return button > 4 ? 0 : LIGHT
  if (Math.abs(x - 131) < 5 && Math.abs(y - 74) < 3) return Math.abs(x - 131) > 3 || Math.abs(y - 74) > 1 ? 0 : 1
  if (Math.abs(x - 131) < 1.5 && Math.abs(y - 72) < 19) return 0

  // The gray case: lit from the top left, with a dark front edge and the platter's shadow.
  if (y > HEIGHT - 7) return y > HEIGHT - 6 ? 0.15 : 0
  if (x < 1 || y < 1) return 0.75
  if (x > WIDTH - 3) return 0.2
  if (Math.hypot(dx - 3, dy - 4) < PLATTER.radius + 1) return 0.12
  return 0.46 - 0.14 * (x / WIDTH) * (y / HEIGHT)
}

function draw(context: CanvasRenderingContext2D, turn: number, arm: number, marks: number) {
  const image = context.createImageData(WIDTH, HEIGHT)
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const tone = toneAt(x, y, turn, arm, marks)
      if (tone === LIGHT) continue
      const noise = (blueNoise[(y % NOISE_SIZE) * NOISE_SIZE + (x % NOISE_SIZE)] + 0.5) / 256
      const step = Math.min(STEPS, Math.floor(tone * STEPS + noise))
      const shade = INK + ((WHITE - INK) * step) / STEPS
      image.data.set([shade, shade, shade, 255], (y * WIDTH + x) * 4)
    }
  }
  context.putImageData(image, 0, 0)
}

interface PixelTurntableProps {
  spinning: boolean
  /** How far through the song the needle is, 0-1, or null to park the arm beside the record. */
  progress: number | null
  /** How many marks the record's label has, to tell records apart. */
  marks: number
}

/** A record player from above, in the same dotted grays as the furniture. */
const PixelTurntable = ({ spinning, progress, marks }: PixelTurntableProps) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const turned = useRef(marks)
  const arm = useRef(PARKED)
  // Rounded, so the arm moves in small steps instead of on every tick of the song.
  const target = progress === null ? PARKED : Math.round((FIRST_GROOVE + (LAST_GROOVE - FIRST_GROOVE) * progress) * 100) / 100

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still) arm.current = target
    draw(context, turned.current, arm.current, marks)
    if (still || (!spinning && arm.current === target)) return

    const timer = setInterval(() => {
      const left = target - arm.current
      arm.current = Math.abs(left) <= ARM_STEP ? target : arm.current + Math.sign(left) * ARM_STEP
      if (spinning) turned.current += (Math.PI * 2) / (TURN * FPS)
      draw(context, turned.current, arm.current, marks)
      if (!spinning && arm.current === target) clearInterval(timer)
    }, 1000 / FPS)
    return () => clearInterval(timer)
  }, [spinning, target, marks])

  return (
    <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden="true" className="block w-full bg-light [image-rendering:pixelated]" />
  )
}

export default PixelTurntable
