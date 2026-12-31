import {
  AdditiveBlending,
  type BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  type IUniform,
  LatheGeometry,
  Mesh,
  NoBlending,
  type Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { beamFragment, cutoutFragment, glowFragment, roomFragment, surfaceVertex, wallShadowVertex } from './shaders'

export type Point = [x: number, y: number, z: number]

/** Every surface in the room, all lit by the same `shared` lamps. */
export function createSurfaces(shared: Record<string, IUniform>, roomMin: Vector3, roomMax: Vector3) {
  const material = (fragmentShader: string, uniforms: Record<string, IUniform> = {}) =>
    new ShaderMaterial({
      vertexShader: surfaceVertex,
      fragmentShader,
      uniforms: { ...shared, ...uniforms },
      side: DoubleSide,
      blending: NoBlending,
    })

  const wall = (shadow: number) =>
    material(roomFragment, { uRoomMin: { value: roomMin }, uRoomMax: { value: roomMax }, uShadow: { value: shadow } })
  const wallShadow = wall(1)
  wallShadow.vertexShader = wallShadowVertex

  const cutout = (albedo: number, metal: number, lit: IUniform<number> = { value: 0 }) =>
    material(cutoutFragment, { uAlbedo: { value: albedo }, uMetal: { value: metal }, uLit: lit })

  return {
    material,
    /** Flooded with the room color. */
    walls: wall(0),
    /** Draws any mesh as the shadow it casts on the last wall. */
    wallShadow,
    /** Black-and-white cutouts. */
    silver: cutout(0.85, 0.55),
    chrome: cutout(1, 0.8),
    white: cutout(1.15, 0.1),
    gray: cutout(0.6, 0.1),
    cloth: cutout(0.78, 0),
    denim: cutout(0.3, 0),
    black: cutout(0.1, 0.25),
    mirrorFrame: cutout(0.75, 0.6),
    hole: cutout(0.02, 0),
    skin: cutout(0.95, 0),
    hair: cutout(0.14, 0.3),
    /** Black, until `lit` stipples it with the light color. */
    signal: (lit: IUniform<number>) => cutout(0.1, 0.25, lit),
    /** Stippled with the light color, from the bottom of the shape to the top. */
    glow: (bottom: number, top: number, power: IUniform<number> = { value: 1 }) =>
      material(glowFragment, { uGlow: { value: new Vector2(bottom, top) }, uPower: power }),
    /** Lit air: drawn after everything solid, and added on top of it. */
    beam(power: IUniform<number>) {
      const surface = material(beamFragment, { uPower: power })
      surface.blending = AdditiveBlending
      surface.premultipliedAlpha = true
      surface.transparent = true
      surface.depthWrite = false
      return surface
    },
  }
}

export type Surfaces = ReturnType<typeof createSurfaces>

export function add(
  parent: Scene | Group,
  geometry: BufferGeometry,
  surface: ShaderMaterial,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new Mesh(geometry, surface)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

/** A straight tube between two points. */
export function rod(parent: Scene | Group, from: Point, to: Point, radius: number, surface: ShaderMaterial) {
  const start = new Vector3(...from)
  const along = new Vector3(...to).sub(start)
  const mesh = add(parent, new CylinderGeometry(radius, radius, along.length(), 8), surface)
  mesh.position.copy(start).addScaledVector(along, 0.5)
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), along.normalize())
  return mesh
}

/** Spins a profile of [radius, height] points around the vertical axis. */
export const lathe = (points: [number, number][], segments = 32) =>
  new LatheGeometry(
    points.map(([x, y]) => new Vector2(x, y)),
    segments,
  )

/** Joins everything in a group that never moves into one mesh per surface, so it draws quickly. */
export function bake(group: Group): Group {
  group.updateMatrixWorld(true)
  const bySurface = new Map<ShaderMaterial, BufferGeometry[]>()
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const geometry: BufferGeometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()
    geometry.applyMatrix4(object.matrixWorld)
    object.geometry.dispose()
    bySurface.set(object.material, [...(bySurface.get(object.material) ?? []), geometry])
  })

  const baked = new Group()
  for (const [surface, geometries] of bySurface) {
    baked.add(new Mesh(mergeGeometries(geometries), surface))
    geometries.forEach((geometry) => geometry.dispose())
  }
  return baked
}
