import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { HandMotion, Point, Point3D } from '../lib/handTracks'
import type { HandCamera } from './useHandCamera'

type Motion = HandMotion['type']

/** What the test asks for. Fists sit next to pinches, since those are the easiest to mix up. */
const STEPS: Motion[] = ['pinch', 'fist', 'doublePinch', 'fist', 'hold', 'fist', 'pinch', 'doublePinch', 'fist', 'hold']
/** Time to read the next motion and open the hand, then time to do it. */
const READY_MS = 1800
const DO_MS = 3000

/** Joint positions and what the site made of them. There's no picture in here. */
interface Recording {
  width: number
  height: number
  steps: { wanted: Motion; start: number }[]
  motions: { time: number; type: Motion }[]
  frames: { time: number; hands: { id: number; side: string; joints: number[][]; shape: number[][] }[] }[]
}

const newRecording = (): Recording => ({ width: 0, height: 0, steps: [], motions: [], frames: [] })
const flat = ({ x, y }: Point) => [x, y].map((value) => Math.round(value * 10) / 10)
const flat3D = ({ x, y, z }: Point3D) => [x, y, z].map((value) => Math.round(value * 10000) / 10000)

/** Asks for one motion after another and notes what the site saw. Runs while the camera is on. */
export function useHandTest({ frame, watch }: Pick<HandCamera, 'frame' | 'watch'>) {
  const [step, setStep] = useState<{ index: number; doing: boolean } | null>(null)
  const [results, setResults] = useState<{ wanted: Motion; seen: Motion[] }[]>([])
  const recording = useRef(newRecording())
  const testing = step !== null

  const handleMotion = useEffectEvent(({ type }: HandMotion) => {
    if (!step) return
    const { motions, steps } = recording.current
    const last = motions.at(-1)
    motions.push({ time: performance.now(), type })
    // The test doesn't ask for slaps, and moving a hand into place can look like one.
    if (type === 'slap') return
    // A hold reports every frame. Once is enough.
    if (type === 'hold' && last?.type === 'hold') return
    // Counts toward the latest step until the next one starts, because some motions are only sure a moment later.
    const index = steps.length - 1
    setResults((all) => all.map((result, i) => (i === index ? { ...result, seen: [...result.seen, type] } : result)))
  })

  useEffect(() => watch((motion) => handleMotion(motion)), [watch])

  useEffect(() => {
    if (!testing) return
    let frameId = 0
    let last = frame.current
    const record = () => {
      frameId = requestAnimationFrame(record)
      const latest = frame.current
      if (!latest || latest === last) return
      last = latest
      recording.current.width = latest.width
      recording.current.height = latest.height
      recording.current.frames.push({
        time: performance.now(),
        hands: latest.hands.map(({ id, side, joints, shape }) => ({ id, side, joints: joints.map(flat), shape: shape.map(flat3D) })),
      })
    }
    record()
    return () => cancelAnimationFrame(frameId)
  }, [testing, frame])

  useEffect(() => {
    if (!step) return
    const { index, doing } = step
    const next = () => {
      if (doing) return setStep({ index: index + 1, doing: false })
      if (index === STEPS.length) return setStep(null)
      recording.current.steps.push({ wanted: STEPS[index], start: performance.now() })
      setStep({ index, doing: true })
    }
    const timer = window.setTimeout(next, doing ? DO_MS : READY_MS)
    return () => window.clearTimeout(timer)
  }, [step])

  const start = () => {
    recording.current = newRecording()
    setResults(STEPS.map((wanted) => ({ wanted, seen: [] })))
    setStep({ index: 0, doing: false })
  }

  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(recording.current)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'hand-test.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  /** `wanted` is missing for the last moment, while the final motion is still being decided. */
  const current = step && { ...step, wanted: STEPS.at(step.index), total: STEPS.length }
  return { current, results, start, save }
}
