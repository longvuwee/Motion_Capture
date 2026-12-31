import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { PRESETS, type Colorway } from '../data/colorways'
import { hsvToHex, type Hsv } from '../lib/color'

type Part = keyof Colorway

const PARTS: { key: Part; label: string }[] = [
  { key: 'room', label: 'Room' },
  { key: 'light', label: 'Light' },
  { key: 'waves', label: 'Waves' },
]
/** How close a press must be, as a share of the wheel's radius, to grab a handle other than the active one. */
const GRAB_DISTANCE = 0.22

const handlePosition = ({ h, s }: Hsv) => {
  const angle = (h * Math.PI) / 180
  return { x: Math.sin(angle) * s, y: -Math.cos(angle) * s }
}

interface ColorWheelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  picked: Colorway
  applied: Colorway
  onChange: (colorway: Colorway) => void
}

const ColorWheel = ({ open, onOpenChange, picked, applied, onChange }: ColorWheelProps) => {
  const [active, setActive] = useState<Part>('room')
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle')
  const wheel = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (copied === 'idle') return
    const timer = window.setTimeout(() => setCopied('idle'), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  const update = (part: Part, change: Partial<Hsv>) =>
    onChange({ ...picked, [part]: { ...picked[part], ...change } })

  const pointOnWheel = (event: PointerEvent) => {
    const box = wheel.current!.getBoundingClientRect()
    return {
      x: ((event.clientX - box.left) / box.width) * 2 - 1,
      y: ((event.clientY - box.top) / box.height) * 2 - 1,
    }
  }

  const moveHandle = (part: Part, { x, y }: { x: number; y: number }) =>
    update(part, {
      h: ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360,
      s: Math.min(1, Math.hypot(x, y)),
    })

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointOnWheel(event)
    const distance = (part: Part) => {
      const handle = handlePosition(picked[part])
      return Math.hypot(handle.x - point.x, handle.y - point.y)
    }
    const nearest = PARTS.map(({ key }) => key).reduce((a, b) => (distance(b) < distance(a) ? b : a))
    const part = distance(nearest) < GRAB_DISTANCE ? nearest : active
    setActive(part)
    moveHandle(part, point)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) moveHandle(active, pointOnWheel(event))
  }

  const onHandleKey = (part: Part) => (event: KeyboardEvent) => {
    const { h, s } = picked[part]
    const step = event.shiftKey ? 15 : 3
    const moves: Record<string, Partial<Hsv>> = {
      ArrowRight: { h: (h + step) % 360 },
      ArrowLeft: { h: (h - step + 360) % 360 },
      ArrowUp: { s: Math.min(1, s + step / 100) },
      ArrowDown: { s: Math.max(0, s - step / 100) },
    }
    if (!moves[event.key]) return
    event.preventDefault()
    update(part, moves[event.key])
  }

  const copyColors = async () => {
    try {
      await navigator.clipboard.writeText(
        PARTS.map(({ key }) => `--${key}: ${hsvToHex(applied[key])};`).join('\n'),
      )
      setCopied('copied')
    } catch {
      setCopied('failed')
    }
  }

  const color = picked[active]
  const darkened = applied.room !== picked.room
  const sliderColors = {
    '--full': hsvToHex({ ...color, v: 1 }),
    '--thumb': hsvToHex(color),
  } as CSSProperties

  return (
    <div
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        onOpenChange(false)
        toggle.current?.focus()
      }}
    >
      {open && (
        <section
          id={panelId}
          aria-label="Colorway"
          className="absolute right-0 bottom-full mb-3 max-h-[calc(100svh-6rem)] w-72 overflow-y-auto border border-white/15 bg-black/80 p-5 backdrop-blur-md"
        >
          <div className="grid grid-cols-3 gap-2">
            {PARTS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={active === key}
                onClick={() => setActive(key)}
                className="border border-white/15 p-2 text-left aria-pressed:border-white"
              >
                <span
                  className="block h-7 border border-white/25"
                  style={{ background: hsvToHex(applied[key]) }}
                />
                <span className="mt-1.5 block leading-tight">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="block text-xs text-white/80 tabular-nums">{hsvToHex(applied[key])}</span>
                </span>
              </button>
            ))}
          </div>

          <div
            ref={wheel}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            className="color-wheel relative mx-auto mt-5 size-52 cursor-crosshair touch-none rounded-full"
          >
            {PARTS.map(({ key, label }) => {
              const { x, y } = handlePosition(picked[key])
              return (
                <span
                  key={key}
                  role="slider"
                  tabIndex={0}
                  aria-label={`${label} hue`}
                  aria-valuemin={0}
                  aria-valuemax={360}
                  aria-valuenow={Math.round(picked[key].h)}
                  aria-valuetext={`Hue ${Math.round(picked[key].h)} degrees, saturation ${Math.round(picked[key].s * 100)}%`}
                  onFocus={() => setActive(key)}
                  onKeyDown={onHandleKey(key)}
                  className={`absolute -translate-1/2 rounded-full border-3 border-white shadow-[0_0_0_1.5px_#000] ${
                    active === key ? 'z-1 size-8' : 'size-5'
                  }`}
                  style={{
                    left: `${50 + x * 50}%`,
                    top: `${50 + y * 50}%`,
                    background: hsvToHex(picked[key]),
                  }}
                />
              )
            })}
          </div>

          <label className="mt-5 block text-sm font-semibold">
            Brightness
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(color.v * 100)}
              onChange={(event) => update(active, { v: Number(event.target.value) / 100 })}
              style={sliderColors}
              className="brightness mt-2.5 block w-full"
            />
          </label>
          {darkened && (
            <p className="mt-3 text-xs leading-snug text-white/80">
              Room shown darker than you picked, so white text stays readable.
            </p>
          )}

          <div className="mt-5 grid grid-cols-3 gap-2">
            {PRESETS.map(({ name, colorway }) => (
              <button
                key={name}
                type="button"
                onClick={() => onChange(colorway)}
                className="border border-white/15 text-xs tracking-tight hover:border-white"
              >
                <span
                  className="block h-7"
                  style={{
                    background: `linear-gradient(to right, ${hsvToHex(colorway.room)} 50%, ${hsvToHex(colorway.waves)} 50% 75%, ${hsvToHex(colorway.light)} 75%)`,
                  }}
                />
                <span className="block py-1">{name}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={copyColors}
            className="mt-4 h-10 w-full rounded-full border border-white/30 text-sm font-semibold hover:border-white"
          >
            <span aria-live="polite">
              {{ idle: 'Copy as CSS', copied: 'Copied', failed: 'Copy failed' }[copied]}
            </span>
          </button>
        </section>
      )}

      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => onOpenChange(!open)}
        className="flex h-12 items-center gap-3 rounded-full border border-white/25 bg-black/70 px-3.5 sm:px-5 text-[0.95rem] font-semibold backdrop-blur-md transition-transform duration-150 hover:border-white active:scale-97"
      >
        <span className="color-wheel size-5 rounded-full" />
        <span className="max-sm:sr-only">Colorway</span>
      </button>
    </div>
  )
}

export default ColorWheel
