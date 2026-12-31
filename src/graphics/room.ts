import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createGuitarCorner } from './guitars'
import { BAR_LAMPS, createKitchen } from './kitchen'
import { add, createSurfaces, lathe } from './kit'
import { createKoi } from './koi'
import { mirrorFragment, scrapFragment } from './shaders'

const ROOM_MIN = new Vector3(-4.6, 0, -6)
const ROOM_MAX = new Vector3(4.6, 4.4, 8.6)
const CEILING = ROOM_MAX.y

const SOFA = { x: 1.55, z: -3.6, width: 3.6 }
const PENDANT = { x: 3.0, z: -1.9, drop: 2.0 }
const FLOOR_LAMP = { x: 3.7, z: -2.4 }
const TABLE = { x: -0.75, z: -2.05 }
/** Wardrobe doors, side by side along the whole left wall. */
const DOORS = { count: 10, width: 1.42, spacing: 1.455, first: ROOM_MIN.z + 0.85, thickness: 0.2 }
/** Middle of the guitars: centered on a door, so the gaps fall between them. The wall lights in shaders.ts match. */
const GUITARS_Z = DOORS.first + 5 * DOORS.spacing
/** Where the man sits, at the far end of the room from the sofa. */
const DRINKER = { x: 0, z: 5.6 }

/** The lamps and waves move at a low frame rate, like the GIFs this look comes from. */
const GIF_FPS = 12

export interface View {
  /** Size of the drawing buffer. */
  width: number
  height: number
  cssHeight: number
}

/** Space the text at the bottom of a phone screen needs, in CSS pixels. */
const HERO_TEXT_HEIGHT = 440
const CONTACT_TEXT_HEIGHT = 374

interface Framing {
  position: Vector3
  target: Vector3
}

interface Shot {
  wide: Framing
  /** Phones held upright, if they need to stand somewhere else to see the subject. */
  tall?: Framing
  /** How far wide screens slide the room right, to clear the text. */
  shift: number
}

/** Where the camera stands and looks at each stop of the page scroll. Each turn after the ceiling is 90° left. */
const SHOTS: Shot[] = [
  // Hero: the whole room, with bare wall on the left for the text.
  {
    wide: { position: new Vector3(0.1, 1.65, 4.1), target: new Vector3(0.1, 1.95, -6) },
    tall: { position: new Vector3(SOFA.x, 1.65, 4.1), target: new Vector3(SOFA.x, 1.95, -6) },
    shift: 0.09,
  },
  // Passing the ceiling, as if lying on the sofa.
  { wide: { position: new Vector3(0.7, 0.9, 0.4), target: new Vector3(0.8, 4.4, -4.5) }, shift: 0 },
  // Record players: the guitars on the left wall.
  {
    wide: { position: new Vector3(-0.55, 1.4, GUITARS_Z), target: new Vector3(ROOM_MIN.x, 1.3, GUITARS_Z) },
    tall: { position: new Vector3(1.2, 1.4, GUITARS_Z), target: new Vector3(ROOM_MIN.x, 1.3, GUITARS_Z) },
    shift: 0,
  },
  // Contact: behind the man at the kitchen counter, with empty stools on both sides.
  {
    wide: { position: new Vector3(0.45, 1.58, 3.25), target: new Vector3(0.05, 1.2, 6) },
    tall: { position: new Vector3(0.2, 1.62, 2.3), target: new Vector3(0, 1.25, 6) },
    shift: 0.09,
  },
]
const CEILING_STOP = 1
export const LAST_STOP = SHOTS.length - 1

/** Which way a shot faces: 0 is toward the sofa, and turning left counts up. */
function aim({ position, target }: Framing) {
  const x = target.x - position.x
  const y = target.y - position.y
  const z = target.z - position.z
  const yaw = Math.atan2(-x, -z)
  return {
    // Keeps the turn to the kitchen going left, even if it aims slightly past straight back.
    yaw: yaw < -Math.PI / 2 ? yaw + Math.PI * 2 : yaw,
    pitch: Math.atan2(y, Math.hypot(x, z)),
    distance: Math.hypot(x, y, z),
  }
}

const FOV = 48

/** Vertical field of view that keeps the width a 3:2 window would show. */
const fovToShow = (aspect: number) =>
  2 * MathUtils.radToDeg(Math.atan((Math.tan(MathUtils.degToRad(FOV / 2)) * 1.5) / aspect))

/** Three swells along the top of the sofa, the middle one tallest. */
function crest(u: number): number {
  const swell = (center: number, width: number, height: number) =>
    height * Math.sqrt(Math.max(0, 1 - ((u - center) / width) ** 2))
  return 0.62 + Math.max(swell(0.5, 0.22, 0.3), swell(0.18, 0.2, 0.18), swell(0.82, 0.2, 0.18))
}

