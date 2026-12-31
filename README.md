# Motion Capture

Long Vu's portfolio, set in a dithered room. Turn the camera on to control it by hand:

- Pinch your thumb and index finger and let go to change the colors.
- Pinch twice, quickly, to skip to the next song.
- Pinch and hold, then move right for louder or left for quieter.
- Close your hand to play or pause the music.
- Sit next to Long at the counter, quickly turn or flick your open hand toward the camera to slap him.

```bash
pnpm install
pnpm dev
```

With the camera on, the "i" popup shows the hand skeleton the site is tracking. While running `pnpm dev` it also has a
"Test my motions" button, which asks for each motion and shows what the site took it for. "Save recording" keeps the joint
positions, never the picture, for tuning the numbers at the top of `src/lib/handTracks.ts`.

## Where things are

| To change | Edit |
|---|---|
| Name, email, links | `src/data/profile.ts` |
| Music | drop files named `Title - Artist.mp3` into `src/music`; each one appears in the player and gets a record player on the guitar wall, in order of file name |
| 8-bit icons | `src/components/PixelIcon.tsx` |
| How the record players look | `src/components/PixelTurntable.tsx` |
| Default colors | `--room`, `--light` and `--waves` in `src/index.css` (the Colorway panel's "Copy as CSS" gives you all three lines) |
| The font, its chunkiness and wobble | constants at the top of `scripts/make-display-font.py` |
| Color presets | `src/data/colorways.ts` |
| Furniture, lamps, camera angles | `src/graphics/room.ts` (`SHOTS` holds the five camera stops, `SEATED` the view from the free stool) |
| Guitars, stands, amp | `src/graphics/guitars.ts` |
| Kitchen counter, shelves, stools, wine | `src/graphics/kitchen.ts` |
| How often and how deeply the bar lamps flicker | `src/graphics/flicker.ts` |
| The man at the counter: his body, and how he turns to look at you | `src/graphics/drinker.ts` |
| His shirt: his build, the collar, buttons and seams, and how far he slumps or sits up | `src/graphics/shirt.ts` |
| His neck, and how it bends when he turns | `src/graphics/neck.ts` |
| His face, glasses and hair | `src/graphics/face.ts` |
| What a slap does to him, and for how long | `src/graphics/slap.ts` |
| Which stool is free to sit on | `FREE_SEAT` in `src/graphics/kitchen.ts` |
| How long sitting down takes | `SIT_TIME` in `src/graphics/stage.ts` |
| How long the camera rests at the counter | the height of `#seat` in `src/App.tsx` |
| The goodbye text | `src/components/Contact.tsx` |
| The koi: how many, how big, how fast, how they swim | `src/graphics/koi.ts` |
| When the camera moves as you scroll | `measureCues` in `src/components/RoomCanvas.tsx` |
| How long the camera takes to reach the guitar wall and record players | the height of `#ceiling` in `src/App.tsx` |
| Dot size | `DOT_SIZE` in `src/lib/dotMasks.ts` |
| How the text builds up, and how fast | `src/hooks/useDotBuild.ts` |
| Dithering, warped light on the ceiling and counter | `src/graphics/shaders.ts` |
| Pinch and fist sensitivity, how quick a double pinch is, when a pinch becomes a hold, how hands are searched for | constants at the top of `src/lib/handTracks.ts` |
| How far and how quickly a wrist has to turn to count as a slap | `SLAP_GROWTH`, `SLAP_WIDE` and `SLAP_SECONDS` in `src/lib/handTracks.ts` |
| How far you move to change the volume | `VOLUME_PER_PALM` in `src/App.tsx` |
| Hand motions shown in the camera popup | `src/data/gestures.ts` |
| Hand poses the popup can animate | `POSES` in `src/lib/handPoses.ts` |
| Animation speed, hand size and angle | constants at the top of `src/lib/drawGesture.ts` |
| Which random colors a pinch can pick | `randomColorway` in `src/data/colorways.ts` |

## Adding a hand motion

Each entry in `src/data/gestures.ts` gets its own row and animation in the popup. A hand has a side, a pose
(`indexPinch`, `middlePinch`, `ringPinch`, `pinkyPinch`, `fist` or `open`) and an optional drag, in palm lengths. `turns` turns it at the wrist. Set `quick` to
1 or 2 for quick pinches instead of a held pose. Pinching with both hands and pulling them apart is:

```ts
{
  motion: 'pull',
  name: 'Pinch and pull',
  description: 'Pinch with both hands, then pull them apart.',
  hands: [
    { side: 'left', pose: 'indexPinch', drag: { x: -0.7, y: 0 } },
    { side: 'right', pose: 'indexPinch', drag: { x: 0.7, y: 0 } },
  ],
}
```

This only draws the motion. Detecting it goes in `src/lib/handTracks.ts`: `readPose` spots a pinch or a closed hand, and
`update` tells quick, double and held pinches apart. Add its name to
`HandMotion` there too. What each one does is in the `useHandCamera` call in `src/App.tsx`.

## Camera and privacy

- The popup opens by itself until a visitor closes it, scrolls away or turns the camera on. A `hand-guide` cookie
  remembers that for a year. Delete the cookie to see the popup again.
- The camera starts only from the button. Turning it off stops every track.
- The picture never leaves the browser, and only appears in the popup if you tick "Show camera picture". The model and WebAssembly files are served from this site.
- MediaPipe sends usage metrics to Google by default. `src/lib/handWorker.ts` refuses those requests, and the
  Content Security Policy in `index.html` (`connect-src 'self'`) blocks any made by the page itself. If you add
  analytics or an API, add its address to that policy.
- Browsers only allow the camera on `localhost` or HTTPS.
