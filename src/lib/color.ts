/** Hue in degrees (0-360), saturation and value from 0 to 1. */
export interface Hsv {
  h: number
  s: number
  v: number
}

export type Rgb = [number, number, number]

const INK_LUMINANCE = 0.003
const MIN_TEXT_CONTRAST = 4.5

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return [channel(5), channel(3), channel(1)]
}

export function rgbToHex(rgb: Rgb): string {
  return `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}

export const hsvToHex = (hsv: Hsv) => rgbToHex(hsvToRgb(hsv))

export function hexToHsv(hex: string): Hsv {
  const full = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  let h = 0
  if (range > 0) {
    if (max === r) h = ((g - b) / range + 6) % 6
    else if (max === g) h = (b - r) / range + 2
    else h = (r - g) / range + 4
  }
  return { h: h * 60, s: max === 0 ? 0 : range / max, v: max }
}

export function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrastWithWhite = (rgb: Rgb) => 1.05 / (luminance(rgb) + 0.05)

/** Darkens a color just enough that white text on top of it passes WCAG AA. */
export function darkenForWhiteText(hsv: Hsv): Hsv {
  if (contrastWithWhite(hsvToRgb(hsv)) >= MIN_TEXT_CONTRAST) return hsv
  let low = 0
  let high = hsv.v
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2
    if (contrastWithWhite(hsvToRgb({ ...hsv, v: mid })) >= MIN_TEXT_CONTRAST) low = mid
    else high = mid
  }
  return { ...hsv, v: low }
}

/** Black or white, whichever reads better on the given background. */
export function textOn(hsv: Hsv): string {
  const l = luminance(hsvToRgb(hsv))
  return (l + 0.05) / (INK_LUMINANCE + 0.05) > 1.05 / (l + 0.05) ? '#0A0A0C' : '#FFFFFF'
}
