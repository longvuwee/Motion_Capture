/** Text waits this long at most, so a slow connection still gets something to read. */
const LONGEST_WAIT = 3000
const FONTS = ['1em "Room Serif Text"', '1em "Room Serif"']

let markRoomDrawn = () => {}
const roomDrawn = new Promise<void>((resolve) => {
  markRoomDrawn = resolve
})

/** Call once the room is on screen, or once it is clear that it never will be. */
export { markRoomDrawn }

let ready: Promise<unknown> | undefined

/** Resolves when the room and the fonts are in, so text never shows up early in the wrong font. */
export function pageReady() {
  ready ??= Promise.race([
    Promise.allSettled([roomDrawn, ...FONTS.map((font) => document.fonts.load(font))]),
    new Promise((resolve) => setTimeout(resolve, LONGEST_WAIT)),
  ])
  return ready
}
