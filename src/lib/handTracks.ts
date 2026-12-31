/**
 * Decides where in the camera picture to look for hands, follows the ones it
 * finds, and spots the motions they make.
 *
 * The hand tracker shrinks whatever it's given to about 192px, so a hand across
 * the room vanishes in a full frame. Searching square sections, then staying
 * zoomed in on each hand, keeps distant hands large enough to read.
 */

export interface Point {
  x: number
  y: number
}

export interface Point3D extends Point {
  z: number
}

/** A square section of the camera picture, in camera pixels. */
export interface Region extends Point {
  size: number
}

export interface Detection {
  side: string
  /** 21 joints, 0-1 within the region that was searched. */
  joints: Point[]
  /** The same joints in 3D, in meters around the middle of the hand. Unlike `joints`, turning the hand doesn't squash them. */
  shape: Point3D[]
}

export type HandPose = 'open' | 'pinch' | 'fist'

/** Something a hand did that the page can react to. */
export type HandMotion =
  /** Sent once. A single pinch waits until it's too late for a second one. */
  | { type: 'pinch' | 'doublePinch' | 'fist' }
  /** Sent for every frame a pinch is held. `slide` is how far the hand moved to the person's right since the last one, in palm lengths. */
  | { type: 'hold'; slide: number }

export interface TrackedHand {
  id: number
  /** The person's own left or right. */
  side: string
  /** 21 joints in camera pixels, not mirrored. */
  joints: Point[]
  /** Wrist to middle knuckle, in camera pixels. */
  palm: number
  /** The same joints in 3D; see `Detection`. */
  shape: Point3D[]
  /** Thumb tip to index tip, as a share of palm length. */
  gap: number
  /** How folded the index finger is, in degrees. */
  fold: number
  pose: HandPose
}

interface Track extends TrackedHand {
  /** The pose the last frames point to, for how many frames in a row, and the camera time of the first. */
  next: { pose: HandPose; frames: number; since: number }
  /** Poses this hand has moved away from since its last motion, so it can make them again. */
  armed: { pinch: boolean; fist: boolean }
  /** Camera time the latest pinch began. */
  pinchedAt: number
  /** Whether that pinch can still turn into something, is being held, or already counted as the second of two. */
  pinch: 'new' | 'held' | 'spent'
  /** When a quick, finished pinch began, while there's still time for a second one. */
  waiting: number | null
  /** Position across the picture and palm length of a hand holding a pinch. */
  grip: { x: number; palm: number }
  seenAt: number
  /** Camera timestamps of the last frame searched for, and measured from, this hand. */
  triedFrame: number
  measuredFrame: number
}

const WRIST = 0
const THUMB_TIP = 4
const INDEX_KNUCKLE = 5
const INDEX_TIP = 8
const MIDDLE_KNUCKLE = 9
/** The four joints of the index, middle, ring and little fingers, knuckle to tip. */
const FINGERS = [
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
]
/** Joints a tucked thumb lies across: the knuckle and middle joint of the first three fingers. */
const THUMB_RESTS = [5, 6, 9, 10, 13, 14]

/** Gap that starts a pinch, and the wider gap that ends it, so a wavering hand can't re-fire. */
const PINCH_CLOSED = 0.28
const PINCH_OPEN = 0.42
/** A pinch released sooner than this is quick. One that lasts longer is a hold. */
const HOLD_SECONDS = 0.4
/** Two quick pinches count as a pair if the second begins within this long of the first. */
const DOUBLE_SECONDS = 0.5
/*
 * What tells a fist from a pinch is how folded the index finger is. These come
 * from about 780 webcam photos of labeled gestures (the HaGRID set): a fist's
 * index finger is usually folded 130 to 160 degrees, and a pinch's 55 to 75.
 */
/** An index finger folded less than this can pinch. */
export const PINCH_FOLD = 90
/** In a fist, the index finger and at least two others are folded more than this. */
export const FIST_FOLD = 95
const FIST_OTHERS = 90
/** A hand counts as open again once they're folded less than this. */
const OPEN_FOLD = 60
const OPEN_OTHERS = 65
/** Degrees taken off the fold for each palm length the fingertip reaches past its knuckle in the picture. */
const REACH_WEIGHT = 60
/** Farthest a fist's thumb can be from the other fingers, in palm lengths. A thumbs-up measures about 0.9. */
const THUMB_TUCKED = 0.5
/** Frames a change has to last before it counts. */
const STEADY_FRAMES = 2
/** How much of the hand's latest movement counts right away. Lower is steadier but slower. */
const DRAG_SMOOTHING = 0.5

