const between = (low: number, high: number) => low + Math.random() * (high - low)

/** A run of one or two quick dips in a lamp's brightness. */
interface Dip {
  from: number
  to: number
  level: number
}

/**
 * Brightness for several lamps with tired bulbs, from 0 to 1. Each burns almost
 * steadily and dips at its own random moments, never together with another and
 * never more than three times in a second, so it can't turn into a strobe.
 */
export function createFlicker(count: number) {
  const lamps = Array.from({ length: count }, () => ({ dips: [] as Dip[], next: 0 }))
  let started = false
  /** No lamp starts to dip before this. */
  let quietUntil = 0

  return (time: number): number[] => {
    if (!started) for (const lamp of lamps) lamp.next = time + between(0.8, 4)
    started = true

    lamps.forEach((lamp) => {
      lamp.dips = lamp.dips.filter((dip) => dip.to > time)
      if (time < lamp.next) return
      if (time < quietUntil) {
        lamp.next = time + between(0.4, 1.5)
        return
      }
      let from = time
      for (let i = Math.random() < 0.45 ? 2 : 1; i > 0; i--) {
        const to = from + between(0.09, 0.2)
        lamp.dips.push({ from, to, level: between(0.3, 0.65) })
        from = to + between(0.1, 0.3)
      }
      quietUntil = from + 0.5
      lamp.next = from + between(2, 7)
    })
    return lamps.map(({ dips }) => dips.find((dip) => dip.from <= time)?.level ?? between(0.93, 1))
  }
}
