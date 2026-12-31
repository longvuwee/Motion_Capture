import { lazy, Suspense, useCallback, useRef, useState } from 'react'
import CameraToggle from './components/CameraToggle'
import ColorWheel from './components/ColorWheel'
import Contact from './components/Contact'
import HandGuide from './components/HandGuide'
import Hero from './components/Hero'
import MusicProvider from './components/MusicProvider'
import RecordPlayers from './components/RecordPlayers'
import type { RoomControls } from './components/RoomCanvas'
import ScrollThumb from './components/ScrollThumb'
import StandUp from './components/StandUp'
import { randomColorway } from './data/colorways'
import { useColorway } from './hooks/useColorway'
import { useHandCamera } from './hooks/useHandCamera'
import type { MusicControls } from './hooks/useMusicPlayer'
import { markRoomDrawn } from './lib/pageReady'

// Three.js is most of the bundle, so it loads on its own. The text waits for it; see pageReady.
const RoomCanvas = lazy(() =>
  import('./components/RoomCanvas').catch(() => {
    markRoomDrawn()
    return { default: () => <></> }
  }),
)

/** How much a held pinch changes the volume by moving one palm length to the right, about 10 cm. */
const VOLUME_PER_PALM = 0.4

/** The hand guide's cookie. It holds "closed" once a visitor has closed the guide or turned the camera on. */
const GUIDE_COOKIE = 'hand-guide'
const ONE_YEAR = 60 * 60 * 24 * 365

/** The hand guide, color wheel and camera messages share one corner, so only one is open at a time. */
type Panel = 'guide' | 'wheel' | null

function firstPanel(): Panel {
  try {
    return document.cookie.split('; ').includes(`${GUIDE_COOKIE}=closed`) ? null : 'guide'
  } catch {
    return 'guide'
  }
}

/** Stops the guide from opening by itself on later visits. */
function rememberGuide() {
  try {
    document.cookie = `${GUIDE_COOKIE}=closed; max-age=${ONE_YEAR}; path=/; samesite=lax`
  } catch {}
}

const App = () => {
  const { picked, applied, pick } = useColorway()
  const music = useRef<MusicControls>(null)
  const room = useRef<RoomControls>(null)
  const camera = useHandCamera((motion) => {
    if (motion.type === 'hold') music.current?.changeVolume(motion.slide * VOLUME_PER_PALM)
    else if (motion.type === 'doublePinch') music.current?.next()
    else if (motion.type === 'fist') music.current?.toggle()
    else if (motion.type === 'slap') room.current?.slap()
    else pick(randomColorway(picked))
  })
  const { clearFailure } = camera
  const [panel, setPanel] = useState(firstPanel)
  /** On the stool next to the man. The page stays put until they stand up. */
  const [seated, setSeated] = useState(false)

  const showPanel = useCallback((next: Panel) => {
    setPanel(next)
    // Whatever went wrong with the camera has been read by now, in the guide or beside the button.
    clearFailure()
    if (next !== 'guide') rememberGuide()
  }, [clearFailure])
  const showGuide = useCallback((open: boolean) => showPanel(open ? 'guide' : null), [showPanel])

  return (
    <>
      <Suspense>
        <RoomCanvas controls={room} colorway={applied} seated={seated} onSit={() => setSeated(true)} />
      </Suspense>
      <main inert={seated} className={`relative z-10 transition-opacity duration-300 ${seated ? 'opacity-0' : ''}`}>
        <MusicProvider controls={music}>
          <Hero />
          {/* Nothing but the room: the camera passes the ceiling and turns to the guitar wall. The record players scroll in during that turn. */}
          <div id="ceiling" aria-hidden="true" className="h-[130svh]" />
          <RecordPlayers />
        </MusicProvider>
        {/* Nothing but the room again: the camera turns to the counter and rests there, so visitors can take the free stool. */}
        <div id="seat" aria-hidden="true" className="h-[160svh]" />
        <Contact />
      </main>
      {/* Hidden rather than removed, or the browser's own scrollbar comes back and nudges the page. */}
      <div className={seated ? 'hidden' : undefined}>
        <ScrollThumb />
      </div>
      <StandUp seated={seated} onStand={() => setSeated(false)} />
      <div className="fixed right-4 bottom-4 z-20 flex gap-2 sm:right-6 sm:bottom-6">
        <ColorWheel
          open={panel === 'wheel'}
          onOpenChange={(open) => showPanel(open ? 'wheel' : null)}
          picked={picked}
          applied={applied}
          onChange={pick}
        />
        <CameraToggle
          status={camera.status}
          running={camera.running}
          showMessage={panel === null}
          onToggle={() => {
            // The guide stays open to show the visitor's hands.
            if (panel === 'guide') rememberGuide()
            else showPanel(null)
            camera.toggle()
          }}
          onClearFailure={clearFailure}
        />
        <HandGuide open={panel === 'guide'} camera={camera} onOpenChange={showGuide} />
      </div>
    </>
  )
}

export default App
