import { blueNoise, NOISE_SIZE } from '../graphics/blueNoise'

/** Size of one dot, in CSS pixels. The room uses the same size. */
export const DOT_SIZE = 2.5
const STEPS = 24

export interface DotMasks {
  /** CSS `url()` values, each showing more dots than the one before. */
  images: string[]
  /** Width and height of the repeating tile, in CSS pixels. */
  tileSize: number
}

async function drawMasks(): Promise<DotMasks> {
  const ratio = window.devicePixelRatio || 1
  const dot = Math.max(1, Math.round(DOT_SIZE * ratio))

  const small = document.createElement('canvas')
  small.width = small.height = NOISE_SIZE
  const tile = document.createElement('canvas')
  tile.width = tile.height = NOISE_SIZE * dot
  const smallContext = small.getContext('2d')
  const tileContext = tile.getContext('2d')
  if (!smallContext || !tileContext) return { images: [], tileSize: 0 }
  tileContext.imageSmoothingEnabled = false

  const loaded = Array.from({ length: STEPS }, async (_, step) => {
    const shown = ((step + 1) / (STEPS + 1)) * 256
    const pixels = smallContext.createImageData(NOISE_SIZE, NOISE_SIZE)
    blueNoise.forEach((noise, i) => {
      pixels.data[i * 4 + 3] = noise < shown ? 255 : 0
    })
    smallContext.putImageData(pixels, 0, 0)
    tileContext.clearRect(0, 0, tile.width, tile.height)
    tileContext.drawImage(small, 0, 0, tile.width, tile.height)
    const image = new Image()
    image.src = tile.toDataURL()
    // Decoded ahead of time, so no step blinks while its picture loads.
    await image.decode()
    return image
  })
  decoded = await Promise.all(loaded)
  return { images: decoded.map((image) => `url("${image.src}")`), tileSize: (NOISE_SIZE * dot) / ratio }
}

/** Kept so the browser doesn't drop the decoded pictures. */
let decoded: HTMLImageElement[] = []
let masks: Promise<DotMasks> | undefined

/** Shows a share of an element's dots, 0-1. At 1 the element is whole again. */
export function showDots({ style }: HTMLElement, { images, tileSize }: DotMasks, share: number) {
  const step = Math.floor(share * images.length)
  if (step >= images.length) {
    style.removeProperty('mask-image')
    style.removeProperty('mask-size')
    return
  }
  style.maskSize = `${tileSize}px`
  style.maskImage = images[step]
}

export const dotMasks = () => (masks ??= drawMasks().catch(() => ({ images: [], tileSize: 0 })))
