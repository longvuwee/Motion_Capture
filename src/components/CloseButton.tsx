/** The X in the top right corner of a pop-up. The pop-up has to be positioned. */
const CloseButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label="Close" className="absolute top-2 right-2 grid size-10 place-items-center">
    <svg viewBox="0 0 16 16" className="size-4" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M2 2l12 12M14 2L2 14" />
    </svg>
  </button>
)

export default CloseButton
