/** Runs the hand tracker on its own thread, so searching never stalls the page. */
import type { HandLandmarker } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import type { Detection } from './handTracks'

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

async function load(): Promise<HandLandmarker> {
  const { HandLandmarker } = await import('@mediapipe/tasks-vision')
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      {
        baseOptions: { modelAssetPath: MODEL_PATH, delegate },
        // Each picture is a different zoom, so there's no motion for VIDEO mode to follow.
        runningMode: 'IMAGE',
        numHands: 2,
      },
    )
  const tracker = await create('GPU').catch(() => create('CPU'))
  // The first search compiles the model for the GPU, which can take seconds. Do it before saying we're ready.
  tracker.detect(new OffscreenCanvas(64, 64))
  return tracker
}

const loading = load()
loading.then(() => reply({ type: 'ready' }), failed)

self.onmessage = async ({ data: picture }: MessageEvent<ImageBitmap>) => {
  try {
    const tracker = await loading
    const { landmarks, worldLandmarks, handedness } = tracker.detect(picture)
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
