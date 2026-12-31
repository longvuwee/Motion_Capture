import { useEffect, useRef, useState } from 'react'
import { blueNoise, NOISE_SIZE } from '../graphics/blueNoise'
import { hsvToRgb, type Hsv } from '../lib/color'

const WIDTH = 240
const HEIGHT = 135
const INK = [10, 10, 12]
const WHITE = [255, 255, 255]

/** Reads the image as a small negative: one brightness value (0-1) per dot. */
function readNegative(image: HTMLImageElement): Float32Array | null {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  const scale = Math.max(WIDTH / image.naturalWidth, HEIGHT / image.naturalHeight)
  context.drawImage(image, 0, 0, image.naturalWidth * scale, image.naturalHeight * scale)
  const { data } = context.getImageData(0, 0, WIDTH, HEIGHT)
  const tones = Float32Array.from({ length: WIDTH * HEIGHT }, (_, i) => {
    const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]
    return 1 - (0.299 * r + 0.587 * g + 0.114 * b) / 255
  })

  // Stretch the contrast so flat, mid-gray screenshots still read at this size.
  const sorted = tones.slice().sort()
  const low = sorted[Math.floor(sorted.length * 0.25)]
  const high = sorted[Math.floor(sorted.length * 0.98)]
  return tones.map((tone) => Math.min(1, Math.max(0, (tone - low) / Math.max(0.05, high - low))))
}

interface NegativeImageProps {
  src: string
  alt: string
  room: Hsv
}

/** A dithered negative in the room color that develops into the real image on hover. */
const NegativeImage = ({ src, alt, room }: NegativeImageProps) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [tones, setTones] = useState<Float32Array | null>(null)

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!tones || !context) return
    const palette = [INK, hsvToRgb(room).map((c) => c * 255), WHITE]
    const output = context.createImageData(WIDTH, HEIGHT)
    tones.forEach((tone, i) => {
      const x = i % WIDTH
      const y = Math.floor(i / WIDTH)
      const noise = blueNoise[(y % NOISE_SIZE) * NOISE_SIZE + (x % NOISE_SIZE)] / 256
      const [r, g, b] = palette[Math.min(2, Math.floor(tone * 2 + noise))]
      output.data.set([r, g, b, 255], i * 4)
    })
    context.putImageData(output, 0, 0)
  }, [tones, room])

  return (
    <div className="relative aspect-video overflow-hidden border-b border-white/10">
      <img
        src={src}
        alt={alt}
        width={1280}
        height={720}
        onLoad={(event) => setTones(readNegative(event.currentTarget))}
        className="h-full w-full object-cover object-left-top"
      />
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        aria-hidden="true"
        className="absolute inset-0 h-full w-full transition-opacity duration-300 [image-rendering:pixelated] group-focus-within:opacity-0 group-hover:opacity-0 [@media(hover:none)]:opacity-0"
      />
    </div>
  )
}

export default NegativeImage
