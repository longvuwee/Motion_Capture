import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, Group, MathUtils, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { add, type Point, type Surfaces } from './kit'
import { type Ball, blend, limb, sculpt } from './sculpt'

/*
 * The man's button-up shirt, with his back and arms inside it. It is sculpted once,
 * slumped over the counter, and then bent into a second shape where he sits
 * up. Both have the same vertices, so he can move smoothly between them.
 * Same axes as drinker.ts: he faces +z, his left is +x.
 */

/** From hips to collar: how far each level reaches to the side, and to the front and back. */
const BUILD: [width: number, depth: number][] = [
  [0.17, 0.116], [0.166, 0.112], [0.156, 0.103], [0.152, 0.1], [0.156, 0.102], [0.136, 0.092], [0.066, 0.062],
]

interface Posture {
  /** Height and depth of the middle of his body at each level of BUILD. Spaced alike in both postures, so the cloth doesn't stretch. */
  spine: [y: number, z: number][]
  /** His left arm; the right one mirrors it. */
  elbow: Point
  wrist: Point
}

const SLUMPED: Posture = {
  spine: [[0.8, -0.02], [0.9, -0.035], [1.0, -0.035], [1.1, -0.005], [1.2, 0.05], [1.285, 0.115], [1.35, 0.18]],
  elbow: [0.345, 1.13, 0.36],
  wrist: [0.15, 1.1, 0.58],
}
const UPRIGHT: Posture = {
  spine: [[0.8, -0.02], [0.9, -0.035], [1.0, -0.04], [1.104, -0.035], [1.217, -0.015], [1.322, 0.015], [1.405, 0.055]],
  elbow: [0.33, 1.125, 0.262],
  wrist: [0.14, 1.1, 0.51],
}

/** Where his shoulder is while he slumps. */
const SHOULDER: Ball = [0.176, 1.298, 0.16, 0.062]
const HEM = 0.865

/** The seam where the shoulders of the shirt are sewn on, and how high it sits. */
const YOKE_SEAM = 1.262

/** How far down from the collar the shirt is open. */
const OPEN = 0.05

const SAMPLES = 24

/** The line through the middle of his body, to measure from and to bend. */
function createSpine({ spine }: Posture) {
  const middle = new CatmullRomCurve3(spine.map(([y, z]) => new Vector3(0, y, z)))
  const build = new CatmullRomCurve3(BUILD.map(([width, depth]) => new Vector3(width, depth, 0)))
  const samples = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const { y, z } = middle.getPoint(i / SAMPLES)
    const { x: width, y: depth } = build.getPoint(i / SAMPLES)
    const tangent = middle.getTangent(i / SAMPLES)
    return { y, z, width, depth, angle: Math.atan2(tangent.z, tangent.y) }
  })

  const at = (level: number) => {
    const i = Math.min(SAMPLES - 1, Math.floor(level))
    const t = level - i
    const [a, b] = [samples[i], samples[i + 1]]
    const mix = (key: keyof typeof a) => a[key] + (b[key] - a[key]) * t
    return { y: mix('y'), z: mix('z'), width: mix('width'), depth: mix('depth'), angle: mix('angle') }
  }

  /** The level closest to a point, from 0 at the hips to SAMPLES at the collar. */
  const levelOf = (y: number, z: number) => {
    let level = 0
    let closest = Infinity
    for (let i = 0; i < SAMPLES; i++) {
      const a = samples[i]
      const dy = samples[i + 1].y - a.y
      const dz = samples[i + 1].z - a.z
      const t = Math.min(1, Math.max(0, ((y - a.y) * dy + (z - a.z) * dz) / (dy * dy + dz * dz)))
      const distance = (y - a.y - dy * t) ** 2 + (z - a.z - dz * t) ** 2
      if (distance >= closest) continue
      closest = distance
      level = i + t
    }
    return level
  }

  return { at, levelOf, top: samples[SAMPLES] }
}

const slumped = createSpine(SLUMPED)
const upright = createSpine(UPRIGHT)

/** How far a point is from his back, chest and belly. */
function trunk(x: number, y: number, z: number) {
  const { y: middleY, z: middleZ, width, depth, angle } = slumped.at(slumped.levelOf(y, z))
  const up = (y - middleY) * Math.cos(angle) + (z - middleZ) * Math.sin(angle)
  const out = (z - middleZ) * Math.cos(angle) - (y - middleY) * Math.sin(angle)
  const reach = Math.sqrt((x / width) ** 2 + (out / depth) ** 2)
  const slope = Math.sqrt((x / width ** 2) ** 2 + (out / depth ** 2) ** 2)
  const side = slope > 0 ? (reach * (reach - 1)) / slope : -depth
  return Math.max(side, Math.abs(up) - 0.01)
}

