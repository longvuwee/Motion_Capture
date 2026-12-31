import { Group, SphereGeometry, TorusGeometry } from 'three'
import { add, type Surfaces } from './kit'
import { type Ball, blend, limb, sculpt } from './sculpt'

/*
 * A man slumped over the counter, seen from behind. He faces +z with his hips
 * above the origin; sizes are in meters, heights are above the floor.
 */

/** Bodies are wider than they are deep, so torso shapes are measured with x squeezed by this much. */
const WIDTH = 1.5

/** Pelvis, waist, ribs and upper back, curling forward. */
const SPINE: Ball[] = [
  [0, 0.86, -0.02, 0.112],
  [0, 1.02, -0.01, 0.106],
  [0, 1.22, 0.09, 0.134],
  [0, 1.335, 0.21, 0.1],
]
/** Right side; the left mirrors it. */
const SHOULDER: Ball = [0.215, 1.325, 0.22, 0.078]
const ELBOW: Ball = [0.425, 1.12, 0.4, 0.06]
const WRIST: Ball = [0.17, 1.1, 0.64, 0.042]

const HEAD = { y: 1.465, z: 0.41, tilt: 0.85 }

function jacket() {
  const spine = SPINE.slice(1).map((ball, i) => limb(SPINE[i], ball))
  const shoulders = limb([0, 1.35, 0.22, 0.078], SHOULDER)
  const upperArm = limb(SHOULDER, ELBOW)
  const forearm = limb(ELBOW, WRIST)

  return sculpt(
    (x, y, z) => {
      const side = Math.abs(x)
      let torso = Infinity
      for (const part of spine) torso = blend(torso, part(x / WIDTH, y, z), 0.09)
      torso = blend(torso, shoulders(side, y, z), 0.09)
      const arm = blend(upperArm(side, y, z), forearm(side, y, z), 0.03)

      // Creases only matter near the cloth, and skipping them elsewhere halves the work.
      const nearest = Math.min(torso, arm)
      if (Math.abs(nearest) > 0.07) return Math.max(nearest, 0.865 - y)

      // Cloth: a center seam, creases pulled from the armpits, and sleeves bunched at the elbow.
      const back = Math.max(0, 1 - Math.abs(y - 1.06) / 0.2)
      torso -= 0.01 * back * Math.sin(y * 58 + side * 38 + x * 9)
      const armpit = Math.max(0, 1 - Math.hypot(side - 0.2, y - 1.2) / 0.16)
      torso -= 0.011 * armpit * Math.sin((side + y) * 62)
      torso += 0.01 * Math.max(0, 1 - side / 0.018)
      const bunched = Math.max(0, 1 - Math.hypot(side - ELBOW[0], y - ELBOW[1], z - ELBOW[2]) / 0.2)
      const sleeve = arm - 0.01 * bunched * Math.sin(y * 70 - side * 60)

      // The hem hangs a little loose, just above the seat.
      const hem = 0.022 * Math.max(0, 1 - (y - 0.86) / 0.08)
      return Math.max(blend(torso - hem, sleeve, 0.035), 0.865 - y)
    },
    [-0.54, 0.83, -0.24],
    [0.54, 1.5, 0.74],
    0.017,
  )
}

function trousers(seat: number) {
  const pelvis = limb([0, seat + 0.1, -0.02, 0.112], [0, seat + 0.18, -0.02, 0.105])
  const hip: Ball = [0.095, seat + 0.085, 0.0, 0.092]
  const knee: Ball = [0.17, seat + 0.05, 0.4, 0.064]
  const ankle: Ball = [0.13, 0.36, 0.22, 0.045]
  const thigh = limb(hip, knee)
  const shin = limb(knee, ankle)
  return sculpt(
    (x, y, z) => {
      const legs = blend(thigh(Math.abs(x), y, z), shin(Math.abs(x), y, z), 0.03)
      return Math.max(blend(legs, pelvis(x / WIDTH, y, z), 0.05), seat - 0.005 - y - Math.max(0, z - 0.16) * 9)
    },
    [-0.27, 0.28, -0.2],
    [0.27, 0.98, 0.5],
    0.022,
  )
}

/** Hair, brushed back and a little untidy, open at the face. Centered on the skull. */
function hair() {
  return sculpt(
    (x, y, z) => {
      const skull = (Math.hypot(x / 0.087, (y - 0.018) / 0.122, (z + 0.012) / 0.112) - 1) * 0.1
      const strands = 0.005 * Math.sin(x * 95 + Math.sin(y * 40) * 1.5) + 0.004 * Math.sin(y * 70 + x * 50)
      const face = z - 0.045 - Math.max(0, y - 0.05) * 0.9
      const nape = -0.075 - y
      return Math.max(skull - strands, face, nape)
    },
    [-0.12, -0.12, -0.15],
    [0.12, 0.17, 0.14],
    0.01,
  )
}

export function createDrinker({ black, gray, white, cloth, denim }: Surfaces, seat: number) {
  const group = new Group()
  add(group, jacket(), cloth)
  add(group, trousers(seat), denim)
  for (const side of [-1, 1]) {
    const shoe = add(group, new SphereGeometry(0.06, 16, 12), black, side * 0.13, 0.31, 0.26)
    shoe.scale.set(0.75, 0.7, 1.9)
    // Hands folded in front of him
    const hand = add(group, new SphereGeometry(0.045, 14, 10), gray, side * 0.085, 1.1, 0.68)
    hand.scale.set(1.35, 0.75, 1)
  }

  const neck = sculpt(limb([0, 1.33, 0.25, 0.064], [0, HEAD.y - 0.02, HEAD.z - 0.02, 0.056]), [-0.1, 1.25, 0.17], [0.1, 1.55, 0.5], 0.016)
  add(group, neck, gray)

  const collar = add(group, new TorusGeometry(0.069, 0.017, 10, 28), white, 0, 1.405, 0.272)
  collar.rotation.x = Math.PI / 2 + 0.85
  collar.scale.set(1.12, 1, 2)

  const head = new Group()
  head.position.set(0, HEAD.y, HEAD.z)
  head.rotation.x = HEAD.tilt
  group.add(head)
  add(head, new SphereGeometry(1, 24, 18), gray).scale.set(0.076, 0.112, 0.096)
  add(head, new SphereGeometry(0.05, 14, 10), gray, 0, -0.072, 0.045)
  add(head, hair(), black)
  for (const side of [-1, 1]) add(head, new SphereGeometry(1, 12, 10), gray, side * 0.086, -0.012, 0.004).scale.set(0.012, 0.032, 0.02)

  return {
    group,
    /** A slow breath: the head sinks and lifts. */
    breathe(time: number) {
      const breath = Math.sin(time * 1.1)
      head.position.y = HEAD.y + 0.006 * breath
      head.rotation.x = HEAD.tilt - 0.02 * breath
    },
  }
}