function tuftedBack(width: number): BufferGeometry {
  const geometry = new PlaneGeometry(width, 1, 160, 44)
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    const a = u * 8
    const b = v * 2.4
    const puff = Math.sqrt(Math.abs(Math.sin(Math.PI * (a + b)) * Math.sin(Math.PI * (a - b))))
    position.setXYZ(i, (u - 0.5) * width, v * crest(u), 0.16 * puff - 0.24 * v)
  }
  geometry.computeVertexNormals()
  return geometry
}

export function createRoom() {
  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40)

  const shared = {
    uTime: { value: 0 },
    uPendant: { value: new Vector3(PENDANT.x, CEILING - PENDANT.drop, PENDANT.z) },
    uFloorLamp: { value: new Vector3(FLOOR_LAMP.x, 1.35, FLOOR_LAMP.z) },
    uGuitarLamp: { value: new Vector3(ROOM_MIN.x + 1.9, 3.1, GUITARS_Z - 0.5) },
    // Behind him and to one side, so his back catches the light.
    uKitchenLamp: { value: new Vector3(DRINKER.x + 0.9, 2.5, DRINKER.z - 0.5) },
    uBarLamps: { value: BAR_LAMPS.map(([x, y, z]) => new Vector3(DRINKER.x + x, y, DRINKER.z + z)) },
    uBarPower: { value: BAR_LAMPS.map(() => 1) },
  }

  const surfaces = createSurfaces(shared, ROOM_MIN, ROOM_MAX)
  const { material, walls, silver, chrome, white, black, mirrorFrame, hole, glow } = surfaces

  // Shell
  const size = new Vector3().subVectors(ROOM_MAX, ROOM_MIN)
  const middle = new Vector3().addVectors(ROOM_MAX, ROOM_MIN).multiplyScalar(0.5)
  add(scene, new BoxGeometry(size.x, size.y, size.z), walls, middle.x, middle.y, middle.z)
  add(scene, new BoxGeometry(size.x, 0.16, 0.05), walls, 0, 0.08, ROOM_MIN.z + 0.03)
  add(scene, new BoxGeometry(0.05, 0.16, size.z), walls, ROOM_MAX.x - 0.03, 0.08, middle.z)

  for (let i = 0; i < DOORS.count; i++) {
    const z = DOORS.first + i * DOORS.spacing
    const door = new RoundedBoxGeometry(0.16, 3.7, DOORS.width, 2, 0.03)
    add(scene, door, walls, ROOM_MIN.x + DOORS.thickness - 0.08, 1.93, z)
  }

  // Dark doorway, mirror and vent
  add(scene, new PlaneGeometry(1.1, 2.9), hole, -3.3, 1.45, ROOM_MIN.z + 0.02)
  for (const x of [-3.89, -2.71]) add(scene, new BoxGeometry(0.1, 3, 0.1), walls, x, 1.5, ROOM_MIN.z + 0.05)
  add(scene, new BoxGeometry(1.28, 0.1, 0.1), walls, -3.3, 2.98, ROOM_MIN.z + 0.05)

  add(scene, new BoxGeometry(1.06, 2.72, 0.06), mirrorFrame, -1.3, 1.92, ROOM_MIN.z + 0.04)
  add(scene, new PlaneGeometry(0.94, 2.6), material(mirrorFragment), -1.3, 1.92, ROOM_MIN.z + 0.08)

  const vent = add(scene, new PlaneGeometry(1.1, 0.7), hole, ROOM_MAX.x - 0.02, 3.55, -3.6)
  vent.rotation.y = -Math.PI / 2

  // Sofa
  const sofa = new Group()
  sofa.position.set(SOFA.x, 0, SOFA.z)
  sofa.rotation.y = -0.1
  scene.add(sofa)
  add(sofa, tuftedBack(SOFA.width - 0.3), silver, 0, 0.56, -0.3)
  const rimPoints = Array.from({ length: 41 }, (_, i) => {
    const u = i / 40
    return new Vector3((u - 0.5) * (SOFA.width - 0.3), 0.56 + crest(u), -0.52)
  })
  add(sofa, new TubeGeometry(new CatmullRomCurve3(rimPoints), 120, 0.055, 10), chrome)
  for (const x of [-0.82, 0, 0.82]) {
    add(sofa, new RoundedBoxGeometry(1.06, 0.26, 1.0, 5, 0.11), silver, x * 1.06, 0.52, 0.12)
  }
  add(sofa, new RoundedBoxGeometry(SOFA.width - 0.1, 0.24, 1.0, 4, 0.06), silver, 0, 0.3, 0.08)
  for (const side of [-1, 1]) {
    const x = side * (SOFA.width / 2 - 0.1)
    const roll = add(sofa, new CylinderGeometry(0.2, 0.2, 1.08, 28), silver, x + side * 0.05, 0.86, 0.08)
    roll.rotation.x = Math.PI / 2
    const scroll = add(sofa, new SphereGeometry(0.17, 20, 14), chrome, x + side * 0.05, 0.86, 0.62)
    scroll.scale.z = 0.35
    add(sofa, new RoundedBoxGeometry(0.26, 0.62, 1.02, 4, 0.08), silver, x, 0.52, 0.08)
    for (const z of [-0.35, 0.5]) add(sofa, new CylinderGeometry(0.07, 0.035, 0.2, 12), black, x, 0.1, z)
  }

  // Pedestal table with bottles
  const table = new Group()
  table.position.set(TABLE.x, 0, TABLE.z)
  scene.add(table)
  add(table, new CylinderGeometry(0.62, 0.6, 0.06, 48), white, 0, 0.66, 0)
  add(
    table,
    lathe([[0.3, 0], [0.3, 0.04], [0.14, 0.09], [0.08, 0.2], [0.13, 0.34], [0.08, 0.5], [0.2, 0.63]]),
    white,
  )
  const bottle = lathe([[0.0, 0], [0.062, 0], [0.062, 0.2], [0.022, 0.28], [0.022, 0.38], [0, 0.38]], 18)
  add(table, bottle, black, -0.18, 0.69, -0.12)
  add(table, bottle, chrome, 0.02, 0.69, -0.22).scale.setScalar(0.8)
  const glass = lathe([[0, 0], [0.045, 0], [0.055, 0.13]], 16)
  add(table, glass, chrome, 0.22, 0.69, 0.04)
  add(table, glass, chrome, -0.02, 0.69, 0.18)

  // Tripod lamp
  const floorLamp = new Group()
  floorLamp.position.set(FLOOR_LAMP.x, 0, FLOOR_LAMP.z)
  scene.add(floorLamp)
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + 0.4
    const foot = new Vector3(Math.cos(angle) * 0.34, 0, Math.sin(angle) * 0.34)
    const leg = add(floorLamp, new CylinderGeometry(0.016, 0.016, 1.06, 8), chrome)
    leg.position.copy(foot).multiplyScalar(0.5).setY(0.5)
    leg.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(-foot.x, 1, -foot.z).normalize())
  }
  add(floorLamp, new CylinderGeometry(0.17, 0.3, 0.56, 32, 1, true), glow(0.85, 0.35), 0, 1.28, 0)
  add(floorLamp, new CylinderGeometry(0.175, 0.175, 0.03, 24), black, 0, 1.56, 0)

  // Pendant lamp, pivoting from the ceiling
  const pendant = new Group()
  pendant.position.set(PENDANT.x, CEILING, PENDANT.z)
  scene.add(pendant)
  add(pendant, new CylinderGeometry(0.13, 0.13, 0.05, 20), white, 0, -0.03, 0)
  add(pendant, new CylinderGeometry(0.012, 0.012, 1.5, 8), white, 0, -0.75, 0)
  add(pendant, new CylinderGeometry(0.28, 0.5, 0.62, 36, 1, true), glow(0.7, 0.12), 0, -1.75, 0)
  add(pendant, new SphereGeometry(0.17, 20, 16), glow(1, 1), 0, -2.06, 0)
  const bulb = new Vector3(0, -2.15, 0)

  // Scraps on the ceiling
  const onCeiling = (geometry: BufferGeometry, surface: ShaderMaterial, x: number, z: number, turn: number) => {
    const holder = new Group()
    holder.position.set(x, CEILING - 0.03, z)
    holder.rotation.y = turn
    scene.add(holder)
    add(holder, geometry, surface).rotation.x = Math.PI / 2
    return holder
  }
  const scrap = (melt: number) => material(scrapFragment, { uMelt: { value: melt } })
  onCeiling(new PlaneGeometry(1.9, 1.7), scrap(1), -2.5, -3.6, 0.3)
  onCeiling(new PlaneGeometry(0.46, 0.7), scrap(0), -1.05, -4.6, -0.35)
  onCeiling(new PlaneGeometry(0.46, 0.7), scrap(0), 3.6, -4.9, 0.5)
  const koi = createKoi(surfaces, { straight: 0.35, radius: 1.85, length: 1.8, speed: 0.36, start: 9 }, 0)
  koi.mesh.position.set(1, CEILING - 0.03, -2.9)
  koi.mesh.rotation.x = Math.PI / 2
  scene.add(koi.mesh)

  const guitars = createGuitarCorner(surfaces)
  guitars.position.set(ROOM_MIN.x + DOORS.thickness, 0, GUITARS_Z)
  guitars.rotation.y = Math.PI / 2
  scene.add(guitars)

  const kitchen = createKitchen(surfaces, {
    left: ROOM_MIN.x + 1.6 - DRINKER.x,
    right: ROOM_MAX.x - DRINKER.x,
    wall: ROOM_MAX.z - DRINKER.z,
  })
  kitchen.group.position.set(DRINKER.x, 0, DRINKER.z)
  scene.add(kitchen.group)

  const position = new Vector3()
  const target = new Vector3()
  const point = new Vector3()

  /** Where a point in the room lands on screen: 0-1 from the bottom left. */
  const onScreen = (x: number, y: number, z: number) => {
    camera.updateMatrixWorld()
    point.set(x, y, z).project(camera)
    return { x: point.x * 0.5 + 0.5, y: point.y * 0.5 + 0.5 }
  }

  /** `stop` runs from 0 to LAST_STOP through SHOTS; the pointer adds a slight lean. */
  const frame = (stop: number, pointerX: number, pointerY: number, view: View) => {
    const { width, height, cssHeight } = view
    const from = Math.min(Math.floor(stop), LAST_STOP - 1)
    const mix = stop - from
    const a = SHOTS[from]
    const b = SHOTS[from + 1]
    const aspect = width / height
    const portrait = aspect < 1
    const start = (portrait && a.tall) || a.wide
    const end = (portrait && b.tall) || b.wide

    // Blending angles, not targets, makes the camera turn on the spot instead of sweeping past things.
    const startAim = aim(start)
    const endAim = aim(end)
    const yaw = MathUtils.lerp(startAim.yaw, endAim.yaw, mix)
    const pitch = MathUtils.lerp(startAim.pitch, endAim.pitch, mix)
    const distance = MathUtils.lerp(startAim.distance, endAim.distance, mix)
    position.lerpVectors(start.position, end.position, mix)
    target
      .set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(distance)
      .add(position)

    // Lean toward the camera's own right, whichever way it faces.
    position.x += Math.cos(yaw) * pointerX * 0.16
    position.z -= Math.sin(yaw) * pointerX * 0.16
    position.y -= pointerY * 0.08

    camera.position.copy(position)
    // Near-square windows zoom out instead of cropping the furniture into the text.
    camera.fov = portrait ? 62 : fovToShow(Math.min(aspect, 1.5))
    camera.aspect = aspect
    camera.lookAt(target)
    camera.clearViewOffset()

    // Wide screens slide the room right of the text; tall ones lift it above the text.
    let shiftX = portrait ? 0 : MathUtils.lerp(a.shift, b.shift, mix)
    // On a phone held sideways the contact text is as tall as the screen, so move the lit shelves out from behind it.
    if (!portrait && stop > LAST_STOP - 1) shiftX += 0.14 * mix * MathUtils.clamp((600 - cssHeight) / 200, 0, 1)
    let shiftY = 0
    if (portrait) {
      const lift = (textHeight: number, lowest: number) =>
        Math.min(0.35, Math.max(0, textHeight / cssHeight - lowest))
      if (stop < CEILING_STOP) {
        const tableFoot = onScreen(TABLE.x + 0.3, 0, TABLE.z + 0.3)
        const lowest = tableFoot.x > 0.03 ? tableFoot.y : onScreen(SOFA.x, 0, SOFA.z + 0.6).y
        shiftY = lift(HERO_TEXT_HEIGHT, lowest) * (CEILING_STOP - stop)
      } else if (stop > LAST_STOP - 1) {
        const stoolFoot = onScreen(DRINKER.x, 0, DRINKER.z - 0.25)
        shiftY = lift(CONTACT_TEXT_HEIGHT, stoolFoot.y) * mix
      }
    }
    camera.setViewOffset(width, height, -shiftX * width, shiftY * height, width, height)
  }

  return {
    scene,
    camera,

    /** Advance the slow ambient motion. */
    animate(now: number) {
      koi.swim(now)
      kitchen.animate(now)

      const time = Math.floor(now * GIF_FPS) / GIF_FPS
      if (time === shared.uTime.value) return
      shared.uTime.value = time
      shared.uBarPower.value = kitchen.flicker(time)
      pendant.rotation.z = 0.035 * Math.sin(time * 0.9)
      pendant.rotation.x = 0.02 * Math.sin(time * 0.7 + 1)
      pendant.updateMatrixWorld()
      shared.uPendant.value.copy(bulb).applyMatrix4(pendant.matrixWorld)
    },

    frame,

    dispose() {
      const surfaces = new Set<ShaderMaterial>()
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return
        object.geometry.dispose()
        surfaces.add(object.material)
      })
      surfaces.forEach((surface) => surface.dispose())
    },
  }
}
