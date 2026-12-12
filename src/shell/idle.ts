import { useEffect, useState } from 'react'

/** True after `ms` without the pointer moving or a key being pressed: tools and the cursor go away while someone presents. */
export function useIdle(ms: number, startIdle = true): boolean {
  // Starts idle: tools appear when the pointer first moves, so a screenshot of a deck nobody touched shows only the deck.
  const [idle, setIdle] = useState(startIdle)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const wake = () => {
      setIdle(false)
      clearTimeout(t)
      t = setTimeout(() => setIdle(true), ms)
    }
    if (!startIdle) wake()
    for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, wake, { passive: true })
    return () => {
      clearTimeout(t)
      for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) removeEventListener(ev, wake)
    }
  }, [ms])
  return idle
}

/** True while the pointer is near the bottom edge of the window and has moved in the last `ms`: where the tool bars show up. Elsewhere they stay away from the slide (and from screenshots of it). */
export function useNearBottom(ms = 2500, zone = 90): boolean {
  const [near, setNear] = useState(false)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const on = (e: PointerEvent) => {
      clearTimeout(t)
      const inZone = e.clientY > innerHeight - zone || !!(e.target as Element | null)?.closest?.('[data-lab-dock]')
      setNear(inZone)
      if (inZone) t = setTimeout(() => setNear(false), ms)
    }
    addEventListener('pointermove', on, { passive: true })
    return () => {
      clearTimeout(t)
      removeEventListener('pointermove', on)
    }
  }, [ms, zone])
  return near
}