const MAX_HANDS = 2
/** How long a hand can go unseen before it's forgotten. */
const FORGET_AFTER_MS = 500
/** While following one hand, every nth search looks for the other. */
const SEARCH_EVERY = 4
/** Width of the zoomed-in view, in palm lengths. */
const FOLLOW_ZOOM = 6
const MIN_FOLLOW_SIZE = 130
/** Smallest share of the view a palm can fill and still be read reliably. */
const MIN_PALM_SHARE = 0.13

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/** The angle between a finger's first and last bones, in degrees: 0 is straight, and near 180 is folded back on itself. */
function bend(shape: Point3D[], [knuckle, middle, end, tip]: number[]) {
  const bone = (from: Point3D, to: Point3D) => [to.x - from.x, to.y - from.y, to.z - from.z]
  const first = bone(shape[knuckle], shape[middle])
  const last = bone(shape[end], shape[tip])
  const dot = first.reduce((sum, value, i) => sum + value * last[i], 0)
  return (Math.acos(clamp(dot / (Math.hypot(...first) * Math.hypot(...last)), -1, 1)) * 180) / Math.PI
}

/** What one frame shows about a hand's shape. */
function measure(joints: Point[], shape: Point3D[], palm: number) {
  const [index, ...others] = FINGERS.map((finger) => bend(shape, finger))
  // The 3D joints are partly guesswork, so how far the finger reaches in the picture has a say too.
  const reach = distance(joints[INDEX_TIP], joints[WRIST]) / distance(joints[INDEX_KNUCKLE], joints[WRIST])
  return {
    gap: distance(joints[THUMB_TIP], joints[INDEX_TIP]) / palm,
    fold: index - REACH_WEIGHT * (reach - 1),
    /** The second most folded of the other three, so one badly read finger doesn't matter. */
    others: others.sort((a, b) => b - a)[1],
    thumb: Math.min(...THUMB_RESTS.map((joint) => distance(joints[THUMB_TIP], joints[joint]))) / palm,
  }
}
type Look = ReturnType<typeof measure>

const looksClosed = ({ fold, others, thumb }: Look) => fold > FIST_FOLD && others > FIST_OTHERS && thumb < THUMB_TUCKED
const looksOpen = ({ fold, others }: Look) => fold < OPEN_FOLD && others < OPEN_OTHERS

/** The pose a hand shows now, given the one it was in. */
function readPose({ pose, armed }: Track, look: Look): HandPose {
  if (pose === 'fist') return looksOpen(look) ? 'open' : 'fist'
  if (armed.fist && looksClosed(look)) return 'fist'
  if (pose === 'pinch') return look.gap > PINCH_OPEN ? 'open' : 'pinch'
  return armed.pinch && look.gap < PINCH_CLOSED && look.fold < PINCH_FOLD ? 'pinch' : 'open'
}

/** Overlapping squares that cover the picture. */
function tile(width: number, height: number, size: number): Region[] {
  const steps = (length: number) => {
    const count = Math.ceil((length - size) / (size * 0.64)) + 1
    return Array.from({ length: count }, (_, i) => (count === 1 ? 0 : ((length - size) * i) / (count - 1)))
  }
  return steps(height).flatMap((y) => steps(width).map((x) => ({ x, y, size })))
}

