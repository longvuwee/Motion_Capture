import type { HandFrame } from './handCamera'
import type { Point, TrackedHand } from './handTracks'

/** Size of one drawn pixel in CSS pixels. Finer than the site's other drawings, or distant hands turn to mush. */
const DOT_SIZE = 1

const FINGERS = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [5, 9, 10, 11, 12],
  [9, 13, 14, 15, 16],
  [13, 17, 18, 19, 20],
  [0, 17],
]
const THUMB_TIP = 4
const INDEX_TIP = 8

const INK = '#0a0a0c'
const WHITE = '#ffffff'

/** Sizes the canvas to its box and clears it. Returns null while it has no size. */
function prepare(canvas: HTMLCanvasElement) {
  const width = Math.round(canvas.clientWidth / DOT_SIZE)
  const height = Math.round(canvas.clientHeight / DOT_SIZE)
  const context = canvas.getContext('2d')
  if (!context || width === 0 || height === 0) return null
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  context.clearRect(0, 0, width, height)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  return { context, width, height }
}

function drawSkeleton(
  context: CanvasRenderingContext2D,
  hand: TrackedHand,
  place: (joint: Point) => Point,
  thickness: number,
  light: string,
) {
  const joints = hand.joints.map(place)
  const bones = () => {
    context.beginPath()
    for (const finger of FINGERS) {
      finger.forEach((joint, i) => {
        const { x, y } = joints[joint]
        if (i === 0) context.moveTo(x, y)
        else context.lineTo(x, y)
      })
    }
    context.stroke()
  }
  // A dark outline keeps the bones visible over the camera picture.
  context.strokeStyle = INK
  context.lineWidth = thickness + 2
  bones()
  context.strokeStyle = WHITE
  context.lineWidth = thickness
  bones()

  const pinching = hand.pose === 'pinch'
  const thumb = joints[THUMB_TIP]
  const index = joints[INDEX_TIP]
  context.strokeStyle = light
  context.lineWidth = pinching ? thickness * 2 : thickness
  context.setLineDash(pinching ? [] : [thickness * 2, thickness * 2])
  context.beginPath()
  context.moveTo(thumb.x, thumb.y)
  context.lineTo(index.x, index.y)
  context.stroke()
  context.setLineDash([])

  joints.forEach(({ x, y }, i) => {
    const tip = i === THUMB_TIP || i === INDEX_TIP
    context.fillStyle = tip ? light : WHITE
    context.beginPath()
    context.arc(x, y, thickness * (tip ? (pinching ? 2.6 : 1.9) : 1.2), 0, Math.PI * 2)
    context.fill()
  })
}

/** The whole camera view, mirrored, with a skeleton on every hand. */
export function drawHands(canvas: HTMLCanvasElement, frame: HandFrame | null, showPicture: boolean, light: string) {
  const surface = prepare(canvas)
  if (!surface || !frame) return
  const { context, width, height } = surface
  const scale = Math.min(width / frame.width, height / frame.height)
  const left = (width - frame.width * scale) / 2
  const top = (height - frame.height * scale) / 2
  const place = ({ x, y }: Point) => ({ x: left + (frame.width - x) * scale, y: top + y * scale })

  if (showPicture && frame.video.readyState >= 2) {
    context.save()
    context.translate(left + frame.width * scale, top)
    context.scale(-1, 1)
    context.globalAlpha = 0.6
    context.drawImage(frame.video, 0, 0, frame.width * scale, frame.height * scale)
    context.restore()
  }

  for (const hand of frame.hands) {
    drawSkeleton(context, hand, place, Math.min(3, Math.max(1, hand.palm * scale * 0.05)), light)
  }
}
