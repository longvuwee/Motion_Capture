import { BoxGeometry, type BufferGeometry, CylinderGeometry, Group, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createDrinker } from './drinker'
import { createFlicker } from './flicker'
import { add, bake, lathe, type Point, rod, type Surfaces } from './kit'
import { createSchool } from './koi'
import { BEAM_SPREAD } from './shaders'

export const COUNTER_HEIGHT = 1.06
const SEAT_HEIGHT = 0.74
/** The empty stool visitors can sit on, on his left. */
export const FREE_SEAT = { x: 1.05, height: SEAT_HEIGHT, radius: 0.25 }
/** The lamps hanging over the bar: one on his right, near enough to catch that arm, and one on his left, between the two empty stools. */
export const BAR_LAMPS: Point[] = [[-0.7, 2.19, 0.34], [1.6, 2.19, 0.34]]

const WINE_BOTTLE: [number, number][] = [
  [0, 0], [0.04, 0], [0.041, 0.2], [0.034, 0.235], [0.016, 0.262], [0.015, 0.33], [0.018, 0.332], [0.018, 0.348], [0, 0.348],
]
const SPIRIT_BOTTLE: [number, number][] = [
  [0, 0], [0.048, 0], [0.048, 0.17], [0.018, 0.2], [0.018, 0.26], [0.024, 0.262], [0.024, 0.29], [0, 0.29],
]
const DECANTER: [number, number][] = [
  [0, 0], [0.066, 0], [0.07, 0.07], [0.028, 0.16], [0.024, 0.21], [0.034, 0.212], [0.034, 0.25], [0, 0.25],
]
const TUMBLER: [number, number][] = [[0, 0], [0.034, 0], [0.04, 0.1], [0.037, 0.1], [0.031, 0.01]]
const WINE_GLASS: [number, number][] = [
  [0, 0], [0.04, 0], [0.036, 0.006], [0.006, 0.014], [0.005, 0.105], [0.03, 0.122], [0.047, 0.158], [0.046, 0.195], [0.037, 0.245],
]
/** Sits just proud of the glass so it shows through. */
const WINE: [number, number][] = [[0, 0.114], [0.032, 0.122], [0.049, 0.158], [0.049, 0.176], [0, 0.176]]

function stool({ black, chrome }: Surfaces, cushion = black): Group {
  const group = new Group()
  add(group, new CylinderGeometry(0.2, 0.185, 0.07, 32), cushion, 0, SEAT_HEIGHT - 0.035, 0)
  add(group, new CylinderGeometry(0.2, 0.2, 0.014, 32), chrome, 0, SEAT_HEIGHT - 0.076, 0)
  for (let i = 0; i < 4; i++) {
    const angle = (i + 0.5) * (Math.PI / 2)
    const [x, z] = [Math.cos(angle), Math.sin(angle)]
    rod(group, [x * 0.15, SEAT_HEIGHT - 0.08, z * 0.15], [x * 0.25, 0, z * 0.25], 0.014, chrome)
  }
  add(group, new TorusGeometry(0.218, 0.011, 8, 32), chrome, 0, 0.27, 0).rotation.x = Math.PI / 2
  return group
}

/**
 * A counter with the drinker on a stool at the origin, facing +z, and a lit
 * wall of shelves behind it. `width` runs from `left` to `right` in x, and
 * `wall` is how far away the wall is.
 */
