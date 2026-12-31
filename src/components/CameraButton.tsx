import type { Ref } from 'react'

interface CameraButtonProps {
  ref?: Ref<HTMLButtonElement>
  running: boolean
  onToggle: () => void
}

/** Both labels share one grid cell, so the button is always as wide as the longer one. */
const CameraButton = ({ ref, running, onToggle }: CameraButtonProps) => (
  <button
    ref={ref}
    type="button"
    onClick={onToggle}
    title={running ? undefined : 'Your video never leaves this device'}
    className="grid h-12 place-items-center border-2 border-white/80 bg-light px-5.5 text-[0.95rem] font-semibold whitespace-nowrap text-on-light transition-transform duration-150 *:[grid-area:1/1] active:scale-97"
  >
    <span className={running ? 'invisible' : undefined}>Enable Camera</span>
    <span className={running ? undefined : 'invisible'}>Disable Camera</span>
  </button>
)

export default CameraButton
