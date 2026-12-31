import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { PRESETS, type Colorway } from '../data/colorways'
import { darkenForWhiteText, hexToHsv, hsvToHex, textOn, type Hsv } from '../lib/color'

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

const isHsv = (value: unknown): value is Hsv => {
  const color = value as Hsv | null
  return [color?.h, color?.s, color?.v].every((n) => typeof n === 'number' && Number.isFinite(n))
}

/** The colors set on `:root` in index.css. */
function defaultColorway(): Colorway {
  const styles = getComputedStyle(document.documentElement)
  const values = ['--room', '--light', '--waves'].map((name) => styles.getPropertyValue(name).trim())
  if (!values.every((value) => HEX.test(value))) return PRESETS[0].colorway
  const [room, light, waves] = values.map(hexToHsv)
  return { room, light, waves }
}

/** Saved picks belong to one default, so changing the default in CSS shows up right away. */
const storageKey = ({ room, light, waves }: Colorway) => `colorway:${[room, light, waves].map(hsvToHex).join(':')}`

function loadColorway(): { key: string; initial: Colorway } {
  const fallback = defaultColorway()
  const key = storageKey(fallback)
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Colorway | null
    if (saved && [saved.room, saved.light, saved.waves].every(isHsv)) return { key, initial: saved }
  } catch {}
  return { key, initial: fallback }
}

/** The picked colors, plus `applied`: the same colors with the room kept dark enough for white text. */
export function useColorway() {
  const [{ key, initial }] = useState(loadColorway)
  const [picked, setPicked] = useState(initial)
  const applied = useMemo<Colorway>(
    () => ({ ...picked, room: darkenForWhiteText(picked.room) }),
    [picked],
  )

  useLayoutEffect(() => {
    const { style } = document.documentElement
    style.setProperty('--room', hsvToHex(applied.room))
    style.setProperty('--light', hsvToHex(applied.light))
    style.setProperty('--waves', hsvToHex(applied.waves))
    style.setProperty('--on-light', textOn(applied.light))
  }, [applied])

  const pick = useCallback(
    (colorway: Colorway) => {
      setPicked(colorway)
      try {
        localStorage.setItem(key, JSON.stringify(colorway))
      } catch {}
    },
    [key],
  )

  return { picked, applied, pick }
}