/** Carries a point along as he straightens his back. */
function straighten(point: Vector3) {
  const level = slumped.levelOf(point.y, point.z)
  const from = slumped.at(level)
  const to = upright.at(level)
  const turn = to.angle - from.angle
  const dy = point.y - from.y
  const dz = point.z - from.z
  point.y = to.y + dy * Math.cos(turn) - dz * Math.sin(turn)
  point.z = to.z + dz * Math.cos(turn) + dy * Math.sin(turn)
  return point
}

const upperArm = limb(SHOULDER, [...SLUMPED.elbow, 0.054])
const forearm = limb([...SLUMPED.elbow, 0.054], [...SLUMPED.wrist, 0.038])
/** From the neck out to the shoulder */
const yoke = limb([0, 1.325, 0.15, 0.06], SHOULDER)

const bodyDistance = (x: number, y: number, z: number) => blend(trunk(x, y, z), yoke(Math.abs(x), y, z), 0.08)

/** A point measured from the middle of the collar: up along the neck, and out in front. */
function fromCollar(y: number, z: number) {
  const { angle } = slumped.top
  const dy = y - slumped.top.y
  const dz = z - slumped.top.z
  return { up: dy * Math.cos(angle) + dz * Math.sin(angle), out: dz * Math.cos(angle) - dy * Math.sin(angle) }
}

/** Inside the V below his throat where the shirt is open: negative there. */
function opening(x: number, y: number, z: number) {
  const { up, out } = fromCollar(y, z)
  return Math.max(Math.abs(x) - 0.6 * (up + OPEN), 0.02 - out)
}

/** Inside the hole his neck comes out of: negative there. */
function neckHole(x: number, y: number, z: number) {
  const { up, out } = fromCollar(y, z)
  return Math.max(Math.hypot(x, out) - 0.063, -0.014 - up)
}

function sculptShirt() {
  return sculpt(
    (x, y, z) => {
      const side = Math.abs(x)
      let body = bodyDistance(x, y, z)
      let arm = blend(upperArm(side, y, z), forearm(side, y, z), 0.03)

      // The cloth only matters near the surface.
      if (Math.min(Math.abs(body), Math.abs(arm)) < 0.05) {
        if (z < 0.12) {
          body += 0.005 * Math.exp(-(((y - YOKE_SEAM) / 0.009) ** 2))
          // One pleat hangs from the middle of the yoke and opens out as it falls.
          const hang = MathUtils.smoothstep(YOKE_SEAM - y, 0, 0.03) * MathUtils.smoothstep(y, 0.9, 1.15)
          body += 0.004 * hang * Math.exp(-(((side - 0.018) / 0.008) ** 2))
        }
        const [elbowX, elbowY, elbowZ] = SLUMPED.elbow
        const bunched = Math.max(0, 1 - Math.hypot(side - elbowX, y - elbowY, z - elbowZ) / 0.16)
        arm -= 0.006 * bunched * Math.sin(y * 80 - side * 55 + z * 25)
        body = Math.max(body, Math.min(-opening(x, y, z), body + 0.014), -neckHole(x, y, z))
      }
      return Math.max(blend(body, arm, 0.035), HEM - y)
    },
    [-0.44, 0.83, -0.2],
    [0.44, 1.43, 0.66],
    0.013,
  )
}

/** A sheet of cloth through rows of points. */
function sheet(rows: Vector3[][]) {
  const across = rows[0].length
  const triangles: number[] = []
  for (let row = 0; row < rows.length - 1; row++) {
    for (let i = 0; i < across - 1; i++) {
      const at = row * across + i
      triangles.push(at, at + 1, at + across, at + 1, at + across + 1, at + across)
    }
  }
  const points = rows.flat()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points.flatMap((point) => point.toArray())), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(points.length * 2), 2))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  return geometry
}

/** A point measured from the middle of his body at a level: to his left, up along the spine, and out in front. */
function onBody(level: number, x: number, up: number, out: number) {
  const { y, z, angle } = slumped.at(level)
  return new Vector3(x, y + up * Math.cos(angle) - out * Math.sin(angle), z + up * Math.sin(angle) + out * Math.cos(angle))
}

/** Pushes a point out of the shirt until it is `clear` of the cloth. */
function rest(spot: Vector3, clear: number) {
  const { x, y, z } = spot
  const distance = bodyDistance(x, y, z)
  if (distance >= clear) return
  const step = 0.002
  const away = new Vector3(
    bodyDistance(x + step, y, z) - distance,
    bodyDistance(x, y + step, z) - distance,
    bodyDistance(x, y, z + step) - distance,
  )
  spot.addScaledVector(away.normalize(), clear - distance)
}

