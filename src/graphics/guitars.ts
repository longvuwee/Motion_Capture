import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  RingGeometry,
  type ShaderMaterial,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { add, bake, rod, type Surfaces } from './kit'

type Outline = [x: number, y: number][]

/*
 * A guitar stands upright, facing +z, with the middle of its body at the
 * origin. Sizes are in meters. Outlines run clockwise from the neck.
 */
const BRIDGE = -0.1

const DOUBLE_CUT: Outline = [
  [0.035, 0.12], [0.068, 0.1], [0.108, 0.178], [0.146, 0.135], [0.12, 0.04], [0.165, -0.08], [0.14, -0.185],
  [0, -0.222], [-0.135, -0.19], [-0.162, -0.1], [-0.118, 0.03], [-0.156, 0.17], [-0.122, 0.222], [-0.064, 0.115],
  [-0.035, 0.125],
]
const SINGLE_CUT: Outline = [
  [0.036, 0.1], [0.064, 0.088], [0.11, 0.142], [0.138, 0.09], [0.106, 0.02], [0.168, -0.1], [0.13, -0.205],
  [0, -0.238], [-0.13, -0.205], [-0.168, -0.1], [-0.106, 0.02], [-0.138, 0.115], [-0.1, 0.178], [-0.036, 0.168],
]
const FLYING_V: Outline = [
  [0.04, 0.17], [0.215, -0.3], [0.125, -0.325], [0.014, -0.1], [-0.014, -0.1], [-0.125, -0.325], [-0.215, -0.3],
  [-0.04, 0.17],
]
const DREADNOUGHT: Outline = [
  [0.036, 0.226], [0.1, 0.216], [0.146, 0.15], [0.124, 0.03], [0.198, -0.13], [0.15, -0.238], [0, -0.262],
  [-0.15, -0.238], [-0.198, -0.13], [-0.124, 0.03], [-0.146, 0.15], [-0.1, 0.216], [-0.036, 0.226],
]
const PICKGUARD: Outline = [
  [0.04, 0.095], [0.075, 0.06], [0.082, -0.03], [0.108, -0.105], [0.072, -0.14], [0.02, -0.06], [-0.06, -0.07],
  [-0.07, 0.05], [-0.04, 0.09],
]
/** Headstocks start at the nut. */
const INLINE_HEAD: Outline = [
  [0.022, 0], [0.024, 0.1], [0.022, 0.138], [0.034, 0.16], [0.012, 0.186], [-0.03, 0.182], [-0.046, 0.15],
  [-0.046, 0.04], [-0.022, 0],
]
const PAIRED_HEAD: Outline = [
  [0.022, 0], [0.036, 0.04], [0.042, 0.15], [0.016, 0.172], [0, 0.16], [-0.016, 0.172], [-0.042, 0.15], [-0.036, 0.04],
  [-0.022, 0],
]

interface GuitarStyle {
  outline: Outline
  /** Straight edges instead of curves. */
  angular?: boolean
  acoustic?: boolean
  head: 'inline' | 'paired'
  body: ShaderMaterial
  /** Pickguard, bridge and rosette. */
  trim: ShaderMaterial
  plain?: boolean
  neck: ShaderMaterial
  /** Bridge to nut. A bass is longer. */
  scaleLength?: number
}

function slab(outline: Outline, depth: number, angular = false, bevel = 0.008) {
  const points = angular
    ? outline.map(([x, y]) => new Vector2(x, y))
    : new CatmullRomCurve3(
        outline.map(([x, y]) => new Vector3(x, y, 0)),
        true,
      )
        .getPoints(72)
        .map(({ x, y }) => new Vector2(x, y))
  const geometry = new ExtrudeGeometry(new Shape(points), {
    depth: depth - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
  })
  return geometry.translate(0, 0, bevel - depth / 2)
}

