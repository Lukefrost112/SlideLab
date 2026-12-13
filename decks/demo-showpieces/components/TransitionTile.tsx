import { useEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { clock, layerStyle, specOf } from 'slidelab'
import type { TransitionName } from '../../../src/core/types.ts'
import { TILE } from './Tile.tsx'

// A small picture of a slide transition: two cards of a 1920x1080 stage, scaled to the tile, played with the real `layerStyle`
// of the transition from the lab clock. Still: the middle of the move.

const CARDS = [
  { word: 'A', bg: 'linear-gradient(160deg, #22394a, #0e0f12)' },
  { word: 'B', bg: 'linear-gradient(160deg, #6a3318, #1a0f0a)' },
  { word: 'C', bg: 'linear-gradient(160deg, #2f4a3c, #0e0f12)' },
]

export function TransitionTile(props: { kind: TransitionName; playing: boolean; offset?: number }) {
  const { kind, playing, offset = 0 } = props
  const old = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLDivElement>(null)
  const labels = useRef<[HTMLSpanElement | null, HTMLSpanElement | null]>([null, null])
  useEffect(() => {
    const dur = specOf(kind).duration
    const ease = gsap.parseEase(specOf(kind).ease)
    const period = dur + 1.6
    const draw = () => {
      let k = 0
      let p = 0.5
      if (clock.mode === 'live' && playing) {
        const t = offset + clock.seconds
        k = Math.floor(t / period)
        const r = t - k * period
        p = r < 0.6 ? 0 : Math.min(1, (r - 0.6) / dur)
      }
      const e = ease(p)
      const o = old.current, n = next.current
      if (!o || !n) return
      const apply = (el: HTMLElement, pos: number, index: number) => {
        const s = layerStyle(kind, pos)
        el.style.transform = s.transform ?? ''
        el.style.opacity = String(s.opacity ?? 1)
        el.style.filter = s.filter ?? ''
        el.style.maskImage = el.style.webkitMaskImage = s.mask ?? ''
        el.style.maskSize = el.style.webkitMaskSize = s.maskSize ?? ''
        el.style.zIndex = String(s.z ?? index)
        const scrim = el.lastElementChild as HTMLElement
        scrim.style.opacity = String(s.scrim ?? 0)
      }
      apply(o, -e, 0)
      apply(n, 1 - e, 1)
      const a = CARDS[k % 3]!, b = CARDS[(k + 1) % 3]!
      o.style.background = a.bg
      n.style.background = b.bg
      if (labels.current[0]) labels.current[0].textContent = a.word
      if (labels.current[1]) labels.current[1].textContent = b.word
    }
    draw()
    return clock.subscribe(draw)
  }, [kind, playing, offset])
  const card = (ref: React.RefObject<HTMLDivElement | null>, slot: 0 | 1) => (
    <div ref={ref} style={{ position: 'absolute', inset: 0, borderRadius: 40, boxShadow: '0 0 0 6px rgba(255,255,255,0.35) inset', willChange: 'transform' }}>
      <span
        data-lab-allow="contrast text-clipped text-overlap text-covered off-stage outside-safe-area"
        ref={(el) => { labels.current[slot] = el }}
        style={{ position: 'absolute', left: 0, right: 0, top: 260, textAlign: 'center', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 560, lineHeight: 1, color: 'rgba(239,233,221,0.92)' }}
      />
      <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: 0, borderRadius: 40, pointerEvents: 'none' }} />
    </div>
  )
  const k = TILE.w / 1920
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: (TILE.w - 1920 * k) / 2, top: (TILE.h - 1080 * k) / 2, width: 1920, height: 1080, transform: `scale(${k})`, transformOrigin: '0 0' }}>
        {card(old, 0)}
        {card(next, 1)}
      </div>
    </div>
  )
}
