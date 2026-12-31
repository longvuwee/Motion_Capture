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
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { Colorway } from '../data/colorways'
import { hsvToRgb } from '../lib/color'
import { DOT_SIZE } from '../lib/dotMasks'
import { blueNoise, NOISE_SIZE } from './blueNoise'
import { createRoom, LAST_STOP, type View } from './room'
import { compositeFragment, quadVertex } from './shaders'

/** How often the koi move. Everything else holds still between slower steps; see GIF_FPS in room.ts. */
const AMBIENT_FPS = 24
/** The corner the contact text covers on wide screens, in CSS pixels. The room darkens there so the stools don't cut through the words. */
const CONTACT_TEXT = { width: 510, height: 358, shade: 0.62 }

/** At page scroll `y`, in pixels, the camera reaches a shot. Two in a row with the same stop hold it there. */
export interface Cue {
  y: number
  stop: number
}

export interface Stage {
  setColors(colorway: Colorway): void
  /** In scroll order. */
  setCues(cues: Cue[]): void
  dispose(): void
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Throws if WebGL is unavailable; the page then falls back to a flat CSS background. */
export function createStage(host: HTMLElement, onFirstFrame: () => void): Stage {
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
      uTextShade: { value: new Vector3(1, 1, 0) },
    },
  })
  const quadScene = new Scene()
  const quad = new Mesh(new PlaneGeometry(2, 2), composite)
  quad.frustumCulled = false
  quadScene.add(quad)
  const quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  let cues: Cue[] = [{ y: 0, stop: 0 }]
  let stop = 0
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
    return lerp(from.stop, to.stop, progress * progress * (3 - 2 * progress))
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
    if (Math.abs(pointer.goalX - pointer.x) + Math.abs(pointer.goalY - pointer.y) > 0.002) {
      pointer.x = lerp(pointer.x, pointer.goalX, follow * 0.6)
      pointer.y = lerp(pointer.y, pointer.goalY, follow * 0.6)
      dirty = true
    }

    if (!dirty) return
    dirty = false

    room.frame(stop, pointer.x, pointer.y, view)
    // Darkens only as the text arrives, late in the last turn. Upright phones already keep the furniture above it.
    const arrived = Math.max(0, 1 - (LAST_STOP - stop) / 0.25)
    const shade = view.width < view.height ? 0 : CONTACT_TEXT.shade * arrived
    composite.uniforms.uTextShade.value.set(
      CONTACT_TEXT.width / window.innerWidth,
      CONTACT_TEXT.height / window.innerHeight,
      shade,
    )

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
