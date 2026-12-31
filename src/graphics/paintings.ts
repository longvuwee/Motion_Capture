import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  Group,
  MathUtils,
  Mesh,
  Shape,
  ShapeGeometry,
  type ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector2,
} from 'three'
import { add, bake, rod, type Surfaces } from './kit'
import {
  catPicture,
  catSprite,
  inkPicture,
  loadArmsOutstretched,
  loadHeadphones,
  loadUpsideDown,
  photoPicture,
  seaPicture,
  waveformPicture,
} from './pictures'
import { cutoutFragment } from './shaders'

/*
 * Each painting is built around its own middle, facing +z, then tilted and hung.
 * Sizes are in meters. Outlines run counterclockwise around the picture.
 */

type FrameName = 'ornate' | 'oval' | 'sunburst' | 'stepped' | 'arch' | 'melted' | 'panorama'

interface Hanging {
  frame: FrameName
  /** Along the wall, left to right, and up from the floor. */
  x: number
  y: number
  /** Degrees, counterclockwise. */
  tilt: number
}

/** Scattered by hand, clear of the goodbye text at the bottom left. */
const HANGINGS: Hanging[] = [
  { frame: 'oval', x: -1.15, y: 3.2, tilt: 8 },
  { frame: 'stepped', x: 0.45, y: 3.25, tilt: -13 },
  { frame: 'ornate', x: 2.4, y: 2.72, tilt: 4 },
  { frame: 'sunburst', x: 4.62, y: 3.05, tilt: 0 },
  { frame: 'arch', x: 4.3, y: 1.36, tilt: -7 },
  { frame: 'melted', x: 2.62, y: 1.1, tilt: 17 },
  { frame: 'panorama', x: -0.38, y: 1.98, tilt: -2 },
]

/** Points along straight edges between corners, close enough together to carve. */
function polygon(corners: [number, number][], spacing = 0.02): Vector2[] {
  return corners.flatMap(([x, y], i) => {
    const start = new Vector2(x, y)
    const end = new Vector2(...corners[(i + 1) % corners.length])
    const steps = Math.max(1, Math.round(start.distanceTo(end) / spacing))
    return Array.from({ length: steps }, (_, step) => start.clone().lerp(end, step / steps))
  })
}

/** A closed curve given by its radius at each angle. */
const round = (radius: (angle: number) => [x: number, y: number], count = 96) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2
    const [x, y] = radius(angle)
    return new Vector2(Math.cos(angle) * x, Math.sin(angle) * y)
  })

/** Which way is out at each point of an outline, longer at corners so that edges stay parallel. */
function outward(outline: Vector2[]): Vector2[] {
  const side = (from: Vector2, to: Vector2) => new Vector2(to.y - from.y, from.x - to.x).normalize()
  return outline.map((point, i) => {
    const before = side(outline[(i + outline.length - 1) % outline.length], point)
    const after = side(point, outline[(i + 1) % outline.length])
    const out = before.clone().add(after).normalize()
    return out.divideScalar(Math.max(0.5, out.dot(after)))
  })
}

/**
 * Sweeps a molding around an outline. `profile` runs from the picture to the
 * wall as [distance out, height off the wall]. `carve` pushes the outer half in
 * and out along the way.
 */
function molding(outline: Vector2[], profile: [number, number][], carve?: (index: number) => number): BufferGeometry {
  const normals = outward(outline)
  const width = profile[profile.length - 1][0]
  const positions: number[] = []
  outline.forEach((point, i) => {
    for (const [out, height] of profile) {
      const reach = out + (carve && out > width / 2 ? carve(i) : 0)
      positions.push(point.x + normals[i].x * reach, point.y + normals[i].y * reach, height)
    }
  })
  const triangles: number[] = []
  const rows = profile.length
  for (let i = 0; i < outline.length; i++) {
    const next = (i + 1) % outline.length
    for (let j = 0; j < rows - 1; j++) {
      const [a, b, c, d] = [i * rows + j, i * rows + j + 1, next * rows + j + 1, next * rows + j]
      triangles.push(a, b, c, a, c, d)
    }
  }
  const smooth = new BufferGeometry()
  smooth.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  smooth.setAttribute('uv', new BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
  smooth.setIndex(triangles)
  // Unshared corners keep the ridges of the molding crisp.
  const crisp = smooth.toNonIndexed()
  crisp.computeVertexNormals()
  smooth.dispose()
  return crisp
}

/** The picture itself: the outline filled in, with uv running 0-1 across its bounding box. */
function canvas(outline: Vector2[]) {
  const geometry = new ShapeGeometry(new Shape(outline))
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  const size = new Vector2(max.x - min.x, max.y - min.y)
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) - min.x) / size.x, (position.getY(i) - min.y) / size.y)
  }
  // The shaders measure from the middle of the box.
  return { geometry, size }
}

