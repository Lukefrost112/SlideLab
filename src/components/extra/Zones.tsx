import type { ReactNode } from 'react'
import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { clamp01 } from '../chart/scales.ts'
import { useByStep, useStepIds } from '../util.ts'
import { useInks } from './useInk.tsx'
import { validateZones, zoneFraction, zoneIndex, zoneSpans } from './zones.ts'

export interface ZoneProps {
  /** Start of the range. Each range starts where the one before ended. */
  from: number
  to: number
  /** The name, short: `Too cold`. Written in the bar. */
  label: string
  /** One line or two under the range. */
  note?: ReactNode
  /** A picture for the range, drawn above it: any element, sized to fit the width of the range. */
  picture?: ReactNode
  /** Theme role, `series-N` or any CSS colour. Default: along the theme's diverging colours, cool to warm. */
  color?: string
}
export interface ZonesProps {
  /** Two to six ranges, low to high, touching. */
  zones: ZoneProps[]
  /** Written after the numbers: `°C`. */
  unit?: string
  /** Where the marker is at each step; it moves smoothly and stays where it was between steps that do not mention it. */
  marker?: Record<string, number>
  /** Equal width for every range instead of width by value, for a thin range that must stay readable. */
  even?: boolean
  width?: number
  height?: number
  title?: string
}

const BAR = 100, PIN = 84, TICKS = 48, NOTES = 120
/** Diverging steps for 2 to 6 ranges, cool to warm, taken from the theme. */
const DEFAULT_STEPS: Record<number, number[]> = { 2: [2, 6], 3: [2, 4, 6], 4: [2, 4, 6, 7], 5: [1, 2, 4, 6, 7], 6: [1, 2, 3, 5, 6, 7] }
const num = (v: number) => String(Number(v.toFixed(2)))

export function Zones(props: ZonesProps) {
  validateZones(props.zones)
  if (props.marker) {
    const ids = Object.keys(props.marker)
    ids.forEach((k) => zoneIndex(props.zones, props.marker![k]!))
  }
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

function Body(props: ZonesProps & { width: number; height: number }) {
  const { width: W, height: H, zones } = props
  const step = useStep()
  const ids = useStepIds()
  const spans = zoneSpans(zones, props.even)
  const fills = zones.map((z, i) => z.color ?? `var(--div-${DEFAULT_STEPS[zones.length]![i]})`)
  const { probe, ink } = useInks(fills)
  const hasPictures = zones.some((z) => z.picture)
  const hasNotes = zones.some((z) => z.note)
  // room for the notes: as many lines as the longest one needs in its range (a note that is not plain text counts as two lines)
  const noteLines = Math.max(1, ...zones.map((z, i) => (typeof z.note === 'string' ? Math.ceil((z.note.length * 0.5 * 30) / Math.max(40, spans[i]!.w * W - 24)) : 2)))
  const notes = hasNotes ? Math.min(NOTES, noteLines * 38 + 24) : 0
  const fixed = PIN + BAR + TICKS + notes
  const pic = hasPictures ? Math.max(0, H - fixed - 12) : 0
  const top = hasPictures ? 0 : Math.max(0, (H - fixed) / 2)
  const barY = top + pic + PIN

  // the marker: a fraction of the bar that tweens between steps; it exists from the first step that names it
  const mk = props.marker
  const first = mk ? Math.min(...Object.keys(mk).map((k) => ids.indexOf(k)).filter((i) => i >= 0)) : Infinity
  const shown = !!mk && step.index >= first
  const cur = mk ? pickLatest(mk, ids, step.index) : undefined
  const frac = useByStep({ [step.id]: cur === undefined ? 0 : zoneFraction(zones, cur, props.even) })
  const active = cur === undefined ? -1 : zoneIndex(zones, cur)
  const mx = frac * W

  return (
    <div className="sl-zn" style={{ width: W, height: H }} role="group" aria-label={props.title ?? `Ranges: ${zones.map((z) => z.label).join(', ')}`}>
      {probe}
      {hasPictures && zones.map((z, i) => (
        <div key={`p${i}`} className="sl-zn-pic" style={{ left: spans[i]!.x * W + 12, width: spans[i]!.w * W - 24, top, height: pic }}>{z.picture}</div>
      ))}
      {zones.map((z, i) => (
        <ZoneBar key={`b${i}`} z={z} x={spans[i]!.x * W} w={spans[i]!.w * W} y={barY} fill={fills[i]!} ink={ink[i]!} isActive={shown && i === active} />
      ))}
      {zones.map((z, i) => (i === 0 ? null : (
        <div key={`t${i}`} className="sl-zn-tick" style={{ left: spans[i]!.x * W, top: barY + BAR + 10 }}>{num(z.from)}{props.unit ? ` ${props.unit}` : ''}</div>
      )))}
      <div className="sl-zn-tick sl-zn-tick-l" style={{ left: 0, top: barY + BAR + 10 }}>{num(zones[0]!.from)}{props.unit ? ` ${props.unit}` : ''}</div>
      <div className="sl-zn-tick sl-zn-tick-r" style={{ right: 0, top: barY + BAR + 10 }}>{num(zones[zones.length - 1]!.to)}{props.unit ? ` ${props.unit}` : ''}</div>
      {hasNotes && zones.map((z, i) => (
        <div key={`n${i}`} className="sl-zn-note" style={{ left: spans[i]!.x * W + 12, width: spans[i]!.w * W - 24, top: barY + BAR + TICKS + 4 }}>{z.note}</div>
      ))}
      {shown && cur !== undefined && (
        <div className="sl-zn-pin" style={{ left: mx, top: barY - PIN }}>
          <div className="sl-zn-flag">{num(cur)}{props.unit ? ` ${props.unit}` : ''}</div>
          <div className="sl-zn-needle" />
        </div>
      )}
    </div>
  )
}

/** The value at this step, or the latest one given at an earlier step. */
function pickLatest(map: Record<string, number>, ids: string[], index: number): number | undefined {
  let best: number | undefined
  let at = -1
  for (const [k, v] of Object.entries(map)) {
    const i = ids.indexOf(k)
    if (i >= 0 && i <= index && i > at) { best = v; at = i }
  }
  return best
}

function ZoneBar(props: { z: ZoneProps; x: number; w: number; y: number; fill: string; ink: string; isActive: boolean }) {
  const step = useStep()
  const lift = useByStep({ [step.id]: props.isActive ? 1 : 0 }, { duration: 0.5, ease: 'power2.out' })
  const rise = 18 * clamp01(lift)
  return (
    <div className="sl-zn-bar" style={{ left: props.x + 1, width: props.w - 2, top: props.y - rise, height: BAR + rise, background: props.fill, color: props.ink, fontWeight: props.isActive ? 800 : 600 }}>
      <span>{props.z.label}</span>
    </div>
  )
}
