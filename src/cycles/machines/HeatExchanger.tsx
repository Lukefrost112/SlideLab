import { useId } from 'react'
import { MachineFrame, usePhase, useAmount } from '../draw.tsx'
import type { MachineProps, Port } from '../draw.tsx'
import { seqColor } from '../../live/ramp.ts'
import { exchanger as solve } from '../exchanger.ts'
import type { Exchanger } from '../exchanger.ts'

// Counterflow heat exchanger, cut open: the hot stream runs left to right along the top, the cold one right to left along the bottom, and
// between them a metal wall takes heat from the one and gives it to the other. Each stream is coloured, slice by slice, by its own
// temperature on the heat ramp (hot at the top of the scale, the cold inlet at the bottom), and the arrows through the wall are as long as
// the local temperature difference: long at the ends where the streams meet hottest and coldest, short where they come close.

export const HX_PORTS: Record<'hotIn' | 'hotOut' | 'coldIn' | 'coldOut', Port> = {
  hotIn: { x: 0, y: 92, side: 'left' }, hotOut: { x: 400, y: 92, side: 'right' }, coldIn: { x: 400, y: 208, side: 'right' }, coldOut: { x: 0, y: 208, side: 'left' },
}
export const HX_ROUTE: [number, number][] = [[0, 92], [400, 92]]

export interface HeatExchangerProps extends MachineProps {
  /** The solved exchanger (from `exchanger`). Default: a counterflow exchanger with water at 90 and 20 degC. */
  exchanger?: Exchanger
}

const DEFAULT = solve({ hot: { T: 90, C: 2000 }, cold: { T: 20, C: 3000 }, UA: 4000 })
const X0 = 24, X1 = 376

/** Colour of a stream at temperature T, on the fixed scale from the exchanger's cold inlet to its hot inlet. */
export const streamColor = (T: number, ex: Exchanger): string => seqColor(0.08 + 0.92 * Math.min(1, Math.max(0, (T - ex.input.cold.T) / (ex.input.hot.T - ex.input.cold.T))))

export function HeatExchanger(props: HeatExchangerProps) {
  const ex = props.exchanger ?? DEFAULT
  const counter = ex.input.arrangement === 'counter'
  const speed = useAmount(props.speed, 1)
  const turn = usePhase(speed * 0.5)
  const hid = useId().replace(/[^a-zA-Z0-9]/g, '')

  const cutaway = () => {
    const n = ex.profile.length - 1
    const w = (X1 - X0) / n
    const cold = (i: number) => ex.profile[i]!.cold // the cold stream's own temperature at position i, whichever way it flows
    const arrows = Array.from({ length: 9 }, (_, k) => {
      const f = (k + 0.5) / 9
      const i = Math.round(f * n)
      return { k, x: X0 + f * (X1 - X0), dT: ex.profile[i]!.hot - cold(i) }
    })
    const dMax = Math.max(...ex.profile.map((p) => p.hot - p.cold))
    const hotStreaks = Array.from({ length: 10 }, (_, k) => ({ k, x: X0 + ((k / 10 + turn * 0.6) % 1) * (X1 - X0), y: 78 + (k % 3) * 14 }))
    const coldStreaks = Array.from({ length: 10 }, (_, k) => {
      const f = (k / 10 + turn * 0.6) % 1
      return { k, x: counter ? X1 - f * (X1 - X0) : X0 + f * (X1 - X0), y: 194 + (k % 3) * 14 }
    })
    return (
      <g>
        <defs>
          <pattern id={`${hid}h`} width={14} height={14} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={14} stroke="var(--color-fg)" strokeWidth={2.2} opacity={0.22} />
          </pattern>
        </defs>
        <rect className="cy-shell" x={10} y={40} width={380} height={220} rx={22} />
        <rect x={10} y={40} width={380} height={220} rx={22} style={{ fill: `url(#${hid}h)` }} />
        {/* stubs */}
        {([[92, 'hot', 0], [208, 'cold', 0]] as const).map(([y, who]) => (
          <g key={who}>
            <path d={`M-2 ${y} L${X0 + 4} ${y}`} className="cy-pipe-wall" strokeWidth={41} />
            <path d={`M${X1 - 4} ${y} L402 ${y}`} className="cy-pipe-wall" strokeWidth={41} />
          </g>
        ))}
        {/* hot channel (top) and cold channel (bottom): one slice per sample, coloured by the stream's temperature there */}
        <rect className="cy-cavity" x={X0 - 4} y={64} width={X1 - X0 + 8} height={58} rx={6} />
        <rect className="cy-cavity" x={X0 - 4} y={180} width={X1 - X0 + 8} height={58} rx={6} />
        {ex.profile.slice(0, n).map((p, i) => (
          <g key={i}>
            <rect x={X0 + i * w - 0.4} y={66} width={w + 0.9} height={54} style={{ fill: streamColor(p.hot, ex) }} />
            <rect x={X0 + i * w - 0.4} y={182} width={w + 0.9} height={54} style={{ fill: streamColor((cold(i) + cold(i + 1)) / 2, ex) }} />
          </g>
        ))}
        <path d={`M-2 92 L${X0 + 6} 92`} className="cy-pipe-fluid" strokeWidth={32} style={{ stroke: streamColor(ex.input.hot.T, ex) }} />
        <path d={`M${X1 - 6} 92 L402 92`} className="cy-pipe-fluid" strokeWidth={32} style={{ stroke: streamColor(ex.hotOut, ex) }} />
        <path d={`M${X1 - 6} 208 L402 208`} className="cy-pipe-fluid" strokeWidth={32} style={{ stroke: streamColor(ex.input.cold.T, ex) }} />
        <path d={`M-2 208 L${X0 + 6} 208`} className="cy-pipe-fluid" strokeWidth={32} style={{ stroke: streamColor(counter ? ex.coldOut : ex.input.cold.T, ex) }} />
        {hotStreaks.map(({ k, x, y }) => <line key={k} x1={x - 9} x2={x + 9} y1={y} y2={y} className="cy-streak" opacity={0.55} />)}
        {coldStreaks.map(({ k, x, y }) => <line key={k} x1={x - 9} x2={x + 9} y1={y} y2={y} className="cy-streak" opacity={0.55} />)}
        {/* the wall between them, and the heat going through it */}
        <rect className="cy-part" x={X0 - 4} y={122} width={X1 - X0 + 8} height={58} rx={4} />
        {arrows.map(({ k, x, dT }) => {
          const len = 6 + 34 * (dT / dMax)
          const y0 = 151 - len / 2
          return <path key={k} className="cy-heat" d={`M${x - 4} ${y0} L${x + 4} ${y0} L${x + 4} ${y0 + len - 10} L${x + 11} ${y0 + len - 10} L${x} ${y0 + len + 4} L${x - 11} ${y0 + len - 10} L${x - 4} ${y0 + len - 10} Z`} />
        })}
      </g>
    )
  }

  const symbol = (
    <g>
      <rect className="cy-line" x={60} y={50} width={280} height={200} rx={16} style={{ fill: 'var(--color-surface)' }} />
      <path className="cy-line" d="M0 92 L60 92 M340 92 L400 92 M340 208 L400 208 M0 208 L60 208" />
      <path className="cy-line" d="M60 92 L340 92 M340 208 L60 208" opacity={0.0} />
      <path className="cy-line-thin" d="M100 92 L300 92 M300 208 L100 208 M150 120 L150 180 M200 120 L200 180 M250 120 L250 180" />
    </g>
  )
  return <MachineFrame {...props} name="HeatExchanger" ports={HX_PORTS} symbol={symbol} cutaway={cutaway} />
}
