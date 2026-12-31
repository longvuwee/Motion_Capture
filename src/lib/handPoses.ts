/*
 * The drawn hand's skeleton. It's the visitor's right hand as a mirror shows
 * it, palm toward them: x points right, y up and z out of the page. Lengths are
 * in palms (wrist to middle knuckle).
 */

export type Vector = [x: number, y: number, z: number]

export const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const
export type Finger = (typeof FINGERS)[number]

export interface Pose {
  /** Degrees each finger bends at its knuckle, middle joint and end joint. */
  bend: Record<Finger, Vector>
  /** Which way each of the thumb's three bones points. */
  thumb: [Vector, Vector, Vector]
}

export type PoseName = 'open' | 'fist' | `${Finger}Pinch`

const BONES: Record<Finger, { knuckle: Vector; lean: number; lengths: Vector }> = {
  index: { knuckle: [-0.27, 0.96, 0], lean: -9, lengths: [0.44, 0.27, 0.2] },
  middle: { knuckle: [-0.04, 1, 0], lean: -1, lengths: [0.49, 0.31, 0.21] },
  ring: { knuckle: [0.18, 0.94, 0], lean: 7, lengths: [0.45, 0.29, 0.2] },
  pinky: { knuckle: [0.37, 0.81, 0], lean: 17, lengths: [0.35, 0.21, 0.18] },
}
const THUMB = { base: [-0.2, 0.2, 0.06] as Vector, lengths: [0.44, 0.34, 0.27] as Vector }

/** Fingers that aren't pinching stay up, so the pair that is stands out. */
const RELAXED: Vector = [6, 12, 8]
const relaxed: Pose['bend'] = { index: RELAXED, middle: RELAXED, ring: RELAXED, pinky: RELAXED }
const FOLDED: Vector = [85, 95, 70]

export const POSES: Record<PoseName, Pose> = {
  open: { bend: relaxed, thumb: [[-0.8, 0.5, 0.3], [-0.6, 0.78, 0.2], [-0.45, 0.88, 0.15]] },
  fist: {
    bend: { index: FOLDED, middle: FOLDED, ring: FOLDED, pinky: FOLDED },
    thumb: [[-0.45, 0.35, 0.6], [0.2, 0.75, 0.6], [0.9, 0.4, 0.1]],
  },
  // Solved so the two fingertips meet. Changing a bone length or a bend here pulls them apart.
  indexPinch: {
    bend: { ...relaxed, index: [51, 56, 25] },
    thumb: [[-0.41, 0.53, 0.74], [-0.14, 0.83, 0.54], [0.05, 0.94, 0.34]],
  },
  middlePinch: {
    bend: { ...relaxed, middle: [57, 57, 26] },
    thumb: [[-0.18, 0.52, 0.84], [0.14, 0.8, 0.58], [0.21, 0.9, 0.38]],
  },
  ringPinch: {
    bend: { ...relaxed, ring: [60, 60, 25] },
    thumb: [[-0.11, 0.48, 0.87], [0.34, 0.77, 0.54], [0.52, 0.79, 0.33]],
  },
  pinkyPinch: {
    bend: { ...relaxed, pinky: [59, 54, 25] },
    thumb: [[0.05, 0.52, 0.85], [0.56, 0.67, 0.49], [0.72, 0.65, 0.25]],
  },
}

const mix = (a: Vector, b: Vector, t: number) => a.map((value, i) => value + (b[i] - value) * t) as Vector

/** Part of the way from one pose to another; `t` runs 0 to 1. */
export function mixPoses(from: Pose, to: Pose, t: number): Pose {
  return {
    bend: {
      index: mix(from.bend.index, to.bend.index, t),
      middle: mix(from.bend.middle, to.bend.middle, t),
      ring: mix(from.bend.ring, to.bend.ring, t),
      pinky: mix(from.bend.pinky, to.bend.pinky, t),
    },
    thumb: [
      mix(from.thumb[0], to.thumb[0], t),
      mix(from.thumb[1], to.thumb[1], t),
      mix(from.thumb[2], to.thumb[2], t),
    ],
  }
}

/** The fingers a pose moves away from an open hand. */
export const movedFingers = (pose: Pose) => FINGERS.filter((finger) => pose.bend[finger] !== RELAXED)

/** Joint positions from a starting point along a chain of bones. */
function chain(start: Vector, directions: Vector[], lengths: Vector) {
  const joints = [start]
  directions.forEach((direction, i) => {
    const scale = lengths[i] / Math.hypot(...direction)
    const from = joints[i]
    joints.push(direction.map((value, axis) => from[axis] + value * scale) as Vector)
  })
  return joints
}

const radians = (degrees: number) => (degrees * Math.PI) / 180

/** Where every joint of a finger is, knuckle to tip. */
export function fingerJoints(pose: Pose, finger: Finger): Vector[] {
  const { knuckle, lean, lengths } = BONES[finger]
  let bent = 0
  const directions = pose.bend[finger].map((degrees): Vector => {
    bent += radians(degrees)
    const up = Math.cos(bent)
    return [Math.sin(radians(lean)) * up, Math.cos(radians(lean)) * up, Math.sin(bent)]
  })
  return chain(knuckle, directions, lengths)
}

export const thumbJoints = (pose: Pose) => chain(THUMB.base, pose.thumb, THUMB.lengths)
