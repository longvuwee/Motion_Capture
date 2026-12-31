import { type BufferGeometry, MathUtils, Quaternion, Vector3 } from 'three'
import { blend, limb } from './sculpt'

/*
 * The man's neck. It is sculpted in one piece with his head, so everything here
 * is measured from the middle of his skull, as in face.ts. The bottom stays
 * put in his collar, the top goes with his head, and the skin between them bends and twists.
 */

/** Middle of the collar while he sits up, and how far the neck leans forward out of it, in radians. */
const BASE = new Vector3(0, -0.155, -0.065)
const LEAN = 0.45
/** Where the neck meets the skull */
const TOP = new Vector3(0, -0.045, -0.02)

const column = limb([0, -0.21, -0.088, 0.062], [0, -0.125, -0.052, 0.053])
const nape = limb([0, -0.125, -0.052, 0.053], [0, -0.03, -0.022, 0.056])
/** The muscle from behind the ear to the notch between the collarbones */
const muscle = limb([0.05, -0.062, -0.016, 0.013], [0.013, -0.175, -0.014, 0.01])
const adamsApple = limb([0, -0.129, 0.01, 0.0125], [0, -0.144, -0.003, 0.008])

export function neckDistance(x: number, y: number, z: number) {
  const side = Math.abs(x)
  let neck = blend(column(x, y, z), nape(x, y, z), 0.02)
  neck = blend(neck, muscle(side, y, z), 0.014)
  return blend(neck, adamsApple(x, y, z), 0.008)
}

const STEPS = 32

/** Bends the parts of `geometries` below the jaw, which are otherwise fixed to the head. */
export function createNeckBend(geometries: BufferGeometry[]) {
  const axis = new Vector3().subVectors(TOP, BASE)
  const length = axis.length()
  axis.divideScalar(length)

  const point = new Vector3()
  const parts = geometries.map((geometry) => {
    const { position, normal } = geometry.attributes
    const bending: { index: number; step: number; along: number; offset: Vector3; normal: Vector3 }[] = []
    for (let index = 0; index < position.count; index++) {
      point.fromBufferAttribute(position, index)
      const along = point.clone().sub(BASE).dot(axis)
      // The chin always goes with the head.
      const withHead = Math.max(MathUtils.smoothstep(along / length, -0.1, 0.5), MathUtils.smoothstep(point.z, 0.015, 0.045))
      const step = Math.round(withHead * STEPS)
      if (step === STEPS) continue
      const offset = point.clone().sub(BASE).addScaledVector(axis, -along)
      bending.push({ index, step, along, offset, normal: new Vector3().fromBufferAttribute(normal, index) })
    }
    return { position, normal, bending }
  })

  const headTurn = new Quaternion()
  const collarTurn = new Quaternion()
  const collarAt = new Vector3()
  const collarAxis = new Vector3()
  const spot = new Vector3()
  const straight = new Quaternion()
  const right = new Vector3(1, 0, 0)
  const turns = Array.from({ length: STEPS }, () => new Quaternion())

  return (collar: Vector3, collarLean: number, headPosition: Vector3, headQuaternion: Quaternion) => {
    // Where the collar is, as seen from the head
    headTurn.copy(headQuaternion).invert()
    collarAt.subVectors(collar, headPosition).applyQuaternion(headTurn)
    collarTurn.setFromAxisAngle(right, collarLean - LEAN).premultiply(headTurn)
    collarAxis.copy(axis).applyQuaternion(collarTurn)
    turns.forEach((turn, step) => turn.slerpQuaternions(collarTurn, straight, step / STEPS))

    for (const { position, normal, bending } of parts) {
      for (const { index, step, along, offset, normal: facing } of bending) {
        point.copy(collarAt).addScaledVector(collarAxis, along)
        spot.copy(BASE).addScaledVector(axis, along)
        point.lerp(spot, step / STEPS).add(spot.copy(offset).applyQuaternion(turns[step]))
        position.setXYZ(index, point.x, point.y, point.z)
        spot.copy(facing).applyQuaternion(turns[step])
        normal.setXYZ(index, spot.x, spot.y, spot.z)
      }
      position.needsUpdate = true
      normal.needsUpdate = true
    }
  }
}
