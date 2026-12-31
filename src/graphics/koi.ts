import { BufferAttribute, BufferGeometry, Group, Mesh, Sphere, Vector3 } from 'three'
import type { Surfaces } from './kit'
import { koiFragment } from './shaders'

/** Bones in each spine, nose to tail. */
const JOINTS = 28
/** Half the width of the strip a koi is drawn on, fins included, as a share of its length. */
const HALF_WIDTH = 0.25

export interface Swim {
  /** The loop is a racetrack: half the length of its straights, and the radius of its turns. */
  straight: number
  radius: number
  length: number
  /** Meters per second; negative swims the other way around. */
  speed: number
  /** Where on the loop it begins, in meters. */
  start: number
}

/** A point `distance` along the racetrack, pushed outward by `drift`. */
function track({ straight, radius }: Swim, distance: number, drift: number): [x: number, y: number] {
  const side = straight * 2
  const turn = Math.PI * radius
  const lap = (side + turn) * 2
  let along = ((distance % lap) + lap) % lap
  // The second half of a lap is the first, turned halfway around.
  const flip = along >= lap / 2 ? -1 : 1
  if (flip < 0) along -= lap / 2
  if (along < side) return [flip * (along - straight), flip * -(radius + drift)]
  const angle = (along - side) / radius - Math.PI / 2
  return [flip * (straight + (radius + drift) * Math.cos(angle)), flip * (radius + drift) * Math.sin(angle)]
}

/**
 * A koi with a jointed spine, moving in the plane of its own mesh. Every joint
 * follows the path the head took, so the body curls through turns, and a wave
 * runs down it that is barely there at the head and widest at the tail.
 * Each `seed` has its own markings and timing.
 */
export function createKoi({ material }: Surfaces, swim: Swim, seed: number) {
  const { straight, radius, length, speed, start } = swim
  const beat = { value: 0 }

  const count = (JOINTS + 1) * 2
  const position = new BufferAttribute(new Float32Array(count * 3), 3)
  const uv = new BufferAttribute(new Float32Array(count * 2), 2)
  const normal = new BufferAttribute(new Float32Array(count * 3), 3)
  const triangles: number[] = []
  for (let i = 0; i <= JOINTS; i++) {
    for (const edge of [0, 1]) {
      uv.setXY(i * 2 + edge, 1 - i / JOINTS, edge)
      normal.setXYZ(i * 2 + edge, 0, 0, 1)
    }
    if (i < JOINTS) triangles.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('uv', uv)
  geometry.setAttribute('normal', normal)
  geometry.setIndex(triangles)
  // The mesh stays put while its joints travel, so cull by the whole loop.
  geometry.boundingSphere = new Sphere(new Vector3(), straight + radius + length)

  const mesh = new Mesh(geometry, material(koiFragment, { uSeed: { value: seed }, uBeat: beat }))
  const lap = straight * 4 + Math.PI * 2 * radius
  const mirror = Math.sign(speed)
  const spine = Array.from({ length: JOINTS + 1 }, () => ({ x: 0, y: 0 }))

  return {
    mesh,
    swim(time: number) {
      // Bursts and glides: speed, tail beat and the size of the stroke all rise and fall together.
      const pulse = time * 0.7 + seed * 1.9
      const effort = 1 + 0.4 * Math.cos(pulse)
      const paced = time + (0.4 / 0.7) * Math.sin(pulse)
      const head = start + Math.abs(speed) * paced
      // Small fish beat their tails faster than big ones.
      beat.value = (paced * 4.4) / Math.sqrt(length) + seed * 2
      const stroke = length * (0.55 + 0.45 * effort)

      spine.forEach((joint, i) => {
        const down = i / JOINTS
        const at = head - down * length
        // Wandering belongs to the place, not the fish, so the body snakes through it.
        const place = (at / lap) * Math.PI * 2
        const drift = radius * (0.1 * Math.sin(place * 3 + seed) + 0.06 * Math.sin(place * 5 + seed * 2.3))
        const sway = stroke * (0.012 + 0.028 * down + 0.075 * down ** 2.4) * Math.sin(beat.value - down * 5.6)
        const [x, y] = track(swim, at, drift + sway)
        joint.x = x
        joint.y = y * mirror
      })

      spine.forEach(({ x, y }, i) => {
        const ahead = spine[Math.max(0, i - 1)]
        const behind = spine[Math.min(JOINTS, i + 1)]
        const dx = ahead.x - behind.x
        const dy = ahead.y - behind.y
        const reach = (HALF_WIDTH * length) / (Math.hypot(dx, dy) || 1)
        position.setXYZ(i * 2, x + dy * reach, y - dx * reach, 0)
        position.setXYZ(i * 2 + 1, x - dy * reach, y + dx * reach, 0)
      })
      position.needsUpdate = true
    },
  }
}

/**
 * They stay between the foot rail and the counter front, below the overhang.
 * Each has its own stretch of the counter, listed from its left end on screen
 * to its right, overlapping its neighbors so the whole front has fish passing.
 * Depths differ slightly so they can pass over each other.
 */
const SCHOOL: (Swim & { x: number; y: number; z: number })[] = [
  { x: 3.55, y: 0.56, z: 0.574, straight: 0.6, radius: 0.22, length: 0.6, speed: 0.27, start: 3.4 },
  { x: 2.45, y: 0.58, z: 0.587, straight: 0.85, radius: 0.19, length: 0.56, speed: -0.34, start: 0.3 },
  { x: 1.35, y: 0.6, z: 0.548, straight: 0.9, radius: 0.18, length: 0.44, speed: -0.36, start: 4.4 },
  { x: 0.25, y: 0.56, z: 0.6, straight: 0.9, radius: 0.21, length: 0.66, speed: 0.3, start: 1.2 },
  { x: -0.9, y: 0.54, z: 0.561, straight: 0.85, radius: 0.18, length: 0.46, speed: 0.38, start: 2.6 },
  { x: -1.95, y: 0.55, z: 0.536, straight: 0.6, radius: 0.21, length: 0.58, speed: -0.28, start: 2 },
]

/** Koi swimming across the front of the counter, behind the stools, as if its warped light were a pond. */
export function createSchool(surfaces: Surfaces) {
  const group = new Group()
  const fish = SCHOOL.map(({ x, y, z, ...swim }, i) => {
    const koi = createKoi(surfaces, swim, i + 1)
    koi.mesh.position.set(x, y, z)
    group.add(koi.mesh)
    return koi
  })
  return {
    group,
    swim: (time: number) => fish.forEach((koi) => koi.swim(time)),
  }
}
