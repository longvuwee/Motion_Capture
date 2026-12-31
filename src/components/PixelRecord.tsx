import { useEffect, useRef } from 'react'

const SIZE = 26
const FPS = 12
/** Seconds for one turn, a little slower than a real LP so the pixels can keep up. */
const TURN = 2.4

function draw(context: CanvasRenderingContext2D, turn: number) {
  const image = context.createImageData(SIZE, SIZE)
  const middle = (SIZE - 1) / 2
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const [dx, dy] = [x - middle, y - middle]
      const radius = Math.hypot(dx, dy)
      if (radius > SIZE / 2) continue
      // Measured from a point on the record, so everything drawn with it turns together.
      const angle = Math.atan2(dy, dx) - turn
      let tone = 12
      if (radius < 5) {
        // The label is a hole that shows the light color behind the canvas, with a dark mark on one side.
        const mark = radius > 1.8 && Math.cos(angle) > 0.8
        if (radius > 1 && !mark) continue
      } else {
        // Two streaks of shine, one brighter so a half turn doesn't look like a whole one.
        const ring = Math.round(radius)
        const groove = ring % 3 === 0
        const across = Math.cos(angle + 0.8)
        if (Math.abs(across) > 0.95) tone = groove ? 120 : across > 0 ? 245 : 150
        // Each groove has a gap in a different place, which shows the turning between the streaks.
        else if (groove && Math.cos(angle - ring) < 0.75) tone = 72
      }
      image.data.set([tone, tone, tone, 255], (y * SIZE + x) * 4)
    }
  }
  context.putImageData(image, 0, 0)
}

/** A record that turns while music plays. `scale` is how many CSS pixels wide each of its pixels is. */
const PixelRecord = ({ spinning, scale = 3 }: { spinning: boolean; scale?: number }) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const turned = useRef(0)

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    draw(context, turned.current)
    if (!spinning || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => {
      turned.current += (Math.PI * 2) / (TURN * FPS)
      draw(context, turned.current)
    }, 1000 / FPS)
    return () => clearInterval(timer)
  }, [spinning])

  return (
    <div aria-hidden="true" className="relative shrink-0" style={{ width: SIZE * scale, height: SIZE * scale }}>
      <div className="absolute inset-1/3 bg-light" />
      <canvas ref={canvas} width={SIZE} height={SIZE} className="absolute inset-0 size-full [image-rendering:pixelated]" />
    </div>
  )
}

export default PixelRecord
