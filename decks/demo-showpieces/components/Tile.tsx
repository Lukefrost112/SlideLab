import { useState } from 'react'
import type { ReactNode } from 'react'
import { StepLoop, isSoftwareGL } from 'slidelab'
import type { StepLoopProps } from 'slidelab'

// One tile of the numbered gallery: a live picture of an effect, its number, and a caption in plain words.
// The picture loops by itself from the lab clock. On a computer without a GPU only the tile under the pointer (or focused, or touched) plays,
// the others hold the moment that shows the effect best. A click or tap opens the effect's own slide.

export const TILE = { w: 560, h: 330 }
const weak = isSoftwareGL()

export function Tile(props: {
  n: number
  title: string
  /** Slide id to open, in this deck. */
  to: string
  /** What to press once it is open, if the effect needs it. */
  hint?: string
  /** Run these children in a loop (any step-driven effect). Leave out when the child moves on its own. */
  loop?: Omit<StepLoopProps, 'children' | 'playing'>
  children?: ReactNode
  /** Children that want to know whether to play (custom moving pictures). */
  render?: (playing: boolean) => ReactNode
}) {
  const { n, title, to, hint, loop, children, render } = props
  const letter = String.fromCharCode(64 + n) // letters, because numbers are for the tour deck
  const [active, setActive] = useState(false)
  const playing = !weak || active
  const inner = render ? render(playing) : children
  return (
    <a
      className="tile"
      href={`#/demo-showpieces/${to}`}
      aria-label={`${letter}. ${title}${hint ? `. ${hint}` : ''}`}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      onPointerDown={() => setActive(true)}
      style={{ position: 'relative', display: 'block', width: TILE.w, textDecoration: 'none', color: 'var(--color-fg)' }}
    >
      <div
        className="tile-pic"
        style={{
          position: 'relative',
          width: TILE.w,
          height: TILE.h,
          overflow: 'hidden',
          borderRadius: 22,
          background: 'color-mix(in srgb, var(--color-bg) 93%, var(--color-fg))',
          boxShadow: `0 0 0 ${active ? 4 : 2}px ${active ? 'var(--color-accent)' : 'color-mix(in srgb, var(--color-fg) 38%, transparent)'}`,
          transition: 'box-shadow 0.2s',
        }}
        aria-hidden="true"
      >
        {loop ? <StepLoop {...loop} offset={(loop.offset ?? 0) + n * 0.9} playing={playing}>{inner}</StepLoop> : inner}
        <span
          data-lab-allow="contrast text-overlap text-covered"
          style={{ position: 'absolute', left: 18, top: 10, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 64, lineHeight: 1, letterSpacing: '-0.03em', color: 'var(--color-accent)' }}
        >
          {letter}
        </span>
      </div>
      <div style={{ marginTop: 14, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 38, lineHeight: 1.15, letterSpacing: '-0.01em' }}>{title}</div>
      {hint && <div data-lab-allow="contrast" style={{ marginTop: 4, fontFamily: 'var(--font-mono)', fontSize: 26, letterSpacing: '0.04em', opacity: 0.8 }}>{hint}</div>}
    </a>
  )
}

/** The grid of a gallery slide: six tiles, three across. */
export function Grid(props: { kicker: string; children: ReactNode }) {
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <p data-lab-allow="contrast" style={{ position: 'absolute', left: 72, top: 68, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)' }}>{props.kicker}</p>
      <div style={{ position: 'absolute', left: 72, top: 124, display: 'grid', gridTemplateColumns: `repeat(3, ${TILE.w}px)`, columnGap: 48, rowGap: 28 }}>{props.children}</div>
    </div>
  )
}
