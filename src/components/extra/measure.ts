import { useCallback, useLayoutEffect, useRef, useState } from 'react'

/**
 * Heights of `n` boxes as the browser lays them out (layout pixels, so the CSS scale of the stage does not matter).
 * Pass the returned `ref(i)` to each box. Measured again when the web fonts arrive. Until the first measure the
 * guess `fallback` is used; the measure happens before the first paint.
 */
export function useHeights(n: number, fallback = 60): { ref: (i: number) => (el: HTMLElement | null) => void; heights: number[] } {
  const els = useRef<(HTMLElement | null)[]>([])
  const [heights, setHeights] = useState<number[]>(() => Array.from({ length: n }, () => fallback))
  const measure = useCallback(() => {
    const next = Array.from({ length: n }, (_, i) => els.current[i]?.offsetHeight || fallback)
    setHeights((old) => (old.length === next.length && old.every((v, i) => v === next[i]) ? old : next))
  }, [n, fallback])
  useLayoutEffect(() => {
    measure()
    let alive = true
    void document.fonts?.ready.then(() => { if (alive) measure() })
    return () => { alive = false }
  })
  const ref = useCallback((i: number) => (el: HTMLElement | null) => { els.current[i] = el }, [])
  return { ref, heights }
}
