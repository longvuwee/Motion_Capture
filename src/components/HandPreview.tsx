import { useEffect, useRef, type RefObject } from 'react'
import { cameraMessages } from '../data/cameraMessages'
import type { CameraStatus } from '../hooks/useHandCamera'
import { drawHands } from '../lib/drawHands'
import type { HandFrame } from '../lib/handCamera'

interface HandPreviewProps {
  status: CameraStatus
  running: boolean
  /** What the camera saw last. Read on every redraw, so new frames don't re-render the page. */
  frame: RefObject<HandFrame | null>
  showPicture: boolean
  onShowPictureChange: (show: boolean) => void
}

/** The skeleton of the visitor's hands as the site tracks them, over the camera picture if they ask for it. */
const HandPreview = ({ status, running, frame, showPicture, onShowPictureChange }: HandPreviewProps) => {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current
    if (!running || !element) return
    // Live, so the skeleton follows the room's light color as it changes.
    const styles = getComputedStyle(element)
    let frameId = 0
    const draw = () => {
      drawHands(element, frame.current, showPicture, styles.color)
      frameId = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frameId)
  }, [running, frame, showPicture])

  return (
    <div className="mt-3 xl:mt-5">
      <div className="relative aspect-video overflow-hidden border border-white/15 bg-matte">
        {running && (
          <canvas ref={canvas} className="h-full w-full text-light [image-rendering:pixelated]" aria-hidden="true" />
        )}
        {/* Once a hand is in view the list below says what to do, so nothing covers the skeleton. */}
        {status !== 'ready' && (
          <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm leading-snug text-balance">
            {cameraMessages[status]}
          </p>
        )}
      </div>
      {running && (
        <label className="mt-1 flex min-h-10 w-fit cursor-pointer items-center gap-2.5 text-sm font-semibold">
          <input
            type="checkbox"
            checked={showPicture}
            onChange={(event) => onShowPictureChange(event.target.checked)}
            className="size-4.5 accent-light"
          />
          Show camera picture
        </label>
      )}
    </div>
  )
}

export default HandPreview
