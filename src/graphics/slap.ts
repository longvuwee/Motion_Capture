import { Group, MathUtils, Shape, ShapeGeometry, Vector2, type Vector3 } from 'three'
import { add, type Surfaces } from './kit'

/** Seconds from the slap until he is back to normal. */
export const SLAP_TIME = 3
/** Another slap counts once his head has swung back, this many seconds after the last one. */
export const SLAP_AGAIN = 1

/** Seconds his head takes to snap aside, and how long it stays there. */
const SNAP = 0.09
const STAY = 0.3
/** When the surprise starts to leave his face. */
const CALMING = 2.4

const STARS = 13
/** The shortest and longest a star lasts, in seconds. All of them are gone before the next slap can land. */
const STAR_LIFE = [0.6, 1]
/** How fast they start, in meters a second, and how far they reach from middle to point, in meters. */
const STAR_SPEED = [0.45, 1.1]
const STAR_SIZE = [0.014, 0.024]
/** How quickly the air slows them, how hard they fall, and how fast they can spin, in radians a second. */
const DRAG = 3.2
const FALL = 0.5
const SPIN = 5
/** How thick their dark outline is, as a share of a star's size. */
const OUTLINE = 0.32

/** What a slap does to him, `age` seconds after it landed. Everything runs from 0 to 1. */
export function slapAt(age: number) {
  const { smoothstep } = MathUtils
  const going = age < SLAP_TIME
  return {
    /** How far his head is knocked aside. */
    swing: going ? Math.min(1, age / SNAP) * (1 - smoothstep(age, STAY, SLAP_AGAIN)) : 0,
    surprise: going ? 1 - smoothstep(age, CALMING, SLAP_TIME) : 0,
  }
}

/** A five-pointed star. */
function star(reach: number, waist: number) {
  const corners = Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * Math.PI * 2 + Math.PI / 2
    const radius = i % 2 ? waist : reach
    return new Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius)
  })
  return new ShapeGeometry(new Shape(corners))
}

const between = ([low, high]: number[]) => MathUtils.lerp(low, high, Math.random())

/** Small stars that fly off his cheek, slow down and drop. They stay in a flat sheet that faces the visitor. */
export function createStars({ glow, hole }: Surfaces) {
  const group = new Group()
  group.visible = false
  // Outlined, so they show up against his face as well as the room. Sharp points need more of an outline than the waist.
  const [fill, edge] = [star(1, 0.5), star(1 + OUTLINE * 1.7, 0.5 + OUTLINE)]
  const [light, dark] = [glow(1, 1), hole.clone()]
  // Drawn over everything, or his shoulder would cut into the ones that fall in front of it.
  for (const surface of [light, dark]) surface.depthTest = surface.depthWrite = false
  const stars = Array.from({ length: STARS }, (_, i) => {
    const shape = new Group()
    add(shape, edge, dark).renderOrder = i * 2 + 1
    add(shape, fill, light).renderOrder = i * 2 + 2
    group.add(shape)
    return { shape, x: 0, y: 0, life: 0, size: 0, tilt: 0, spin: 0 }
  })

  return {
    group,
    /** Picks new paths, so no two slaps look the same. */
    strike() {
      stars.forEach((one, i) => {
        // Spread evenly around, then nudged
        const angle = ((i + Math.random() * 0.8) / STARS) * Math.PI * 2
        const speed = between(STAR_SPEED)
        one.x = Math.cos(angle) * speed
        one.y = Math.sin(angle) * speed + 0.15
        one.life = between(STAR_LIFE)
        one.size = between(STAR_SIZE)
        one.tilt = between([-0.6, 0.6])
        one.spin = between([-SPIN, SPIN])
      })
    },
    /** Shows them `age` seconds after the slap, facing `visitor`. */
    show(age: number, visitor: Vector3) {
      group.visible = age < STAR_LIFE[1]
      if (!group.visible) return
      group.lookAt(visitor)
      const travel = (1 - Math.exp(-DRAG * age)) / DRAG
      for (const { shape, x, y, life, size, tilt, spin } of stars) {
        const left = 1 - age / life
        shape.visible = left > 0
        if (!shape.visible) continue
        shape.position.x = x * travel
        shape.position.y = y * travel - (FALL * age * age) / 2
        shape.rotation.z = tilt + spin * age
        // Full size for most of the way, then shrinks to nothing
        shape.scale.setScalar(size * Math.min(1, left * 2.5))
      }
    },
  }
}
