import { CatmullRomCurve3, Group, MathUtils, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { add, type Point, rod, type Surfaces } from './kit'
import { createNeckBend, neckDistance } from './neck'
import { blend, limb, sculpt } from './sculpt'

/*
 * The man's head, modeled on Long. It faces +z, centered on the skull, in
 * meters; his left is +x. Up close a dot is about 3 mm wide, so nothing
 * smaller than that is worth modeling.
 */

/** Where the hair parts, 3/7 across from his left, and how high the hairline is there. */
const PART = { x: 0.027, y: 0.092 }
/** How far below the middle of his skull the hair at the back reaches. */
const TAIL_END = 0.107
/** Middle of his left eye. The right one mirrors it. */
export const EYE = { x: 0.032, y: 0.004 }
/** Rounded rectangles, measured from the middle of a lens to its edge. */
const LENS = { x: 0.035, y: 0.001, z: 0.103, width: 0.029, height: 0.0215, corner: 0.012 }

const ellipsoid = (x: number, y: number, z: number, [rx, ry, rz]: Point) =>
  (Math.hypot(x / rx, y / ry, z / rz) - 1) * Math.min(rx, ry, rz)

const jaw = limb([0, -0.098, 0.056, 0.021], [0.04, -0.062, 0.018, 0.028])
const cheek = limb([0.04, -0.022, 0.05, 0.026], [0.03, -0.05, 0.052, 0.023])
const bridge = limb([0, 0.008, 0.083, 0.008], [0, -0.032, 0.097, 0.012])
const nostril = limb([0.011, -0.036, 0.09, 0.008], [0.012, -0.036, 0.086, 0.008])
const lips = limb([0, -0.066, 0.082, 0.009], [0.014, -0.065, 0.075, 0.007])

function faceDistance(x: number, y: number, z: number) {
  const side = Math.abs(x)
  let head = ellipsoid(x, y - 0.03, z + 0.008, [0.076, 0.094, 0.094])
  head = blend(head, ellipsoid(x, y + 0.03, z - 0.022, [0.063, 0.082, 0.064]), 0.03)
  head = blend(head, jaw(side, y, z), 0.03)
  head = blend(head, cheek(side, y, z), 0.025)
  head = blend(head, bridge(side, y, z), 0.014)
  head = blend(head, nostril(side, y, z), 0.008)
  return blend(head, lips(side, y, z), 0.01)
}

/** Middle of the cheek that gets slapped: his left. */
export const CHEEK = { x: 0.05, y: -0.048, z: 0.054 }
/** The front of the face at a point, moved `out` toward the viewer. */
function onFace(x: number, y: number, out = 0): Vector3 {
  let z = 0.13
  while (z > 0 && faceDistance(x, y, z) > 0) z -= 0.0005
  return new Vector3(x, y, z + out)
}

/** His head and neck in one piece, so the jaw runs into the throat. */
const skinDistance = (x: number, y: number, z: number) => blend(faceDistance(x, y, z), neckDistance(x, y, z), 0.022)

/** Hair that falls away to both sides of the part, with the forehead showing below it, and grows out down the back of his neck. */
function hairDistance(x: number, y: number, z: number) {
  const away = x - PART.x
  // Seven tenths of it sweeps to his right, the rest to his left.
  const reach = away < 0 ? -away / 0.1 : away / 0.055
  const volume = 0.018 * Math.min(1, Math.abs(away) / 0.022)
  const strands = 0.0028 * Math.sin(away * 210 + Math.sign(away) * (y * 70 - z * 45))
  const front = MathUtils.smoothstep(z, -0.05, 0.03)
  const shell = ellipsoid(x, y - 0.034, z + 0.012, [0.083, 0.104, 0.106]) - volume * (0.35 + 0.65 * front) - strands

  const hairline = PART.y - 0.074 * Math.pow(reach, 1.35) + 0.004 * Math.sin(away * 260)
  const forehead = Math.min(z - 0.022, hairline - y)
  const ears = Math.min(z + 0.022, -0.004 - y)
  const top = Math.max(shell, forehead, ears, -0.075 - y)
  if (y > 0.02 || z > 0) return top

  // A very short mullet: it hugs the neck, thins out, and ends in uneven wisps that kick out a little.
  const down = MathUtils.smoothstep(-y, 0.04, TAIL_END)
  const kick = 0.006 * MathUtils.smoothstep(-y, TAIL_END - 0.03, TAIL_END)
  const wisps = 0.0024 * Math.sin(x * 260 + y * 45)
  const tail = skinDistance(x, y, z) - MathUtils.lerp(0.017, 0.007, down) - kick - wisps
  const ends = -TAIL_END + 0.007 * Math.sin(x * 150 + 0.8) + 0.004 * Math.sin(x * 340) - y
  const behindEars = z + 0.026 + 0.5 * Math.max(0, -0.04 - y)
  return blend(top, Math.max(tail, ends, behindEars, y), 0.014)
}

function lensFrame(side: number) {
  const { x, y, z, width, height, corner } = LENS
  const points: Vector3[] = []
  for (const [cx, cy, start] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
    for (let i = 0; i <= 4; i++) {
      const angle = (start + i / 4) * (Math.PI / 2)
      const px = cx * (width - corner) + Math.cos(angle) * corner
      const py = cy * (height - corner) + Math.sin(angle) * corner
      // The outer edges bend back around the face.
      points.push(new Vector3(side * (x + px), y + py, z - Math.max(0, px + 0.01) * 0.28))
    }
  }
  return new TubeGeometry(new CatmullRomCurve3(points, true, 'catmullrom', 0.2), 72, 0.0031, 6, true)
}

export function createHead({ black, skin, hair, white, hole }: Surfaces) {
  const head = new Group()
  // Turn first, then nod.
  head.rotation.order = 'YXZ'
  const flesh = sculpt(skinDistance, [-0.1, -0.2, -0.16], [0.1, 0.14, 0.13], 0.005)
  const locks = sculpt(hairDistance, [-0.12, -0.15, -0.15], [0.12, 0.17, 0.13], 0.005)
  add(head, flesh, skin)
  add(head, locks, hair)
  const bendNeck = createNeckBend([flesh, locks])

  const irises: Group[] = []
  const eyes: Group[] = []
  const brows = new Group()
  head.add(brows)
  const lids: Group = new Group()
  head.add(lids)
  for (const side of [-1, 1]) {
    const ear = add(head, new SphereGeometry(1, 14, 12), skin, side * 0.079, -0.012, -0.004)
    ear.scale.set(0.012, 0.031, 0.019)
    ear.rotation.y = side * -0.3

    // Almond shaped: flat along the top and tilting up a little at the outer corner.
    const eye = new Group()
    eye.position.copy(onFace(side * EYE.x, EYE.y, -0.001))
    eye.rotation.set(0, side * 0.25, side * 0.1)
    head.add(eye)
    eyes.push(eye)
    add(eye, new SphereGeometry(1, 18, 12), white).scale.set(0.0145, 0.0062, 0.004)
    const iris = new Group()
    eye.add(iris)
    add(iris, new SphereGeometry(1, 14, 12), hole, 0, 0.0008, 0.0025).scale.set(0.0062, 0.0062, 0.003)
    irises.push(iris)
    const lash = [[-0.0155, -0.001], [-0.007, 0.0055], [0.003, 0.0066], [0.016, 0.002]].map(
      ([x, y]) => new Vector3(side * x, y, 0.004 - Math.abs(x) * 0.15),
    )
    add(eye, new TubeGeometry(new CatmullRomCurve3(lash), 16, 0.0019, 6), hole)

    const lid = add(lids, new SphereGeometry(1, 16, 12), skin)
    lid.position.copy(eye.position)
    lid.rotation.copy(eye.rotation)
    lid.scale.set(0.0165, 0.0075, 0.0085)

    // Fairly straight brows, just above the glasses
    const brow = [[0.015, 0.0285], [0.032, 0.0335], [0.052, 0.0295]].map(([x, y]) => onFace(side * x, y, 0.001))
    add(brows, new TubeGeometry(new CatmullRomCurve3(brow), 16, 0.0036, 6), black)

    add(head, lensFrame(side), hole)
    const hinge: Point = [side * (LENS.x + LENS.width), LENS.y + 0.01, LENS.z - 0.011]
    rod(head, hinge, [side * 0.083, 0.008, 0.0], 0.0028, hole)
  }
  rod(head, [-0.007, LENS.y + 0.006, LENS.z + 0.001], [0.007, LENS.y + 0.006, LENS.z + 0.001], 0.003, hole)

  // At rest, neither smiling nor frowning
  const mouth = [-0.024, -0.012, 0, 0.012, 0.024].map((x) => onFace(x, -0.0655 - x ** 2 * 1.5, 0.0005))
  const closedMouth = add(head, new TubeGeometry(new CatmullRomCurve3(mouth), 20, 0.0021, 6), hole)
  // Open in surprise
  const gasp = add(head, new SphereGeometry(1, 20, 14), hole)
  gasp.position.copy(onFace(0, -0.071, -0.001))
  gasp.visible = false
  let surprise = 0

  const local = new Vector3()
  return {
    group: head,
    /** Keeps the bottom of his neck in his collar, wherever the head has gone. */
    joinTo(collar: Vector3, collarLean: number) {
      bendNeck(collar, collarLean, head.position, head.quaternion)
    },
    blink(closed: boolean) {
      lids.visible = closed && surprise === 0
    },
    /** `amount` runs from 0, calm, to 1: wide eyes, small pupils, raised brows and an open mouth. */
    surprise(amount: number) {
      surprise = amount
      if (amount > 0) lids.visible = false
      const wide = 1 + 0.95 * amount
      for (const eye of eyes) eye.scale.y = wide
      // Undoes the stretch, so the pupils stay round.
      for (const iris of irises) iris.scale.set(1 - 0.25 * amount, (1 - 0.25 * amount) / wide, 1)
      brows.position.set(0, 0.013 * amount, 0.001 * amount)
      closedMouth.visible = amount < 0.3
      gasp.visible = !closedMouth.visible
      gasp.scale.set(0.007 + 0.005 * amount, 0.004 + 0.012 * amount, 0.006)
    },
    /** Turns his eyes toward a point in the room, as far as eyes turn. */
    lookAt(point: Vector3) {
      head.updateWorldMatrix(true, false)
      head.worldToLocal(local.copy(point))
      const x = MathUtils.clamp((local.x / Math.max(0.2, local.z)) * 0.014, -0.0055, 0.0055)
      for (const iris of irises) iris.position.x = x
    },
  }
}
