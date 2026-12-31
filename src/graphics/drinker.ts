import { Group, MathUtils, SphereGeometry, Vector3 } from 'three'
import { CHEEK, createHead, EYE } from './face'
import { add, type Surfaces } from './kit'
import { type Ball, blend, limb, sculpt } from './sculpt'
import { createShirt } from './shirt'
import { createStars, slapAt } from './slap'

/*
 * A man slumped over the counter, seen from behind until someone sits next to
 * him and he sits up. He faces +z with his hips above the origin; sizes are in meters, heights are above the floor.
 */

/** Bodies are wider than they are deep, so his hips are measured with x squeezed by this much. */
const WIDTH = 1.42

/** Where his head is while he stares at the counter, and while he looks at someone on the next stool. */
const SLUMPED = { y: 1.45, z: 0.345, tilt: 0.8 }
const ATTENTIVE = { y: 1.572, z: 0.12, tilt: 0.03, turn: 1.08 }
/** How far a slap turns his head away from the visitor, tips it over, and pushes it toward the counter. */
const KNOCKED = { turn: 0.6, roll: 0.2, push: 0.035 }
/** How high his eyes are while he looks at someone, and how far forward his head is. */
export const EYE_LEVEL = ATTENTIVE.y + EYE.y
export const HEAD_FORWARD = ATTENTIVE.z

const UP = new Vector3(0, 1, 0)

function trousers(seat: number) {
  const pelvis = limb([0, seat + 0.1, -0.025, 0.108], [0, seat + 0.18, -0.03, 0.095])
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

/** `attention` runs from 0, slumped over his drink, to 1, sitting up and looking at whoever takes the stool on his left. */
export function createDrinker(surfaces: Surfaces, seat: number) {
  const { black, skin, denim } = surfaces
  const group = new Group()
  const shirt = createShirt(surfaces)
  group.add(shirt.group)
  add(group, trousers(seat), denim)
  // Hands folded in front of him
  const hands = [-1, 1].map((side) => {
    const shoe = add(group, new SphereGeometry(0.06, 16, 12), black, side * 0.13, 0.31, 0.26)
    shoe.scale.set(0.75, 0.7, 1.9)
    const hand = add(group, new SphereGeometry(0.045, 14, 10), skin)
    hand.scale.set(1.35, 0.75, 1)
    return { hand, side }
  })

  const head = createHead(surfaces)
  group.add(head.group)
  const stars = createStars(surfaces)
  group.add(stars.group)

  let breath = 0
  let attention = 0
  let knocked = 0
  const sitUp = () => {
    shirt.sitUp(attention)
    for (const { hand, side } of hands) hand.position.set(side * (shirt.wrist.x - 0.07), 1.1, shirt.wrist.z + 0.035)
  }
  const pose = () => {
    const { lerp } = MathUtils
    const { position, rotation } = head.group
    position.set(0, lerp(SLUMPED.y, ATTENTIVE.y, attention) + 0.006 * breath, lerp(SLUMPED.z, ATTENTIVE.z, attention) + KNOCKED.push * knocked)
    // A small nod hello as he finishes turning
    const nod = 0.14 * Math.sin(Math.PI * MathUtils.clamp((attention - 0.8) / 0.2, 0, 1))
    rotation.x = lerp(SLUMPED.tilt, ATTENTIVE.tilt, attention) - 0.02 * breath * (1 - attention) + nod
    rotation.y = ATTENTIVE.turn * attention - KNOCKED.turn * knocked
    rotation.z = KNOCKED.roll * knocked
    head.joinTo(shirt.collar, shirt.collarLean)
  }

  sitUp()

  return {
    group,
    /** A slow breath: the head sinks and lifts. Every few seconds he blinks. */
    breathe(time: number) {
      breath = Math.sin(time * 1.1)
      // Starts with his eyes open, since time stands still for anyone who has asked for less motion.
      head.blink((time + 2 + 0.9 * Math.sin(time * 0.31)) % 4.3 < 0.14)
      pose()
    },
    /** Sits up and turns his head toward `visitor`, a point in the room. */
    attend(amount: number, visitor: Vector3) {
      if (amount !== attention) {
        attention = amount
        sitUp()
        pose()
      }
      head.lookAt(visitor)
    },
    /** What a slap from `visitor` looks like `age` seconds after it landed. */
    slapped(age: number, visitor: Vector3) {
      const { swing, surprise } = slapAt(age)
      if (age === 0) {
        // From his cheek once it has been knocked aside, and nearer to the visitor so his head doesn't hide them
        stars.group.position
          .set(CHEEK.x, CHEEK.y, CHEEK.z)
          .applyAxisAngle(UP, ATTENTIVE.turn - KNOCKED.turn)
          .add(new Vector3(0.07, ATTENTIVE.y, ATTENTIVE.z + KNOCKED.push))
        stars.strike()
      }
      knocked = swing
      head.surprise(surprise)
      stars.show(age, visitor)
      pose()
      head.lookAt(visitor)
    },
  }
}