export function createKitchen(surfaces: Surfaces, { left, right, wall }: { left: number; right: number; wall: number }) {
  const { black, chrome, denim, gray, silver, white, walls, hole, glow, beam } = surfaces
  const fixed = new Group()

  // Counter: the top overhangs on the stool side
  const middle = (left + right) / 2
  const length = right - left
  const front = 0.33
  add(fixed, new RoundedBoxGeometry(length, 0.06, 0.86, 3, 0.02), black, middle, COUNTER_HEIGHT - 0.03, front + 0.43)
  add(fixed, new BoxGeometry(length, 0.014, 0.012), chrome, middle, COUNTER_HEIGHT - 0.03, front - 0.002)
  add(fixed, new BoxGeometry(length - 0.1, COUNTER_HEIGHT - 0.06, 0.5), walls, middle, (COUNTER_HEIGHT - 0.06) / 2, front + 0.56)
  const panels = Math.round(length / 0.78)
  for (let i = 0; i < panels; i++) {
    const x = left + ((i + 0.5) * length) / panels
    add(fixed, new RoundedBoxGeometry(length / panels - 0.09, 0.72, 0.03, 2, 0.01), walls, x, 0.52, front + 0.3)
  }
  rod(fixed, [left + 0.1, 0.2, front + 0.18], [right - 0.1, 0.2, front + 0.18], 0.018, black)

  // What he's drinking
  const bottle = new Group()
  bottle.position.set(-0.64, COUNTER_HEIGHT, 0.6)
  bottle.scale.setScalar(1.2)
  fixed.add(bottle)
  add(bottle, lathe(WINE_BOTTLE, 24), black)
  add(bottle, new CylinderGeometry(0.0425, 0.0425, 0.085, 24, 1, true), white, 0, 0.115, 0)
  add(bottle, new CylinderGeometry(0.0195, 0.0175, 0.06, 16, 1, true), silver, 0, 0.318, 0)
  const glass = new Group()
  glass.position.set(0.56, COUNTER_HEIGHT, 0.56)
  glass.scale.setScalar(1.2)
  fixed.add(glass)
  add(glass, lathe(WINE_GLASS, 24), white)
  add(glass, lathe(WINE, 24), hole)

  // Stools: his in the middle, and two empty ones on each side
  const seatLight = { value: 0 }
  for (const x of [-2.1, -1.05, 0, FREE_SEAT.x, 2.1]) {
    const seat = stool(surfaces, x === FREE_SEAT.x ? surfaces.signal(seatLight) : undefined)
    seat.position.x = x
    seat.rotation.y = x
    fixed.add(seat)
  }

  // Along the wall: low cabinets and a worktop
  const cabinet = 0.64
  for (let x = -4.2; x < 4.6; x += cabinet) {
    add(fixed, new RoundedBoxGeometry(cabinet - 0.03, 0.82, 0.6, 2, 0.015), walls, x, 0.47, wall - 0.3)
  }
  add(fixed, new BoxGeometry(9.2, 0.05, 0.66), black, 0, 0.92, wall - 0.33)

  // Shelves, lit from behind. The lowest is high enough to leave his head against the bare wall below it.
  const shelfWidth = 4.3
  const shelfHeight = 1.8
  const shelfGap = 0.5
  for (let i = 0; i < 3; i++) {
    const y = shelfHeight + i * shelfGap
    add(fixed, new BoxGeometry(shelfWidth, 0.045, 0.3), black, 0, y, wall - 0.16)
    if (i < 2) add(fixed, new PlaneGeometry(shelfWidth, shelfGap), glow(0.12, 0.7), 0, y + shelfGap / 2, wall - 0.03)
  }
  for (const x of [-shelfWidth / 2, -shelfWidth / 6, shelfWidth / 6, shelfWidth / 2]) {
    add(fixed, new BoxGeometry(0.045, shelfGap * 2 + 0.045, 0.3), black, x, shelfHeight + shelfGap, wall - 0.16)
  }

  const shapes: BufferGeometry[] = [WINE_BOTTLE, SPIRIT_BOTTLE, DECANTER, WINE_BOTTLE, TUMBLER, SPIRIT_BOTTLE].map(
    (profile) => lathe(profile, 14),
  )
  const finishes = [black, gray, black, chrome, silver, black, white]
  // A repeating but uneven line-up, so it never looks machine-placed.
  const uneven = (n: number) => (Math.sin(n * 12.9898) * 43758.5453) % 1
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 30; i++) {
      const n = row * 30 + i
      const x = -shelfWidth / 2 + 0.12 + i * 0.14 + uneven(n) * 0.025
      const nearPost = Math.abs(Math.abs(x) - shelfWidth / 6) < 0.07
      if (nearPost || (n * 7) % 11 === 3) continue
      const mesh = add(fixed, shapes[(n * 5 + row) % shapes.length], finishes[(n * 3 + row) % finishes.length])
      mesh.position.set(x, shelfHeight + 0.023 + row * shelfGap, wall - 0.17 + uneven(n + 0.5) * 0.04)
      mesh.scale.setScalar(1.05 + uneven(n + 0.25) * 0.12)
    }
  }

  // Fridge on one side, dark because small screens put text over it; cooker hood on the other
  add(fixed, new RoundedBoxGeometry(0.96, 2.2, 0.74, 4, 0.05), denim, 3.2, 1.1, wall - 0.4)
  add(fixed, new BoxGeometry(0.94, 0.014, 0.02), hole, 3.2, 1.42, wall - 0.775)
  for (const [y, height] of [[1.72, 0.4], [1.02, 0.6]]) {
    rod(fixed, [2.84, y - height / 2, wall - 0.82], [2.84, y + height / 2, wall - 0.82], 0.018, gray)
  }
  const hood = add(fixed, new CylinderGeometry(0.2, 0.72, 0.42, 4, 1), silver, -3.05, 2.02, wall - 0.36)
  hood.rotation.y = Math.PI / 4
  hood.scale.z = 0.75
  add(fixed, new BoxGeometry(0.3, 2.2, 0.28), silver, -3.05, 3.3, wall - 0.2)
  add(fixed, new CylinderGeometry(0.13, 0.12, 0.17, 20), chrome, -2.88, 1.03, wall - 0.34)
  add(fixed, new CylinderGeometry(0.1, 0.1, 0.24, 20), black, -3.24, 1.06, wall - 0.34)

  // Two lamps over the counter, each with a cone of lit air below it. What the light lands on is barLight in shaders.ts.
  const power = BAR_LAMPS.map(() => ({ value: 1 }))
  BAR_LAMPS.forEach(([x, y, z], i) => {
    rod(fixed, [x, 4.4, z], [x, y + 0.23, z], 0.008, white)
    add(fixed, lathe([[0.21, 0], [0.2, 0.06], [0.14, 0.14], [0.05, 0.18], [0.03, 0.25], [0, 0.25]]), white, x, y + 0.01, z)
    add(fixed, new SphereGeometry(0.085, 16, 12), glow(1, 1, power[i]), x, y, z)
    const drop = y - COUNTER_HEIGHT
    const cone = new CylinderGeometry(0.17, drop * BEAM_SPREAD * 0.92, drop, 48, 1, true)
    add(fixed, cone, beam(power[i]), x, y - drop / 2, z)
  })

  const kitchen = bake(fixed)
  shapes.forEach((shape) => shape.dispose())
  const drinker = createDrinker(surfaces, SEAT_HEIGHT)
  const school = createSchool(surfaces)
  const flicker = createFlicker(BAR_LAMPS.length)
  kitchen.add(drinker.group, school.group)
  return {
    group: kitchen,
    attend: drinker.attend,
    slapped: drinker.slapped,
    /** Lights up the cushion of the free seat, 0-1. */
    lightSeat(amount: number) {
      seatLight.value = amount
    },
    animate(time: number) {
      drinker.breathe(time)
      school.swim(time)
    },
    /** Returns how bright each bar lamp is, for the surfaces they shine on. */
    flicker(time: number) {
      const levels = flicker(time)
      levels.forEach((level, i) => {
        power[i].value = level
      })
      return levels
    },
  }
}
