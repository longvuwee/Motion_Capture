import { useEffect, useEffectEvent } from 'react'

const TEXT_FIELD = 'input:not([type=range], [type=checkbox]), textarea, select, [contenteditable]'
/** Space presses or follows these when someone has moved to one with the keyboard. */
const CONTROL = 'button, a, input[type=checkbox], summary'

/** Runs `onPress` when the spacebar is pressed anywhere on the page, instead of scrolling. */
export function useSpacebar(onPress: () => void) {
  const press = useEffectEvent(onPress)

  useEffect(() => {
    // A clicked button keeps the focus, and space would press it again. Only leave space to
    // buttons for people who got there with the Tab key, since that's how they press them.
    let tabbing = false
    const onPointerDown = () => {
      tabbing = false
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') tabbing = true
      if (event.code !== 'Space' || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      const focused = event.target instanceof HTMLElement ? event.target : null
      if (event.defaultPrevented || focused?.closest(TEXT_FIELD)) return
      if (focused?.closest(CONTROL)) {
        if (tabbing) return
        // Otherwise some browsers still click it when the key comes back up.
        focused.blur()
      }
      event.preventDefault()
      if (!event.repeat) press()
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])
}
