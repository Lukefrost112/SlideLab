import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { bestInk, contrastRatio, parseRgb } from './heat.ts'
import type { Rgb } from './heat.ts'

const FALLBACK: { css: string; rgb: Rgb }[] = [{ css: '#ffffff', rgb: [255, 255, 255] }, { css: '#000000', rgb: [0, 0, 0] }]

/**
 * The ink (a CSS colour) that reads on each of `fills` (CSS colours or `var(--...)`), found by looking at the colours the
 * theme really gives: the theme's text colour or surface colour when one reaches 4.6:1, else pure white or black.
 * Render `probe` once inside a `position: relative` box; it is invisible and takes no room.
 */
export function useInks(fills: string[]): { probe: ReactNode; ink: string[] } {
  const host = useRef<HTMLDivElement>(null)
  const [ink, setInk] = useState<string[]>(() => fills.map(() => 'var(--color-fg)'))
  const key = fills.join('|')
  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const read = (i: number) => parseRgb(getComputedStyle(el.children[i] as HTMLElement).backgroundColor)
    const fg = read(fills.length), bg = read(fills.length + 1)
    const inks = [{ css: 'var(--color-fg)', rgb: fg ?? ([0, 0, 0] as Rgb) }, { css: 'var(--color-bg)', rgb: bg ?? ([255, 255, 255] as Rgb) }, ...FALLBACK]
    const next = fills.map((_, b) => {
      const fill = read(b)
      if (!fill) return 'var(--color-fg)'
      const theme = inks.slice(0, 2).find((k) => contrastRatio(fill, k.rgb) >= 4.6)
      return (theme ?? inks[bestInk(fill, inks.map((k) => k.rgb))]!).css
    })
    setInk((old) => (old.join() === next.join() ? old : next))
  }, [key])
  const probe = (
    <div ref={host} className="sl-hm-probe" aria-hidden>
      {fills.map((f, i) => <i key={i} style={{ background: f }} />)}
      <i style={{ background: 'var(--color-fg)' }} />
      <i style={{ background: 'var(--color-bg)' }} />
    </div>
  )
  return { probe, ink }
}
