import type { Gesture, GestureHand } from '../data/gestures'
import { FINGERS, fingerJoints, mixPoses, movedFingers, POSES, thumbJoints, type Vector } from './handPoses'

/** Milliseconds for each part of the loop. Every gesture shares them, so animations side by side stay in step. */
const REST = 650
const CLOSE = 320
const HOLD = 950
const OPEN = 320
const RETURN = 450
const LOOP = REST + CLOSE + HOLD + OPEN + RETURN

/** When the fingers meet and part, and how long they take to get there and back. */
interface Beat {
  from: number
  to: number
  closing: number
  opening: number
}
const HELD: Beat[] = [{ from: REST + CLOSE, to: REST + CLOSE + HOLD, closing: CLOSE, opening: OPEN }]
const QUICK: Beat[] = [
  { from: 800, to: 920, closing: 150, opening: 160 },
  { from: 1230, to: 1350, closing: 150, opening: 160 },
]
const beatsOf = ({ quick }: Gesture) => (quick ? QUICK.slice(0, quick) : HELD)

/** The moment that best explains a gesture as a still picture. */
export const stillTime = (gesture: Gesture) => (gesture.quick ? QUICK[0].from + 60 : REST + CLOSE + HOLD * 0.8)

/** How far the hand is turned, in radians. Seen from the thumb's side, a pinch makes a clear ring. */
const TURN = -0.7
/** A hand that turns at the wrist goes from edge-on to flat, in this many milliseconds. */
const EDGE_ON = -1.5
const FLAT = 0
const TURNING = 200
const TILT = 0.12

/** Sizes below are in palms, like the skeleton. */
const FINGER_WIDTH = 0.21
const THUMB_WIDTH = 0.24
const OUTLINE = 0.055
const PALM: Vector[] = [[-0.16, 0.08, 0], [-0.27, 0.9, 0], [-0.04, 0.94, 0], [0.18, 0.88, 0], [0.35, 0.75, 0], [0.2, 0.08, 0]]
const PALM_ROUNDING = 0.26
/** The box one hand needs, measured from its wrist. */
const REACH = { left: 0.95, right: 0.6, bottom: 0.2, top: 2.05 }
/** Distance from the middle of the picture to each wrist when there are two hands. */
const APART = 1.25
/** Rays that flash where the fingertips meet: how long they last, and where they start and end. */
const FLASH = 380
const RAYS = { from: 0.24, to: 0.44, angles: [130, 180, 230], width: 0.075 }
const TRAIL_GAP = 0.32

const INK = '#0a0a0c'
const WHITE = '#ffffff'

type Flat = [x: number, y: number]

const ease = (t: number) => t * t * (3 - 2 * t)
const progress = (time: number, start: number, length: number) =>
  ease(Math.min(1, Math.max(0, (time - start) / length)))

/** The hand as seen on the page. The third number is how near it is. */
function view([x, y, z]: Vector, turn = TURN): Vector {
  const across = x * Math.cos(turn) + z * Math.sin(turn)
  const near = z * Math.cos(turn) - x * Math.sin(turn)
  return [across, y * Math.cos(TILT) - near * Math.sin(TILT), near * Math.cos(TILT) + y * Math.sin(TILT)]
}

function drawHand(
  context: CanvasRenderingContext2D,
  hand: GestureHand,
  bent: number,
  turn: number,
  place: (point: Flat) => Flat,
  scale: number,
  light: string,
) {
  const target = POSES[hand.pose]
  const pose = mixPoses(POSES.open, target, bent)
  const moved = movedFingers(target)

  const stroke = (points: Vector[], width: number, color: string, closed = false) => {
    context.beginPath()
    for (const [x, y] of points) context.lineTo(...place([x, y]))
    if (closed) context.closePath()
    context.strokeStyle = context.fillStyle = color
    context.lineWidth = width * scale
    context.stroke()
    if (closed) context.fill()
  }
  const seen = (point: Vector) => view(point, turn)
  const palm = PALM.map(seen)
  const digits = [
    ...FINGERS.map((finger) => ({
      joints: fingerJoints(pose, finger).map(seen),
      width: finger === 'pinky' ? FINGER_WIDTH * 0.88 : FINGER_WIDTH,
      used: moved.includes(finger),
    })),
    { joints: thumbJoints(pose).map(seen), width: THUMB_WIDTH, used: true },
  ].sort((a, b) => a.joints[3][2] - b.joints[3][2])
  const drawDigits = (used: boolean) => {
    for (const digit of digits) {
      if (digit.used !== used) continue
      stroke(digit.joints, digit.width + OUTLINE * 2, INK)
      stroke(digit.joints, digit.width, used ? light : WHITE)
    }
  }

  stroke(palm, PALM_ROUNDING + OUTLINE * 2, INK, true)
  drawDigits(false)
  // Over the resting fingers, so they grow out of the palm without a seam.
  stroke(palm, PALM_ROUNDING, WHITE, true)
  drawDigits(true)
}

