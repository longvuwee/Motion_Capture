import { BufferAttribute, BufferGeometry } from 'three'
import type { Point } from './kit'

/** How far a point is from a surface: negative inside, positive outside. */
export type Distance = (x: number, y: number, z: number) => number

export type Ball = [x: number, y: number, z: number, radius: number]

/** A tapered capsule from one ball to another. */
export function limb(a: Ball, b: Ball): Distance {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const dz = b[2] - a[2]
  const lengthSquared = dx * dx + dy * dy + dz * dz || 1
  return (x, y, z) => {
    const px = x - a[0]
    const py = y - a[1]
    const pz = z - a[2]
    const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / lengthSquared))
    const ox = px - dx * t
    const oy = py - dy * t
    const oz = pz - dz * t
    // Math.hypot is many times slower, and this runs a few million times.
    return Math.sqrt(ox * ox + oy * oy + oz * oz) - (a[3] + (b[3] - a[3]) * t)
  }
}

/** Joins two distances with a soft seam about `softness` wide. */
export function blend(a: number, b: number, softness: number): number {
  const overlap = Math.max(softness - Math.abs(a - b), 0) / softness
  return Math.min(a, b) - overlap * overlap * softness * 0.25
}

/**
 * Turns a distance function into a mesh (naive surface nets): one vertex in
 * every grid cell the surface passes through, joined to its neighbors.
 */
export function sculpt(distance: Distance, min: Point, max: Point, step: number): BufferGeometry {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1
  const ny = Math.ceil((max[1] - min[1]) / step) + 1
  const nz = Math.ceil((max[2] - min[2]) / step) + 1
  const strides = [1, nx, nx * ny]

  const values = new Float32Array(nx * ny * nz)
  for (let z = 0, i = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++, i++) {
        values[i] = distance(min[0] + x * step, min[1] + y * step, min[2] + z * step)
      }
    }
  }

  const corners = Array.from({ length: 8 }, (_, corner) => {
    const offset = [corner & 1, (corner >> 1) & 1, corner >> 2]
    return { offset, index: offset[0] + offset[1] * strides[1] + offset[2] * strides[2] }
  })
  const vertices: number[] = []
  const vertexOf = new Int32Array(values.length).fill(-1)
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const cell = x + y * strides[1] + z * strides[2]
        let inside = 0
        for (let corner = 0; corner < 8; corner++) if (values[cell + corners[corner].index] < 0) inside++
        if (inside === 0 || inside === 8) continue

        const sum = [0, 0, 0]
        let crossings = 0
        // The 12 edges of the cell: from each corner, along each axis that leads away from it.
        for (const { offset, index } of corners) {
          const from = cell + index
          for (let axis = 0; axis < 3; axis++) {
            if (offset[axis]) continue
            const a = values[from]
            const b = values[from + strides[axis]]
            if (a < 0 === b < 0) continue
            const t = a / (a - b)
            for (let k = 0; k < 3; k++) sum[k] += offset[k] + (k === axis ? t : 0)
            crossings++
          }
        }
        vertexOf[cell] = vertices.length / 3
        vertices.push(
          min[0] + (x + sum[0] / crossings) * step,
          min[1] + (y + sum[1] / crossings) * step,
          min[2] + (z + sum[2] / crossings) * step,
        )
      }
    }
  }

  const triangles: number[] = []
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const at = x + y * strides[1] + z * strides[2]
        for (let axis = 0; axis < 3; axis++) {
          const inside = values[at] < 0
          if (inside === values[at + strides[axis]] < 0) continue
          // The four cells around this grid edge each hold a vertex.
          const u = strides[(axis + 1) % 3]
          const v = strides[(axis + 2) % 3]
          const [a, b, c, d] = [vertexOf[at - u - v], vertexOf[at - v], vertexOf[at], vertexOf[at - u]]
          if (inside) triangles.push(a, b, c, a, c, d)
          else triangles.push(a, c, b, a, d, c)
        }
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array((vertices.length / 3) * 2), 2))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  return geometry
}