/** A folded collar: up around the neck, over, and down to two points that part at his throat. */
function foldCollar() {
  const around = 72
  const drape = [0.2, 0.4, 0.6, 0.8, 1]
  const rows: Vector3[][] = []
  for (let i = 0; i <= around; i++) {
    // From one front edge, around the back, to the other
    const turn = (i / around) * 2 - 1
    const front = Math.abs(turn)
    const angle = Math.PI + turn * (Math.PI - 0.36)
    const [sideways, forward] = [-Math.sin(angle), Math.cos(angle)]
    const place = (radius: number, up: number) => onBody(SAMPLES, sideways * radius * 1.06, up, forward * radius)
    const height = 0.036 - 0.01 * front ** 4
    const row = [place(0.06, -0.012), place(0.0605, height - 0.004), place(0.064, height), place(0.068, height - 0.003)]

    // The flap slides down over the shirt, longest at the points, which spread apart.
    const point = Math.exp(-(((1 - front) / 0.13) ** 2))
    const length = 0.042 + 0.026 * point
    const fall = place(0.4, -1).sub(place(0, 0)).normalize()
    fall.x += 0.45 * point * Math.sign(sideways)
    fall.normalize()
    const spot = row[3].clone()
    const before = new Vector3()
    let travelled = 0
    for (const part of drape) {
      for (let tries = 0; travelled < part * length && tries < 80; tries++) {
        before.copy(spot)
        spot.addScaledVector(fall, 0.002)
        rest(spot, 0.006)
        travelled += spot.distanceTo(before)
      }
      row.push(spot.clone())
    }
    // Turns under, so the edge has some thickness
    rest(spot.addScaledVector(fall, -0.003), 0.001)
    row.push(spot)
    rows.push(row)
  }
  return sheet(rows)
}

/** Finds the front of the shirt at a level. */
function chest(level: number, x: number, lift: number) {
  let out = 0.16
  let spot = onBody(level, x, 0, out)
  while (out > 0.02 && bodyDistance(spot.x, spot.y, spot.z) > 0) spot = onBody(level, x, 0, (out -= 0.001))
  return onBody(level, x, 0, out + lift)
}

/** The strip the buttons are on, from the bottom of the V down to the hem, and the buttons. */
function buttonFront() {
  const top = SAMPLES - 1.2
  const bottom = 3
  const rows = Array.from({ length: 31 }, (_, i) => {
    const level = MathUtils.lerp(top, bottom, i / 30)
    return [[-0.017, -0.004], [-0.015, 0.004], [0.015, 0.004], [0.017, -0.004]].map(([x, lift]) => chest(level, x, lift))
  })
  const buttons = Array.from({ length: 6 }, (_, i) => {
    const level = top - 1 - i * 3
    const button = new CylinderGeometry(0.0065, 0.0065, 0.004, 12)
    const outward = chest(level, 0, 0.02).sub(chest(level, 0, 0)).normalize()
    button.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), outward))
    const { x, y, z } = chest(level, 0, 0.006)
    return button.translate(x, y, z)
  })
  return { strip: sheet(rows), buttons: mergeGeometries(buttons) }
}

/** The seam across his shoulders and the pleat below it, drawn as thin dark lines on the back. */
function backSeams() {
  const behind = (x: number, y: number) => {
    let z = -0.2
    while (z < 0.2 && bodyDistance(x, y, z) > 0) z += 0.001
    return new Vector3(x, y, z - 0.002)
  }
  const across = Array.from({ length: 25 }, (_, i) => {
    const x = MathUtils.lerp(-0.15, 0.15, i / 24)
    return [behind(x, YOKE_SEAM - 0.003), behind(x, YOKE_SEAM + 0.003)]
  })
  const pleats = [-0.018, 0.018].map((x) =>
    sheet(Array.from({ length: 20 }, (_, i) => {
      const down = i / 19
      const y = MathUtils.lerp(YOKE_SEAM, 0.98, down)
      const half = 0.0028 * (1 - down)
      return [behind(x * (1 + 0.3 * down) - half, y), behind(x * (1 + 0.3 * down) + half, y)]
    })),
  )
  return mergeGeometries([sheet(across), ...pleats])
}

/** What shows of his chest in the V. */
function sculptChest() {
  const { y, z } = slumped.top
  const [from, to] = [-0.03, 0.0].map((up): Ball => [...onBody(SAMPLES, 0, up, 0).toArray(), 0.05])
  const throat = limb(from, to)
  return sculpt(
    (px, py, pz) => {
      const chest = blend(bodyDistance(px, py, pz) + 0.008, throat(px, py, pz), 0.02)
      // Highest in the middle, so none of it shows beside the neck when he turns
      const top = fromCollar(py, pz).up + 0.016 - Math.max(0, 0.034 - Math.abs(px))
      return Math.max(chest, top, opening(px, py, pz) - 0.012)
    },
    [-0.08, y - 0.12, z - 0.04],
    [0.08, y + 0.03, z + 0.09],
    0.007,
  )
}