/** Small ornaments set along an outline, `gap` apart and `out` from the picture. */
function along(outline: Vector2[], out: number, gap: number, place: (x: number, y: number, angle: number) => void) {
  const normals = outward(outline)
  const points = outline.map((point, i) => point.clone().addScaledVector(normals[i], out))
  const lengths = points.map((point, i) => point.distanceTo(points[(i + 1) % points.length]))
  const total = lengths.reduce((sum, length) => sum + length, 0)
  const count = Math.round(total / gap)
  let i = 0
  let passed = 0
  for (let n = 0; n < count; n++) {
    const goal = (n / count) * total
    while (passed + lengths[i] < goal) passed += lengths[i++]
    const point = points[i].clone().lerp(points[(i + 1) % points.length], (goal - passed) / lengths[i])
    place(point.x, point.y, Math.atan2(normals[i].y, normals[i].x))
  }
}

export function createPaintings(surfaces: Surfaces) {
  const { material, silver, chrome, white, black, wallShadow } = surfaces
  /** Black-and-white like the furniture, with the light color rubbed into it. */
  const gilt = material(cutoutFragment, { uAlbedo: { value: 0.95 }, uMetal: { value: 0.35 }, uLit: { value: 0.5 } })
  const textures: Texture[] = []

  const paint = (group: Group, outline: Vector2[], fragment: string, image?: Texture) => {
    if (image) textures.push(image)
    const { geometry, size } = canvas(outline)
    add(group, geometry, material(fragment, { uSize: { value: size }, uImage: { value: image ?? null } }), 0, 0, 0.02)
  }
  const knob = (group: Group, surface: ShaderMaterial, x: number, y: number, z: number, radius: number, stretch = 1, turn = 0) => {
    const ball = add(group, new SphereGeometry(radius, 12, 8), surface, x, y, z)
    ball.scale.x = stretch
    ball.rotation.z = turn
  }

  const build: Record<FrameName, (group: Group) => void> = {
    /** Wide gilded baroque, with scalloped edges and shells at the corners. */
    ornate(group) {
      const [x, y] = [0.93, 0.523]
      const outline = polygon([[-x, -y], [x, -y], [x, y], [-x, y]])
      paint(group, outline, photoPicture, loadArmsOutstretched())
      const profile: [number, number][] = [[0, 0.02], [0.015, 0.05], [0.045, 0.04], [0.085, 0.1], [0.125, 0.09], [0.15, 0.04], [0.155, 0]]
      add(group, molding(outline, profile, (i) => 0.02 * Math.abs(Math.sin(i * 0.52))), gilt)
      add(group, molding(outline, [[-0.012, 0.02], [-0.006, 0.045], [0.012, 0.045]]), white)
      for (const [sideX, sideY] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const corner = Math.atan2(sideY, sideX)
        for (const fan of [-0.9, -0.45, 0, 0.45, 0.9]) {
          const angle = corner + fan
          knob(group, gilt, sideX * (x + 0.06) + Math.cos(angle) * 0.075, sideY * (y + 0.06) + Math.sin(angle) * 0.075, 0.085, 0.036, 2.1, angle)
        }
        knob(group, white, sideX * (x + 0.05), sideY * (y + 0.05), 0.11, 0.034)
      }
      for (const side of [-1, 1]) {
        for (const [i, lean] of [0, 0.5, 1].entries()) {
          for (const across of i === 0 ? [1] : [-1, 1]) {
            const angle = side * (Math.PI / 2) + across * lean
            knob(group, gilt, Math.cos(angle) * 0.09, side * (y + 0.08) + Math.sin(angle) * 0.075, 0.1, 0.034, 2, angle)
          }
        }
        knob(group, white, 0, side * (y + 0.08), 0.12, 0.034)
      }
    },

    /** Black oval with a string of silver beads. */
    oval(group) {
      const outline = round(() => [0.4, 0.52])
      paint(group, outline, photoPicture, loadHeadphones())
      add(group, molding(outline, [[-0.005, 0.02], [0.005, 0.05], [0.03, 0.05], [0.035, 0.02]]), silver)
      add(group, molding(outline, [[0.035, 0.02], [0.05, 0.05], [0.125, 0.07], [0.145, 0.04], [0.145, 0]]), black)
      along(outline, 0.09, 0.075, (x, y) => knob(group, white, x, y, 0.065, 0.023))
    },

    /** A round frame throwing off long and short rays. */
    sunburst(group) {
      const outline = round(() => [0.36, 0.36])
      paint(group, outline, photoPicture, loadUpsideDown())
      add(group, molding(outline, [[-0.005, 0.02], [0.02, 0.07], [0.05, 0.07], [0.07, 0.03], [0.07, 0]]), chrome)
      const rays = 28
      for (let i = 0; i < rays; i++) {
        const angle = (i / rays) * Math.PI * 2
        const length = i % 2 ? 0.16 : 0.29
        const ray = add(group, new ConeGeometry(0.034, length, 4), gilt)
        const middle = 0.42 + length / 2
        ray.position.set(Math.cos(angle) * middle, Math.sin(angle) * middle, 0.025)
        ray.rotation.z = angle - Math.PI / 2
        ray.scale.z = 0.6
      }
    },

    /** Art deco: a hexagon stepping down to the wall in black and white. */
    stepped(group) {
      const corners = Array.from({ length: 6 }, (_, i): [number, number] => {
        const angle = (i / 6) * Math.PI * 2
        return [Math.cos(angle) * 0.49, Math.sin(angle) * 0.49]
      })
      const outline = polygon(corners, 1)
      paint(group, outline, waveformPicture)
      const steps: [number, number, ShaderMaterial][] = [[0, 0.09, white], [0.035, 0.06, black], [0.085, 0.035, white]]
      steps.forEach(([out, height, surface], i) => {
        const end = steps[i + 1]?.[0] ?? 0.115
        add(group, molding(outline, [[out, 0.02], [out, height], [end, height], [end, 0]]), surface)
      })
    },

    /** A plaster window arch with a twisted rope edge, keystone and sill. */
    arch(group) {
      const [half, bottom, spring] = [0.41, -0.57, 0.16]
      const curve = Array.from({ length: 25 }, (_, i): [number, number] => {
        const angle = (i / 24) * Math.PI
        return [Math.cos(angle) * half, spring + Math.sin(angle) * half]
      })
      const outline = polygon([[-half, bottom], [half, bottom], ...curve], 0.05)
      paint(group, outline, catPicture, catSprite())
      add(group, molding(outline, [[-0.005, 0.02], [0, 0.05], [0.03, 0.05], [0.03, 0.03]]), black)
      add(group, molding(outline, [[0.03, 0.03], [0.04, 0.045], [0.1, 0.045], [0.11, 0]]), silver)
      along(outline, 0.07, 0.05, (x, y, angle) => knob(group, white, x, y, 0.055, 0.021, 1.9, angle + 0.8))
      add(group, new BoxGeometry(0.13, 0.17, 0.12), white, 0, spring + half + 0.06, 0.05)
      add(group, new BoxGeometry(half * 2 + 0.32, 0.07, 0.14), white, 0, bottom - 0.1, 0.07)
    },

    /** Wide black lacquer with stepped corners and a gilded lip. */
    panorama(group) {
      const [x, y, step] = [0.98, 0.39, 0.09]
      const outline = polygon([
        [-x + step, -y], [x - step, -y], [x - step, -y + step], [x, -y + step], [x, y - step], [x - step, y - step],
        [x - step, y], [-x + step, y], [-x + step, y - step], [-x, y - step], [-x, -y + step], [-x + step, -y + step],
      ], 2)
      paint(group, outline, seaPicture)
      add(group, molding(outline, [[-0.008, 0.02], [0, 0.055], [0.022, 0.055], [0.026, 0.03]]), gilt)
      add(group, molding(outline, [[0.026, 0.03], [0.035, 0.065], [0.085, 0.065], [0.09, 0.03]]), black)
      add(group, molding(outline, [[0.09, 0.03], [0.092, 0.045], [0.112, 0.045], [0.112, 0]]), white)
    },

    /** Chrome that has started to run down the wall. */
    melted(group) {
      const outline = round((angle) => {
        const wobble = 1 + 0.1 * Math.sin(angle * 2 + 0.6) + 0.08 * Math.sin(angle * 3 + 2) + 0.045 * Math.sin(angle * 5 + 1)
        return [0.47 * wobble, 0.36 * wobble]
      }, 120)
      paint(group, outline, inkPicture)
      const tube = Array.from({ length: 9 }, (_, i): [number, number] => {
        const angle = Math.PI * (1 - i / 8)
        return [0.05 + 0.055 * Math.cos(angle), 0.02 + 0.06 * Math.sin(angle)]
      })
      add(group, molding(outline, tube, (i) => 0.014 * Math.sin(i * 0.37) + 0.01 * Math.sin(i * 0.9)), chrome)
      // The drips fall straight down, however crooked the frame hangs.
      const down = -Math.PI / 2 - MathUtils.degToRad(HANGINGS.find(({ frame }) => frame === 'melted')!.tilt)
      for (const [index, length, radius] of [[79, 0.2, 0.024], [86, 0.1, 0.019], [94, 0.27, 0.027]]) {
        const { x, y } = outline[index]
        const from = { x: x * 1.1, y: y * 1.1 }
        const to = { x: from.x + Math.cos(down) * length, y: from.y + Math.sin(down) * length }
        rod(group, [from.x, from.y, 0.04], [to.x, to.y, 0.035], radius * 0.7, chrome)
        knob(group, chrome, to.x, to.y, 0.035, radius * 1.35, 1.35, down)
      }
    },
  }

  const wall = new Group()
  for (const { frame, x, y, tilt } of HANGINGS) {
    const painting = new Group()
    build[frame](painting)
    painting.position.set(x, y, 0)
    painting.rotation.z = MathUtils.degToRad(tilt)
    wall.add(painting)
  }

  const group = bake(wall)
  const shadows = group.children.filter((child) => child instanceof Mesh).map(({ geometry }) => {
    const shadow = new Mesh(geometry, wallShadow)
    // Shadows land outside the bounds of whatever casts them.
    shadow.frustumCulled = false
    return shadow
  })
  group.add(...shadows)

  return {
    group,
    dispose: () => textures.forEach((texture) => texture.dispose()),
  }
}
