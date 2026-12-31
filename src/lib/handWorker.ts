/** Runs the hand tracker on its own thread, so searching never stalls the page. */
import type { HandLandmarker } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import type { Detection } from './handTracks'

export interface WorkerRequest {
  picture: ImageBitmap
  /** Whether the hand being followed is in this picture, in about the same place as in the last one. */
  following: boolean
}

export type WorkerReply =
  | { type: 'ready' }
  | { type: 'result'; detections: Detection[] }
  | { type: 'failed'; message: string }

const MODEL_PATH = '/models/hand_landmarker.task'

// MediaPipe reports usage metrics to Google. The page's Content Security Policy
// doesn't reach into workers, so requests to other sites are refused here.
const siteFetch = self.fetch.bind(self)
self.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, self.location.href)
  if (url.origin !== self.location.origin) return Promise.reject(new TypeError(`Blocked request to ${url.origin}`))
  return siteFetch(input, init)
}

const reply = (message: WorkerReply) => self.postMessage(message)
const failed = (error: unknown) =>
  reply({ type: 'failed', message: error instanceof Error ? error.message : String(error) })

interface Trackers {
  /** Finds hands from scratch. It misses hands seen from the side. */
  finder: HandLandmarker
  /** Starts from where each hand was in its last picture, so it can keep hold of one that turns sideways. */
  follower: HandLandmarker
}

async function load(): Promise<Trackers> {
  const { HandLandmarker } = await import('@mediapipe/tasks-vision')
  const create = (runningMode: 'IMAGE' | 'VIDEO', delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(
      // The loader only sets itself up when it's first imported, so every tracker needs its own address for it.
      { wasmLoaderPath: `${wasmLoaderPath}?${runningMode}-${delegate}`, wasmBinaryPath },
      {
        baseOptions: { modelAssetPath: MODEL_PATH, delegate },
        runningMode,
        numHands: 2,
        // A turning hand is blurry and hard to read. A rough reading is better than losing it.
        ...(runningMode === 'VIDEO' && { minHandPresenceConfidence: 0.3, minTrackingConfidence: 0.3 }),
      },
    )
  const start = (mode: 'IMAGE' | 'VIDEO') => create(mode, 'GPU').catch(() => create(mode, 'CPU'))
  // One after the other: they set up through the same global variable.
  const finder = await start('IMAGE')
  const follower = await start('VIDEO')
  // The first search compiles the model for the GPU, which can take seconds. Do it before saying we're ready.
  finder.detect(new OffscreenCanvas(64, 64))
  follower.detectForVideo(new OffscreenCanvas(64, 64), performance.now())
  return { finder, follower }
}

const loading = load()
loading.then(() => reply({ type: 'ready' }), failed)

self.onmessage = async ({ data: { picture, following } }: MessageEvent<WorkerRequest>) => {
  try {
    const { finder, follower } = await loading
    const { landmarks, worldLandmarks, handedness } = following
      ? follower.detectForVideo(picture, performance.now())
      : finder.detect(picture)
    reply({
      type: 'result',
      detections: landmarks.map((joints, i) => ({
        side: handedness[i]?.[0]?.categoryName ?? '',
        joints: joints.map(({ x, y }) => ({ x, y })),
        shape: worldLandmarks[i].map(({ x, y, z }) => ({ x, y, z })),
      })),
    })
  } catch (error) {
    failed(error)
  } finally {
    picture.close()
  }
}