function createGuitar({ black, chrome, white, hole }: Surfaces, style: GuitarStyle): Group {
  const { outline, angular, acoustic, plain, head, body, trim, neck, scaleLength = 0.65 } = style
  const guitar = new Group()
  const depth = acoustic ? 0.11 : 0.045
  const face = depth / 2
  const nut = BRIDGE + scaleLength

  add(guitar, slab(outline, depth, angular), body)

  if (acoustic) {
    add(guitar, new CylinderGeometry(0.05, 0.05, 0.004, 28), hole, 0, 0.055, face).rotation.x = Math.PI / 2
    add(guitar, new RingGeometry(0.054, 0.066, 32), trim, 0, 0.055, face + 0.003)
    add(guitar, new BoxGeometry(0.16, 0.026, 0.012), trim, 0, BRIDGE - 0.02, face + 0.004)
  } else {
    if (!plain) add(guitar, slab(PICKGUARD, 0.006, false, 0.001), trim, 0, 0, face + 0.003)
    for (const y of [0.045, -0.035]) {
      add(guitar, new RoundedBoxGeometry(0.078, 0.034, 0.014, 2, 0.006), plain ? trim : chrome, 0, y, face + 0.01)
    }
    add(guitar, new BoxGeometry(0.084, 0.024, 0.016), chrome, 0, BRIDGE, face + 0.008)
    const knobs: Outline = angular ? [[0.09, -0.15], [0.115, -0.2]] : [[0.1, -0.08], [0.098, -0.13], [0.075, -0.165]]
    for (const [x, y] of knobs) {
      add(guitar, new CylinderGeometry(0.012, 0.014, 0.018, 14), chrome, x, y, face + 0.014).rotation.x = Math.PI / 2
    }
  }

  // Neck, frets and headstock
  const heel = acoustic ? 0.11 : 0.075
  const middle = (heel + nut) / 2
  add(guitar, new BoxGeometry(0.044, nut - heel, 0.024), neck, 0, middle, face - 0.004)
  add(guitar, new BoxGeometry(0.048, nut - heel, 0.008), black, 0, middle, face + 0.011)
  for (let fret = 1; fret <= 15; fret++) {
    const y = BRIDGE + scaleLength / 2 ** (fret / 12)
    if (y > heel) add(guitar, new BoxGeometry(0.046, 0.0035, 0.003), chrome, 0, y, face + 0.016)
    if (y > heel && [3, 5, 7, 9, 12].includes(fret)) {
      add(guitar, new BoxGeometry(0.016, 0.01, 0.003), white, 0, y + 0.015, face + 0.016)
    }
  }
  add(guitar, new BoxGeometry(0.048, 0.008, 0.014), white, 0, nut, face + 0.012)
  add(guitar, slab(head === 'inline' ? INLINE_HEAD : PAIRED_HEAD, 0.02, false, 0.003), neck, 0, nut, face - 0.004)
  for (let peg = 0; peg < 6; peg++) {
    const side = head === 'paired' && peg > 2 ? 1 : -1
    const y = nut + (head === 'inline' ? 0.035 + peg * 0.022 : 0.045 + (peg % 3) * 0.042)
    add(guitar, new CylinderGeometry(0.005, 0.005, 0.012, 8), chrome, side * 0.026, y, face + 0.01).rotation.x = Math.PI / 2
    add(guitar, new SphereGeometry(0.011, 8, 6), chrome, side * 0.062, y, face - 0.004)
  }
  return guitar
}

