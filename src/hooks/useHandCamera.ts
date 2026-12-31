import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { startHandCamera, type CameraFailure, type HandFrame } from '../lib/handCamera'
import type { HandMotion } from '../lib/handTracks'

/** `searching`, `ready` and `used` are all "camera on", at different points of learning the hand motions. */
export type CameraStatus = 'off' | 'starting' | 'searching' | 'ready' | 'used' | CameraFailure

const RUNNING: CameraStatus[] = ['starting', 'searching', 'ready', 'used']

export type HandCamera = ReturnType<typeof useHandCamera>

export function useHandCamera(onMotion: (motion: HandMotion) => void) {
  const [status, setStatus] = useState<CameraStatus>('off')
  const running = RUNNING.includes(status)
  /** What the camera saw last, or null while it's off. A ref, because it changes many times a second. */
  const frame = useRef<HandFrame | null>(null)
  const watcher = useRef<((motion: HandMotion) => void) | null>(null)

  const handleMotion = useEffectEvent((motion: HandMotion) => {
    // Any hand that turns to the camera fast enough is a slap, so it doesn't show that someone has learned the motions.
    if (motion.type !== 'slap') setStatus('used')
    onMotion(motion)
    watcher.current?.(motion)
  })
  const handleFrame = useEffectEvent((latest: HandFrame) => {
    frame.current = latest
    if (status === 'searching' && latest.hands.length > 0) setStatus('ready')
  })

  useEffect(() => {
    if (!running) return
    const stop = startHandCamera({
      onReady: () => setStatus('searching'),
      onFrame: (latest) => handleFrame(latest),
      onMotion: (motion) => handleMotion(motion),
      onFailure: setStatus,
    })
    return () => {
      stop()
      frame.current = null
    }
  }, [running])

  /** Passes every motion to a second listener too, until the returned function is called. The motion test uses it. */
  const watch = useCallback((listener: (motion: HandMotion) => void) => {
    watcher.current = listener
    return () => {
      watcher.current = null
    }
  }, [])

  const toggle = useCallback(
    () => setStatus((current) => (RUNNING.includes(current) ? 'off' : 'starting')),
    [],
  )

  /** Goes back to plain "off" after the camera couldn't start. */
  const clearFailure = useCallback(
    () => setStatus((current) => (RUNNING.includes(current) ? current : 'off')),
    [],
  )

  return { status, running, frame, watch, toggle, clearFailure }
}
