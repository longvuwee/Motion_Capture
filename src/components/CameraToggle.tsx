import { useRef, useState } from 'react'
import { cameraMessages } from '../data/cameraMessages'
import type { CameraStatus } from '../hooks/useHandCamera'
import CameraButton from './CameraButton'
import CloseButton from './CloseButton'

interface CameraToggleProps {
  status: CameraStatus
  running: boolean
  /** False while another panel is using the corner. The message is still announced. */
  showMessage: boolean
  onToggle: () => void
  /** Forgets why the camera couldn't start. */
  onClearFailure: () => void
}

const CameraToggle = ({ status, running, showMessage, onToggle, onClearFailure }: CameraToggleProps) => {
  const button = useRef<HTMLButtonElement>(null)
  // Closing one hint closes the rest until the camera is next turned on. A failure still shows.
  const [hintsClosed, setHintsClosed] = useState(false)
  const message = cameraMessages[status]
  const visible = message !== '' && showMessage && !(running && hintsClosed)

  const close = () => {
    if (running) setHintsClosed(true)
    else onClearFailure()
    button.current?.focus()
  }

  return (
    <div onKeyDown={(event) => event.key === 'Escape' && visible && close()}>
      <div
        className={
          visible
            ? 'absolute right-0 bottom-full mb-3 w-72 border border-white/15 bg-black/80 py-4 pr-12 pl-4 text-sm leading-snug backdrop-blur-md'
            : 'sr-only'
        }
      >
        <p role="status">{message}</p>
        {visible && <CloseButton onClick={close} />}
      </div>
      <CameraButton
        ref={button}
        running={running}
        onToggle={() => {
          setHintsClosed(false)
          onToggle()
        }}
      />
    </div>
  )
}

export default CameraToggle