/** Three guitars hung on a wall and two on stands beside an amp. Built facing +z, centered on x. */
export function createGuitarCorner(surfaces: Surfaces): Group {
  const { black, chrome, gray, silver, white, glow } = surfaces
  const corner = new Group()

  const hung: [x: number, y: number, tilt: number, style: GuitarStyle][] = [
    [-1.02, 1.86, 0.03, { outline: DOUBLE_CUT, head: 'inline', body: white, trim: black, neck: silver }],
    [0, 1.98, 0, { outline: FLYING_V, angular: true, plain: true, head: 'paired', body: black, trim: white, neck: gray }],
    [1.02, 1.86, -0.03, { outline: SINGLE_CUT, plain: true, head: 'paired', body: silver, trim: black, neck: black }],
  ]
  for (const [x, y, tilt, style] of hung) {
    const guitar = createGuitar(surfaces, style)
    guitar.position.set(x, y, 0.1)
    guitar.rotation.z = tilt
    guitar.scale.setScalar(1.2)
    corner.add(guitar)
    // The hook it hangs from
    const nut = y + (BRIDGE + 0.65) * 1.2
    const hook = x - Math.sin(tilt) * (nut - y)
    add(corner, new RoundedBoxGeometry(0.07, 0.13, 0.03, 2, 0.01), black, hook, nut + 0.04, 0.015)
    for (const side of [-0.036, 0.036]) rod(corner, [hook + side, nut + 0.03, 0.02], [hook + side, nut + 0.05, 0.17], 0.009, black)
  }

  const standing: [x: number, turn: number, style: GuitarStyle][] = [
    [-0.55, 0.16, { outline: DREADNOUGHT, acoustic: true, head: 'paired', body: silver, trim: black, neck: gray }],
    [0.46, -0.14, { outline: DOUBLE_CUT, head: 'inline', body: black, trim: white, neck: white, scaleLength: 0.76 }],
  ]
  for (const [x, turn, style] of standing) {
    const spot = new Group()
    spot.position.set(x, 0, 0.72)
    spot.rotation.y = turn
    corner.add(spot)

    const guitar = createGuitar(surfaces, style)
    guitar.position.set(0, 0.46, 0)
    guitar.rotation.x = -0.2
    guitar.scale.setScalar(1.2)
    spot.add(guitar)

    // Stand: two front feet, a back foot, a cradle and a post up to the neck
    rod(spot, [0, 0.95, -0.2], [0, 0.2, -0.08], 0.013, chrome)
    rod(spot, [0, 0.62, -0.15], [0, 0.01, -0.42], 0.013, chrome)
    for (const side of [-1, 1]) {
      rod(spot, [0, 0.24, -0.08], [side * 0.25, 0.01, 0.16], 0.013, chrome)
      rod(spot, [0, 0.2, -0.07], [side * 0.11, 0.16, -0.02], 0.012, chrome)
      rod(spot, [side * 0.11, 0.16, -0.02], [side * 0.11, 0.17, 0.17], 0.017, black)
      rod(spot, [side * 0.11, 0.16, 0.16], [side * 0.11, 0.23, 0.18], 0.017, black)
    }
  }

  // Amp
  const amp = new Group()
  amp.position.set(-1.6, 0, 0.55)
  amp.rotation.y = 0.24
  corner.add(amp)
  add(amp, new RoundedBoxGeometry(0.68, 0.62, 0.32, 3, 0.03), black, 0, 0.35, 0)
  add(amp, new BoxGeometry(0.58, 0.4, 0.02), silver, 0, 0.27, 0.16)
  for (let i = 0; i < 9; i++) add(amp, new BoxGeometry(0.58, 0.008, 0.024), black, 0, 0.1 + i * 0.043, 0.162)
  add(amp, new BoxGeometry(0.58, 0.07, 0.02), chrome, 0, 0.55, 0.16)
  for (let i = 0; i < 6; i++) {
    add(amp, new CylinderGeometry(0.018, 0.018, 0.03, 12), black, -0.2 + i * 0.068, 0.55, 0.18).rotation.x = Math.PI / 2
  }
  add(amp, new SphereGeometry(0.022, 10, 8), glow(1, 1), 0.235, 0.55, 0.175)
  add(amp, new BoxGeometry(0.2, 0.025, 0.05), chrome, 0, 0.68, 0)
  for (const x of [-0.26, 0.26]) add(amp, new CylinderGeometry(0.03, 0.03, 0.05, 10), black, x, 0.025, 0)
  // The lead, left lying on the floor
  const lead = [[-1.3, 0.62], [-1.12, 0.84], [-0.9, 0.86], [-0.84, 0.7], [-0.5, 0.52], [-0.1, 0.6], [0, 0.84], [0.18, 0.86], [0.42, 0.66]]
  lead.slice(1).forEach(([x, z], i) => rod(corner, [lead[i][0], 0.012, lead[i][1]], [x, 0.012, z], 0.011, black))

  return bake(corner)
}
