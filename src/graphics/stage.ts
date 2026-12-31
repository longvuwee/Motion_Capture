import {
  DataTexture,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { Colorway } from '../data/colorways'
import { hsvToRgb } from '../lib/color'
import { DOT_SIZE } from '../lib/dotMasks'
import { blueNoise, NOISE_SIZE } from './blueNoise'
import { createRoom, SEAT_STOP, type View } from './room'
import { compositeFragment, quadVertex } from './shaders'
import { SLAP_AGAIN, SLAP_TIME } from './slap'

/** How often the koi move. Everything else holds still between slower steps; see GIF_FPS in room.ts. */
const AMBIENT_FPS = 24
/** The id of the text on the last wall. The room darkens behind it, whatever its size and wherever it scrolls. */
export const SHADED_TEXT = 'contact'
const TEXT_SHADE = 0.62
/** How long sitting down and standing up take, in seconds. */
const SIT_TIME = 2.4

/** At page scroll `y`, in pixels, the camera reaches a shot. Two in a row with the same stop hold it there. */
export interface Cue {
  y: number
  stop: number
}

/** Where the free stool is on screen, in CSS pixels from the top left. */
export interface SeatBox {
  left: number
  top: number
  width: number
  height: number
}

export interface Stage {
  setColors(colorway: Colorway): void
  /** Moves the camera onto the free stool, or back to where the scroll position puts it. */
  setSeated(seated: boolean): void
  /** Lights the stool up fully while someone points at it. */
  setSeatHovered(hovered: boolean): void
  /** Slaps the man, if the visitor is sitting next to him. */
  slap(): void
  /** In scroll order. */
  setCues(cues: Cue[]): void
  dispose(): void
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => t * t * (3 - 2 * t)
/** Starts and stops more gently than ease, for sitting down and standing up. */
const easeSoftly = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/**
 * Throws if WebGL is unavailable; the page then falls back to a flat CSS background.
 * `onSeatMove` gets the free stool's place on screen as it moves, or null while nobody can sit on it.
 */
export function createStage(host: HTMLElement, onFirstFrame: () => void, onSeatMove: (box: SeatBox | null) => void): Stage {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const renderer = new WebGLRenderer({ antialias: false, alpha: false, stencil: false })
  const canvas = renderer.domElement
  canvas.style.cssText = 'display:block;image-rendering:pixelated'
  host.append(canvas)

  const room = createRoom()
  const target = new WebGLRenderTarget(1, 1, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    samples: 4,
  })

  const noise = new DataTexture(blueNoise, NOISE_SIZE, NOISE_SIZE, RedFormat, UnsignedByteType)
  noise.wrapS = RepeatWrapping
  noise.wrapT = RepeatWrapping
  noise.needsUpdate = true

  const composite = new ShaderMaterial({
    vertexShader: quadVertex,
    fragmentShader: compositeFragment,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uRoom: { value: target.texture },
      uNoise: { value: noise },
      uNoiseSize: { value: NOISE_SIZE },
      uRoomColor: { value: new Vector3() },
      uLightColor: { value: new Vector3() },
      uWavesColor: { value: new Vector3() },
      uTextBox: { value: new Vector4() },
      uTextShade: { value: 0 },
      uCanvasSize: { value: new Vector2(1, 1) },
    },
  })
  const quadScene = new Scene()
  const quad = new Mesh(new PlaneGeometry(2, 2), composite)
  quad.frustumCulled = false
  quadScene.add(quad)
  const quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  let cues: Cue[] = [{ y: 0, stop: 0 }]
  let stop = 0
  let seated = false
  /** 0 is standing, 1 is on the stool. */
  let sitting = 0
  /** Seconds since the last slap landed. */
  let slapAge = SLAP_TIME
  let seatHovered = false
  let seatFree = false
  let ambientTick = -1
  let previousTime = performance.now()
  let dirty = true
  let drawn = false
  let frameId = 0
  const pointer = { x: 0, y: 0, goalX: 0, goalY: 0 }
  let view: View = { width: 1, height: 1, cssHeight: 1 }

  const resize = () => {
    const ratio = window.devicePixelRatio || 1
    const dot = Math.max(1, Math.round(DOT_SIZE * ratio))
    const width = Math.ceil((window.innerWidth * ratio) / dot)
    const height = Math.ceil((window.innerHeight * ratio) / dot)
    renderer.setSize(width, height, false)
    target.setSize(width, height)
    canvas.style.width = `${(width * dot) / ratio}px`
    canvas.style.height = `${(height * dot) / ratio}px`
    view = { width, height, cssHeight: window.innerHeight }
    composite.uniforms.uCanvasSize.value.set((width * dot) / ratio, (height * dot) / ratio)
    dirty = true
  }

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return
    pointer.goalX = (event.clientX / window.innerWidth) * 2 - 1
    pointer.goalY = (event.clientY / window.innerHeight) * 2 - 1
  }

  const scrollStop = () => {
    const y = window.scrollY
    const next = cues.findIndex((cue) => cue.y > y)
    if (next < 0) return cues[cues.length - 1].stop
    if (next === 0) return cues[0].stop
    const from = cues[next - 1]
    const to = cues[next]
    const progress = (y - from.y) / (to.y - from.y)
    if (to.stop <= 1) return lerp(from.stop, to.stop, progress)
    // Past the ceiling the camera swings around the room: ease in and out of each turn,
    // and cut between shots for anyone who has asked for less motion.
    if (reducedMotion.matches) return progress < 0.5 ? from.stop : to.stop
    return lerp(from.stop, to.stop, ease(progress))
  }

  const placeSeat = () => {
    const wasFree = seatFree
    seatFree = !seated && sitting === 0 && Math.abs(stop - SEAT_STOP) < 0.12
    if (!seatFree) {
      if (wasFree) {
        seatHovered = false
        onSeatMove(null)
      }
      return
    }
    const { left, right, top, bottom } = room.freeSeat()
    const width = canvas.offsetWidth
    const height = canvas.offsetHeight
    onSeatMove({ left: left * width, top: top * height, width: (right - left) * width, height: (bottom - top) * height })
  }

  const render = (now: number) => {
    frameId = requestAnimationFrame(render)
    const elapsed = Math.min(0.1, (now - previousTime) / 1000)
    previousTime = now

    const tick = reducedMotion.matches ? 0 : Math.floor((now / 1000) * AMBIENT_FPS)
    if (tick !== ambientTick) {
      ambientTick = tick
      room.animate(tick / AMBIENT_FPS)
      dirty = true
    }

    const goal = scrollStop()
    const follow = reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed * 7)
    if (Math.abs(goal - stop) > 0.0005) {
      stop = lerp(stop, goal, follow)
      dirty = true
    }
    const sittingGoal = seated ? 1 : 0
    if (sitting !== sittingGoal) {
      const step = reducedMotion.matches ? 1 : elapsed / SIT_TIME
      sitting = seated ? Math.min(1, sitting + step) : Math.max(0, sitting - step)
      dirty = true
    }
    if (Math.abs(pointer.goalX - pointer.x) + Math.abs(pointer.goalY - pointer.y) > 0.002) {
      pointer.x = lerp(pointer.x, pointer.goalX, follow * 0.6)
      pointer.y = lerp(pointer.y, pointer.goalY, follow * 0.6)
      dirty = true
    }

    const reacting = slapAge < SLAP_TIME
    if (reacting) dirty = true

    if (!dirty) return
    dirty = false

    room.frame(stop, easeSoftly(sitting), pointer.x, pointer.y, view)
    if (reacting) {
      // Just the look on his face for anyone who has asked for less motion.
      room.slapped(reducedMotion.matches ? Math.max(SLAP_AGAIN, slapAge) : slapAge)
      slapAge += elapsed
      if (slapAge >= SLAP_TIME) room.slapped(SLAP_TIME)
    }
    placeSeat()
    // Breathes slowly to say it can be clicked.
    const glow = seatHovered ? 0.85 : 0.4 + 0.22 * Math.sin((tick / AMBIENT_FPS) * 3)
    room.lightSeat(seatFree ? glow : 0)
    // Darkens only as the text arrives, late in the last turn.
    const arrived = Math.max(0, 1 - (SEAT_STOP + 1 - stop) / 0.25)
    composite.uniforms.uTextShade.value = TEXT_SHADE * arrived
    if (arrived > 0) {
      const box = document.getElementById(SHADED_TEXT)?.getBoundingClientRect()
      if (box) composite.uniforms.uTextBox.value.set(box.left, box.top, box.right, box.bottom)
    }

    renderer.setRenderTarget(target)
    renderer.render(room.scene, room.camera)
    renderer.setRenderTarget(null)
    renderer.render(quadScene, quadCamera)
    if (!drawn) {
      drawn = true
      onFirstFrame()
    }
  }

  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  frameId = requestAnimationFrame(render)

  return {
    setColors({ room, light, waves }) {
      composite.uniforms.uRoomColor.value.set(...hsvToRgb(room))
      composite.uniforms.uLightColor.value.set(...hsvToRgb(light))
      composite.uniforms.uWavesColor.value.set(...hsvToRgb(waves))
      dirty = true
    },

    setSeated(next) {
      seated = next
      dirty = true
    },

    setSeatHovered(next) {
      seatHovered = next
      dirty = true
    },

    slap() {
      if (sitting === 1 && slapAge >= SLAP_AGAIN) slapAge = 0
    },

    setCues(next) {
      cues = next
      dirty = true
    },

    dispose() {
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      noise.dispose()
      room.dispose()
      quad.geometry.dispose()
      composite.dispose()
      target.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