export function createHandTracks(width: number, height: number) {
  const shortSide = Math.min(width, height)
  const near = tile(width, height, shortSide)
  // Raised hands are usually near the middle, so look there first.
  const center = { x: width / 2, y: height / 2 }
  const far = tile(width, height, shortSide / 2).sort(
    (a, b) =>
      distance({ x: a.x + a.size / 2, y: a.y + a.size / 2 }, center) -
      distance({ x: b.x + b.size / 2, y: b.y + b.size / 2 }, center),
  )
  const searches = [...near, ...far]

  let tracks: Track[] = []
  let searchIndex = 0
  let step = 0
  let nextId = 1

  const around = (points: Point[], size: number): Region => {
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const x = (Math.min(...xs) + Math.max(...xs)) / 2
    const y = (Math.min(...ys) + Math.max(...ys)) / 2
    return { x: clamp(x - size / 2, 0, width - size), y: clamp(y - size / 2, 0, height - size), size }
  }

  const follow = (track: Track): Region => {
    const others = tracks.filter((other) => other !== track)
    if (others.length > 0) {
      // Watch both hands in one view when they're close enough together.
      const points = tracks.flatMap((t) => t.joints)
      const spread = Math.max(
        Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x)),
        Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y)),
      )
      const size = spread * 1.5
      const smallest = Math.min(...tracks.map((t) => t.palm))
      if (size <= shortSide && smallest / size >= MIN_PALM_SHARE) return around(points, size)
    }
    return around(track.joints, clamp(track.palm * FOLLOW_ZOOM, Math.min(MIN_FOLLOW_SIZE, shortSide), shortSide))
  }

  const contains = (region: Region, track: Track) => {
    const { x, y } = track.joints[MIDDLE_KNUCKLE]
    return x >= region.x && y >= region.y && x <= region.x + region.size && y <= region.y + region.size
  }

  return {
    get hands(): TrackedHand[] {
      return tracks
    },

    /** The section to search next, or null to wait for the next camera frame. */
    nextRegion(frameTime: number): Region | null {
      step++
      const searching = tracks.length === 0 || (tracks.length < MAX_HANDS && step % SEARCH_EVERY === 0)
      if (searching) return searches[searchIndex++ % searches.length]

      const due = tracks.filter((t) => t.triedFrame !== frameTime).sort((a, b) => a.seenAt - b.seenAt)
      if (due.length === 0) return null
      const region = follow(due[0])
      due[0].triedFrame = frameTime
      for (const track of due) if (contains(region, track)) track.triedFrame = frameTime
      return region
    },

    /** Takes what was found in a region. Returns the motions hands made since the last one. */
    update(region: Region, detections: Detection[], frameTime: number, now: number): HandMotion[] {
      const motions: HandMotion[] = []
      const matched = new Set<Track>()

      for (const detection of detections) {
        const joints = detection.joints.map((p) => ({
          x: region.x + p.x * region.size,
          y: region.y + p.y * region.size,
        }))
        const palm = distance(joints[WRIST], joints[MIDDLE_KNUCKLE])
        const separation = (track: Track) => distance(track.joints[MIDDLE_KNUCKLE], joints[MIDDLE_KNUCKLE])
        const nearest = [...tracks].sort((a, b) => separation(a) - separation(b))[0] as Track | undefined

        let track = nearest && separation(nearest) < 1.6 * Math.max(palm, nearest.palm) ? nearest : undefined
        if (track && matched.has(track)) continue
        if (!track) {
          if (tracks.length >= MAX_HANDS) continue
          track = {
            id: nextId++,
            side: detection.side,
            joints,
            palm,
            shape: detection.shape,
            gap: 1,
            fold: 0,
            pose: 'open',
            next: { pose: 'open', frames: 0, since: frameTime },
            // A hand that comes into view already closed isn't closing.
            armed: { pinch: true, fist: false },
            pinchedAt: 0,
            pinch: 'new',
            waiting: null,
            grip: { x: 0, palm },
            seenAt: now,
            triedFrame: frameTime,
            measuredFrame: -1,
          }
          tracks.push(track)
        }
        matched.add(track)

        track.side = detection.side
        track.joints = joints
        track.palm = palm
        track.shape = detection.shape
        const look = measure(joints, detection.shape, palm)
        track.gap = look.gap
        track.fold = look.fold
        track.seenAt = now

        // The same frame can be searched twice. Count it once.
        if (track.measuredFrame === frameTime) continue
        track.measuredFrame = frameTime
        // In many fists the thumb is well away from the index tip, so only a hand that isn't one can get ready to pinch.
        if (track.pose === 'open' && look.gap > PINCH_OPEN && look.fold < PINCH_FOLD) track.armed.pinch = true
        if (looksOpen(look)) track.armed.fist = true
        // Pinches have a fairly straight index finger from start to end. A closing hand doesn't.
        if (track.pose === 'pinch' && look.fold > FIST_FOLD) track.pinch = 'spent'

        const pose = readPose(track, look)
        const { x } = joints[MIDDLE_KNUCKLE]
        if (pose === track.pose) {
          track.next = { pose, frames: 0, since: frameTime }
          if (pose !== 'pinch') continue
          if (track.pinch === 'held') {
            // The picture isn't mirrored, so the person's right is its left.
            const step = (track.grip.x - x) * DRAG_SMOOTHING
            track.grip.x -= step
            motions.push({ type: 'hold', slide: step / track.grip.palm })
          } else if (track.pinch === 'new' && frameTime - track.pinchedAt >= HOLD_SECONDS) {
            track.pinch = 'held'
            track.grip = { x, palm }
            motions.push({ type: 'hold', slide: 0 })
          }
          continue
        }

        if (track.next.pose !== pose) track.next = { pose, frames: 0, since: frameTime }
        track.next.frames++
        if (track.next.frames < STEADY_FRAMES) continue
        const { since } = track.next
        track.next.frames = 0
        track.pose = pose
        if (pose === 'open') {
          const quick = track.pinch === 'new' && since - track.pinchedAt < HOLD_SECONDS
          if (quick) track.waiting = track.pinchedAt
          track.pinch = 'spent'
        } else if (pose === 'fist') {
          // A closing hand can look like a pinch on the way, so any pinch just before a fist doesn't count.
          track.armed = { pinch: false, fist: false }
          track.pinch = 'spent'
          track.waiting = null
          motions.push({ type: 'fist' })
        } else {
          const second = track.waiting !== null && since - track.waiting < DOUBLE_SECONDS
          track.armed.pinch = false
          track.pinchedAt = since
          track.pinch = second ? 'spent' : 'new'
          if (second) {
            track.waiting = null
            motions.push({ type: 'doublePinch' })
          }
        }
      }

      for (const track of tracks) {
        if (track.waiting === null || frameTime - track.waiting < DOUBLE_SECONDS) continue
        // A second pinch or a fist may have begun in time but not lasted long enough to be sure of yet.
        const { pose, frames, since } = track.next
        if (pose !== 'open' && frames > 0 && since - track.waiting < DOUBLE_SECONDS) continue
        track.waiting = null
        motions.push({ type: 'pinch' })
      }

      tracks = tracks.filter((track) => now - track.seenAt <= FORGET_AFTER_MS)
      return motions
    },
  }
}
