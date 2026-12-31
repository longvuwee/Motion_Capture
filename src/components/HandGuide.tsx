import { useEffect, useId, useRef, useState } from 'react'
import { GESTURES } from '../data/gestures'
import type { HandCamera } from '../hooks/useHandCamera'
import CloseButton from './CloseButton'
import GestureAnimation from './GestureAnimation'
import HandPreview from './HandPreview'
import HandTest from './HandTest'

interface HandGuideProps {
  open: boolean
  camera: Pick<HandCamera, 'status' | 'running' | 'frame' | 'watch'>
  onOpenChange: (open: boolean) => void
}

/** Asks for the camera, then shows the visitor's hands as the site sees them, above every motion it reacts to. The "i" button brings it back. */
const HandGuide = ({ open, camera, onOpenChange }: HandGuideProps) => {
  const toggle = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  // Kept here so it survives closing the popup. Off until they ask to see themselves.
  const [showPicture, setShowPicture] = useState(false)
  const showPreview = camera.status !== 'off'

  // Once someone moves on down the page, stop covering it.
  useEffect(() => {
    if (!open) return
    const start = window.scrollY
    const onScroll = () => {
      if (Math.abs(window.scrollY - start) > window.innerHeight / 2) onOpenChange(false)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [open, onOpenChange])

  const close = () => {
    onOpenChange(false)
    toggle.current?.focus()
  }

  return (
    <div onKeyDown={(event) => event.key === 'Escape' && open && close()}>
      {open && (
        <section
          id={panelId}
          aria-label="Hand motions"
          className={`absolute right-0 bottom-full mb-3 max-h-[calc(100svh-6rem)] w-[calc(100vw-2rem)] overflow-y-auto border border-white/15 bg-black/80 p-4 backdrop-blur-md sm:w-84 sm:p-5 ${showPreview ? 'xl:w-180' : ''}`}
        >
          <CloseButton onClick={close} />
          <h2 className="pr-8 text-2xl leading-none sm:text-3xl">
            {camera.running ? 'Use your hands' : 'Enable the camera to use your hands'}
          </h2>
          {/* Side by side when there's room, so the preview doesn't push motions out of view. */}
          <div className={showPreview ? 'xl:grid xl:grid-cols-[1fr_18.5rem] xl:gap-6' : undefined}>
            {showPreview && (
              <div>
                <HandPreview
                  status={camera.status}
                  running={camera.running}
                  frame={camera.frame}
                  showPicture={showPicture}
                  onShowPictureChange={setShowPicture}
                />
                {import.meta.env.DEV && camera.running && <HandTest camera={camera} />}
              </div>
            )}
            <ul className="mt-2 sm:mt-3 sm:space-y-2">
              {GESTURES.map((gesture) => (
                <li key={gesture.name} className="flex items-center gap-4">
                  <GestureAnimation gesture={gesture} />
                  <div>
                    {/* The font has one weight, so a thin outline makes it bold. */}
                    <h3 className="font-sans text-base leading-tight [-webkit-text-stroke:0.45px]">{gesture.name}</h3>
                    <p className="mt-2.5 text-sm leading-snug text-pretty">{gesture.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-sm leading-snug text-pretty">No camera? Pick colors on the wheel.</p>
          <p className="mt-2 text-xs leading-snug text-white/80 sm:mt-3">Your video never leaves this device.</p>
        </section>
      )}
      <button
        ref={toggle}
        type="button"
        aria-label="Hand motions"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => onOpenChange(!open)}
        className="grid size-12 place-items-center rounded-full border border-white/25 bg-black/70 backdrop-blur-md transition-transform duration-150 hover:border-white active:scale-97"
      >
        <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5.5" r="2" />
          <path d="M8.5 10h5v7.5H16V20H8v-2.5h2.5v-5h-2z" />
        </svg>
      </button>
    </div>
  )
}

export default HandGuide