/** The band at the end of each sleeve */
function cuffs() {
  const wrist = new Vector3(...SLUMPED.wrist)
  const along = new Vector3(...SLUMPED.elbow).sub(wrist).normalize()
  return mergeGeometries(
    [-1, 1].map((side) => {
      const cuff = new CylinderGeometry(0.049, 0.045, 0.055, 24, 3)
      const direction = new Vector3(along.x * side, along.y, along.z)
      cuff.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction))
      return cuff.translate(wrist.x * side, wrist.y, wrist.z)
    }),
  )
}

/** Moves points along with a bone, from where it was to where it goes. */
function follow(from: [Vector3, Vector3], to: [Vector3, Vector3]) {
  const turn = new Quaternion().setFromUnitVectors(
    from[1].clone().sub(from[0]).normalize(),
    to[1].clone().sub(to[0]).normalize(),
  )
  return (point: Vector3) => point.sub(from[0]).applyQuaternion(turn).add(to[0])
}

type Move = (point: Vector3) => Vector3

/** Each point goes with whatever part of him it is on, and is shared between them near the seams. */
function createMove(): Move {
  const shoulder = new Vector3(SHOULDER[0], SHOULDER[1], SHOULDER[2])
  const elbow = new Vector3(...SLUMPED.elbow)
  const newElbow = new Vector3(...UPRIGHT.elbow)
  const moveUpperArm = follow([shoulder, elbow], [straighten(shoulder.clone()), newElbow])
  const moveForearm = follow([elbow, new Vector3(...SLUMPED.wrist)], [newElbow, new Vector3(...UPRIGHT.wrist)])
  const sum = new Vector3()
  return (point) => {
    const mirror = Math.sign(point.x) || 1
    const x = Math.abs(point.x)
    const { y, z } = point
    sum.set(0, 0, 0)
    let total = 0
    const share = (distance: number, move: Move) => {
      const weight = Math.exp(-Math.max(0, distance) / 0.02)
      sum.addScaledVector(move(point.set(x, y, z)), weight)
      total += weight
    }
    share(Math.min(trunk(x, y, z), yoke(x, y, z)), straighten)
    share(upperArm(x, y, z), moveUpperArm)
    share(forearm(x, y, z), moveForearm)
    point.copy(sum).divideScalar(total)
    point.x *= mirror
    return point
  }
}

/** Works out where a shape goes when he sits up. Returns a function that puts it anywhere between: 0 is slumped, 1 is sitting up. */
function bendable(geometry: BufferGeometry, move: Move) {
  const { position, normal } = geometry.attributes
  const from = [Float32Array.from(position.array), Float32Array.from(normal.array)]
  const point = new Vector3()
  for (let i = 0; i < position.count; i++) {
    const { x, y, z } = move(point.fromBufferAttribute(position, i))
    position.setXYZ(i, x, y, z)
  }
  geometry.computeVertexNormals()
  const to = [Float32Array.from(position.array), Float32Array.from(normal.array)]
  geometry.computeBoundingSphere()
  // Room to slump without being culled
  if (geometry.boundingSphere) geometry.boundingSphere.radius += 0.2

  return (amount: number) => {
    for (const [n, attribute] of [position, normal].entries()) {
      for (let i = 0; i < from[n].length; i++) attribute.array[i] = from[n][i] + (to[n][i] - from[n][i]) * amount
      attribute.needsUpdate = true
    }
  }
}

export function createShirt({ cloth, white, black, gray, skin }: Surfaces) {
  const group = new Group()
  const withArms = createMove()
  const { strip, buttons } = buttonFront()
  const parts = (
    [
      [sculptShirt(), cloth, withArms],
      [cuffs(), white, withArms],
      [foldCollar(), white, straighten],
      [strip, white, straighten],
      [buttons, black, straighten],
      [backSeams(), gray, straighten],
      [sculptChest(), skin, straighten],
    ] as const
  ).map(([geometry, surface, move]) => {
    add(group, geometry, surface)
    return bendable(geometry, move)
  })

  const wrist = new Vector3()
  const collar = new Vector3()
  const wrists = [new Vector3(...SLUMPED.wrist), new Vector3(...UPRIGHT.wrist)]
  const collars = [slumped.top, upright.top].map(({ y, z }) => new Vector3(0, y, z))

  const shirt = {
    group,
    /** The end of his left sleeve, the middle of his collar, and how far forward the collar leans. */
    wrist,
    collar,
    collarLean: 0,
    /** Blends between the two postures: 0 is slumped, 1 is sitting up. */
    sitUp(amount: number) {
      for (const bend of parts) bend(amount)
      wrist.lerpVectors(wrists[0], wrists[1], amount)
      collar.lerpVectors(collars[0], collars[1], amount)
      shirt.collarLean = MathUtils.lerp(slumped.top.angle, upright.top.angle, amount)
    },
  }
  return shirt
}