/** Draws one moment of a gesture's loop, filling the canvas. */
export function drawGesture(
  context: CanvasRenderingContext2D,
  gesture: Gesture,
  time: number,
  width: number,
  height: number,
  light: string,
) {
  const { hands } = gesture
  const now = time % LOOP
  const closed = REST + CLOSE
  const beats = beatsOf(gesture)
  const bent = Math.max(
    ...beats.map(({ from, to, closing, opening }) => progress(now, from - closing, closing) - progress(now, to, opening)),
  )
  const beat = beats.findLast(({ from }) => now >= from)
  const flashed = beat ? now - beat.from : Infinity
  const turned = progress(now, closed, TURNING) - progress(now, LOOP - RETURN, RETURN)
  const moved = progress(now, closed + HOLD * 0.15, HOLD * 0.65) - progress(now, LOOP - RETURN, RETURN)

  const boxes = hands.map(({ side, drag = { x: 0, y: 0 } }) => {
    const mirror = side === 'left' ? -1 : 1
    const wrist = hands.length > 1 ? mirror * APART : 0
    const xs = [wrist - mirror * REACH.left, wrist + mirror * REACH.right]
    return {
      mirror,
      wrist,
      drag,
      left: Math.min(...xs) + Math.min(0, drag.x),
      right: Math.max(...xs) + Math.max(0, drag.x),
      bottom: -REACH.bottom + Math.min(0, drag.y),
      top: REACH.top + Math.max(0, drag.y),
    }
  })
  const left = Math.min(...boxes.map((box) => box.left))
  const right = Math.max(...boxes.map((box) => box.right))
  const bottom = Math.min(...boxes.map((box) => box.bottom))
  const top = Math.max(...boxes.map((box) => box.top))
  const scale = Math.min(width / (right - left), height / (top - bottom))

  context.clearRect(0, 0, width, height)
  context.lineCap = context.lineJoin = 'round'

  hands.forEach((hand, i) => {
    const { mirror, wrist, drag } = boxes[i]
    const at = (amount: number) => ([x, y]: Flat): Flat => [
      width / 2 + (wrist + x * mirror + drag.x * amount - (left + right) / 2) * scale,
      height / 2 - (y + drag.y * amount - (top + bottom) / 2) * scale,
    ]
    context.strokeStyle = light
    context.lineWidth = RAYS.width * scale
    const [x, y] = view(thumbJoints(POSES[hand.pose])[3])
    const holding = now >= closed && now < closed + HOLD
    if (holding && (drag.x || drag.y)) {
      // Dashes from where the hand took hold to where it is now. Beside the hand if it moves up or down, or it would cover them.
      const beside = x - (TRAIL_GAP * Math.abs(drag.y)) / Math.hypot(drag.x, drag.y)
      context.setLineDash([0.12 * scale, 0.16 * scale])
      context.beginPath()
      context.moveTo(...at(0)([beside, y]))
      context.lineTo(...at(moved)([beside, y]))
      context.stroke()
      context.setLineDash([])
    }
    const turn = hand.turns ? EDGE_ON + (FLAT - EDGE_ON) * turned : TURN
    drawHand(context, hand, bent, turn, at(moved), scale, light)

    context.strokeStyle = light
    context.lineWidth = RAYS.width * scale
    if (beat && hand.pose !== 'open' && flashed < FLASH && now < beat.to + beat.opening / 2) {
      const spread = 0.12 * (flashed / FLASH)
      for (const degrees of RAYS.angles) {
        const angle = (degrees * Math.PI) / 180
        const ray = (length: number): Flat => [
          x + Math.cos(angle) * (length + spread),
          y + Math.sin(angle) * (length + spread),
        ]
        context.beginPath()
        context.moveTo(...at(moved)(ray(RAYS.from)))
        context.lineTo(...at(moved)(ray(RAYS.to)))
        context.stroke()
      }
    }
  })
}
