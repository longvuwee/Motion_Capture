import { hexToHsv, type Hsv } from '../lib/color'

export interface Colorway {
  /** Floods the walls, floor and ceiling. */
  room: Hsv
  /** The lamps, spotlights, shelf lights and the main button. */
  light: Hsv
  /** The warped light on the ceiling and along the kitchen counter. */
  waves: Hsv
}

const colors = (room: string, light: string, waves: string): Colorway => ({
  room: hexToHsv(room),
  light: hexToHsv(light),
  waves: hexToHsv(waves),
})

export const PRESETS: { name: string; colorway: Colorway }[] = [
  { name: 'Plum', colorway: colors('#86207F', '#F5CE4B', '#5FD6C9') },
  { name: 'Pond', colorway: colors('#0E6275', '#F5C75A', '#FF9E80') },
  { name: 'Oxblood', colorway: colors('#8E1B2C', '#F7D9B0', '#F2A03D') },
  { name: 'Ultramarine', colorway: colors('#2A36C4', '#FF9A4D', '#8FE3F5') },
  { name: 'Moss', colorway: colors('#2F6B35', '#FFB3CC', '#F2E26B') },
  { name: 'Ash', colorway: colors('#55555E', '#FFFFFF', '#9DB8FF') },
]

const between = (low: number, high: number) => low + Math.random() * (high - low)

/** Degrees between two hues, the short way around the wheel. */
const hueGap = (a: number, b: number) => 180 - Math.abs(180 - (Math.abs(a - b) % 360))

/** A deep room with a bright light and bright waves, all in clearly different hues. The room always changes noticeably. */
export function randomColorway(current: Colorway): Colorway {
  const roomHue = (current.room.h + between(50, 310)) % 360
  const lightHue = (roomHue + between(70, 290)) % 360
  let wavesHue: number
  do wavesHue = between(0, 360)
  while (hueGap(wavesHue, roomHue) < 50 || hueGap(wavesHue, lightHue) < 50)
  return {
    room: { h: roomHue, s: between(0.6, 0.95), v: between(0.45, 0.8) },
    light: { h: lightHue, s: between(0.25, 0.75), v: between(0.93, 1) },
    waves: { h: wavesHue, s: between(0.4, 0.8), v: between(0.88, 1) },
  }
}
