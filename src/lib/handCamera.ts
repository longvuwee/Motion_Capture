import { createHandTracks, type HandMotion, type Region, type TrackedHand } from './handTracks'
import type { WorkerReply, WorkerRequest } from './handWorker'

/** Width and height of the picture sent to the hand tracker. */
const PICTURE_SIZE = 384

export type CameraFailure = 'blocked' | 'missing' | 'failed'

/** Everything known after one search. */
export interface HandFrame {
  hands: TrackedHand[]
  /** Camera picture size. */
  width: number
  height: number
  video: HTMLVideoElement
}

export interface HandCameraHandlers {
  /** The camera is running and looking for hands. */
  onReady(): void
  /** After every search, many times a second. */
  onFrame(frame: HandFrame): void
  /** Either hand made a motion. */
  onMotion(motion: HandMotion): void
  onFailure(reason: CameraFailure): void
}

function failureReason(error: unknown): CameraFailure {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'blocked'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing'
  return 'failed'
}

/** Starts the webcam and hand tracking. Returns a function that stops everything. */
export function startHandCamera({ onReady, onFrame, onMotion, onFailure }: HandCameraHandlers): () => void {
  let stopped = false
  let frameId = 0
  let stream: MediaStream | null = null
  let worker: Worker | null = null
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true

  const stop = () => {
    stopped = true
    cancelAnimationFrame(frameId)
    stream?.getTracks().forEach((track) => track.stop())
    video.pause()
    video.srcObject = null
    worker?.terminate()
  }

  const fail = (error: unknown) => {
    if (stopped) return
    stop()
    onFailure(failureReason(error))
  }

  const run = async () => {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('No camera API', 'NotFoundError')

    // Loaded on demand: visitors who never turn the camera on never download the tracker.
    // It warms up while the browser asks for permission, so there's less to wait for afterwards.
    const thread = new Worker(new URL('./handWorker.ts', import.meta.url), { type: 'module' })
    worker = thread
    thread.onerror = () => fail(new Error('Hand tracker crashed'))
    const warm = new Promise<void>((resolve, reject) => {
      thread.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.type === 'failed') reject(new Error(data.message))
        else resolve()
      }
    })
    // Handled below; this only stops a warning if it fails before the camera opens.
    warm.catch(() => {})

    const opened = await navigator.mediaDevices.getUserMedia({
      // A sharper picture is what makes distant hands readable. Lesser cameras give what they have.
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
      audio: false,
    })
    stream = opened
    // Turned off while the permission prompt was open.
    if (stopped) return opened.getTracks().forEach((track) => track.stop())
    opened.getVideoTracks()[0].addEventListener('ended', () => fail(new Error('Camera disconnected')))
    video.srcObject = opened
    await Promise.all([video.play(), warm])
    if (stopped) return

    const { videoWidth: width, videoHeight: height } = video
    const tracks = createHandTracks(width, height)
    let searched: { region: Region; frameTime: number } | null = null

    const search = async () => {
      if (stopped) return
      const frameTime = video.currentTime
      const region = tracks.nextRegion(frameTime)
      if (!region) {
        frameId = requestAnimationFrame(search)
        return
      }
      try {
        const picture = await createImageBitmap(video, region.x, region.y, region.size, region.size, {
          resizeWidth: PICTURE_SIZE,
          resizeHeight: PICTURE_SIZE,
        })
        if (stopped) return picture.close()
        searched = { region, frameTime }
        const request: WorkerRequest = { picture, following: region === tracks.view }
        thread.postMessage(request, [picture])
      } catch (error) {
        fail(error)
      }
    }

    thread.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if (stopped) return
      if (data.type === 'failed') return fail(new Error(data.message))
      if (data.type === 'result' && searched) {
        const { region, frameTime } = searched
        const motions = tracks.update(region, data.detections, frameTime, performance.now())
        onFrame({ hands: tracks.hands, width, height, video })
        motions.forEach(onMotion)
      }
      frameId = requestAnimationFrame(search)
    }

    onReady()
    search()
  }

  run().catch(fail)
  return stop
}
