import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { useByStep, useStepIds } from '../util.ts'
import { insideFirst, layoutHierarchy, leavesIn, validateLevels } from './hierarchy.ts'
import type { LevelSpec, Rect } from './hierarchy.ts'

export type { LevelSpec } from './hierarchy.ts'

export interface HierarchyProps {
  /** From the smallest thing up: `[{ name: 'Cell' }, { name: 'Module', count: 24 }, { name: 'Pack', count: 12 }]`. `count` is how many of the level below make one of this level. */
  levels: LevelSpec[]
  /** Which level is in focus at each step, by name; the view zooms there and stays until a step says otherwise. */
  focus: Record<string, string>
  width?: number
  height?: number
  title?: string
}

const HEAD = 150
const plural = (l: LevelSpec) => l.plural ?? `${l.name.toLowerCase()}s`

export function Hierarchy(props: HierarchyProps) {
  validateLevels(props.levels)
  const names = props.levels.map((l) => l.name)
  for (const [k, v] of Object.entries(props.focus)) {
    if (!names.includes(v)) throw new Error(`<Hierarchy> focus for step "${k}" names a level "${v}" that does not exist; the levels are ${names.join(', ')}`)
  }
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function Body(props: HierarchyProps & { width: number; height: number }) {
  const { levels } = props
  const step = useStep()
  const ids = useStepIds()
  const fw = props.width, fh = props.height - HEAD
  const L = layoutHierarchy(levels, fw, fh)
  const names = levels.map((l) => l.name)

  // the level in focus at this step: the latest one named at or before it (the first named one before that)
  let at = -1, level = 0
  const entries = Object.entries(props.focus)
  for (const [k, v] of entries) { const i = ids.indexOf(k); if (i >= 0 && i <= step.index && i > at) { at = i; level = names.indexOf(v) } }
  if (at < 0 && entries.length) level = names.indexOf(entries.sort((a, b) => ids.indexOf(a[0]) - ids.indexOf(b[0]))[0]![1])
  const f = useByStep({ [step.id]: level }, { duration: 1.4, ease: 'power2.inOut' })
  const lo = Math.max(0, Math.min(levels.length - 1, Math.floor(f)))
  const hi = Math.min(levels.length - 1, lo + 1)
  const t = f - lo
  const a = L.focus[lo]!, b = L.focus[hi]!
  const cam: Rect = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) }

  // a box is shown while it lies inside the first box of the level in focus; this blends between the two levels the camera is between
  const shown = (k: number, i: number) => {
    const inside = (m: number) => (i < insideFirst(levels, k, m) ? 1 : 0)
    return lerp(inside(lo), inside(hi), t)
  }
  const lv = levels[level]!
  const child = level > 0 ? levels[level - 1]! : undefined
  const total = leavesIn(levels, level)
  const detail = level === 0 ? `One ${lv.name.toLowerCase()}` : `${lv.count} ${plural(child!)}${level >= 2 ? ` · ${total} ${plural(levels[0]!)} in all` : ''}`

  return (
    <div className="sl-hi" style={{ width: props.width, height: props.height }} role="img" aria-label={props.title ?? `${names.join(' in ')}: ${levels.slice(1).map((l, i) => `${l.count} ${plural(levels[i]!)} make one ${l.name.toLowerCase()}`).join(', ')}`}>
      <div className="sl-hi-head">
        <span className="sl-hi-name">{lv.name}</span>
        <span className="sl-hi-detail">{detail}</span>
      </div>
      <svg className="sl-hi-svg" width={fw} height={fh} viewBox={`${cam.x} ${cam.y} ${cam.w} ${cam.h}`} preserveAspectRatio="xMidYMid meet" style={{ top: HEAD }} aria-hidden>
        {L.boxes.map((rects, k) => (k === 0 ? null : rects.map((r, i) => <rect key={`${k}-${i}`} className="sl-hi-box" x={r.x} y={r.y} width={r.w} height={r.h} rx={0.02 * Math.min(r.w, r.h)} strokeWidth={1.5 + k * 1.5} opacity={shown(k, i)} />)))}
        {L.boxes[0]!.map((r, i) => {
          const o = shown(0, i)
          if (o <= 0) return null
          return (
            <g key={`c${i}`} opacity={o}>
              <rect className="sl-hi-cap" x={r.x + r.w * 0.34} y={r.y} width={r.w * 0.32} height={r.h * 0.06} />
              <rect className="sl-hi-cell" x={r.x} y={r.y + r.h * 0.05} width={r.w} height={r.h * 0.95} rx={0.16 * r.w} />
            </g>
          )
        })}
      </svg>
    </div>
  )
}
