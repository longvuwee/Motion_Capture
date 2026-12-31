import type { PoseName } from '../lib/handPoses'
import type { HandMotion } from '../lib/handTracks'

export interface GestureHand {
  side: 'left' | 'right'
  /** What the hand does, from an open hand and back. Add new ones to `POSES` in src/lib/handPoses.ts. */
  pose: PoseName
  /** How far the hand moves while holding the pose, in palm lengths: x right, y up. */
  drag?: { x: number; y: number }
  /** Turns quickly at the wrist, from edge-on to flat. */
  turns?: boolean
}

export interface Gesture {
  /** What the tracker calls it. */
  motion: HandMotion['type']
  name: string
  /** How to do it and what it changes. */
  description: string
  /** Quick pinches, once or twice. Leave out for a pose that's held. */
  quick?: 1 | 2
  /** One or two hands. */
  hands: GestureHand[]
}

/** Hand motions the site reacts to. Each gets its own row and animation in the camera popup. */
export const GESTURES: Gesture[] = [
  {
    motion: 'pinch',
    name: 'Pinch',
    description: 'Touch your thumb to your index finger and let go to change the colors.',
    quick: 1,
    hands: [{ side: 'right', pose: 'indexPinch' }],
  },
  {
    motion: 'doublePinch',
    name: 'Pinch twice',
    description: 'Two quick pinches skip to the next song.',
    quick: 2,
    hands: [{ side: 'right', pose: 'indexPinch' }],
  },
  {
    motion: 'hold',
    name: 'Pinch and hold',
    description: 'Keep your fingers together, then move right for louder or left for quieter.',
    hands: [{ side: 'right', pose: 'indexPinch', drag: { x: 0.8, y: 0 } }],
  },
  {
    motion: 'fist',
    name: 'Close your hand',
    description: 'Go from an open hand to a fist to play or pause the music.',
    hands: [{ side: 'right', pose: 'fist' }],
  },
  {
    motion: 'slap',
    name: 'Secret motion',
    description: 'Hint: sit down.',
    hands: [{ side: 'right', pose: 'open', turns: true }],
  },
]

export const gestureFor = (motion: HandMotion['type']) => GESTURES.find((gesture) => gesture.motion === motion)!
