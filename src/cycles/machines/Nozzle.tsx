import { useId, useMemo } from 'react'
import { hash, MachineFrame, usePhase, useAmount } from '../draw.tsx'
import type { MachineProps, Port } from '../draw.tsx'
import { seqColor } from '../../live/ramp.ts'
import { nozzleFlow } from '../gasdynamics.ts'
import type { NozzleFlow } from '../gasdynamics.ts'

// Converging-diverging nozzle, cut along its axis. The wall is solid metal (hatched); the gas inside is coloured by its temperature on the
// heat ramp (fixed scale, 30 % to 100 % of the stagnation temperature) and the streaks run at the real local speed: slow in the wide inlet,
// quicker towards the throat, fastest at the exit. The shape and the colours both come from `flow`, the isentropic solution.

export const NOZZLE_PORTS: Record<'in' | 'out', Port> = { in: { x: 0, y: 150, side: 'left' }, out: { x: 400, y: 150, side: 'right' } }
export const NOZZLE_ROUTE: [number, number][] = [[0, 150], [400, 150]]

export interface NozzleProps extends MachineProps {
  /** The solved flow (from `nozzleFlow`). Default: air from a 500 kPa, 600 K reservoir through a nozzle that reaches Mach 2. */
  flow?: NozzleFlow
}

const CY = 150
const DEFAULT = nozzleFlow({ p0: 500e3, T0: 600, inletToThroat: 2.6, exitToThroat: 1.6875 })

/** Colour of the gas at a place, from its temperature relative to the stagnation temperature. */
export const gasColor = (T: number, T0: number): string => seqColor(Math.min(1, Math.max(0, (T / T0 - 0.3) / 0.7)) * 0.85 + 0.15)

export function Nozzle(props: NozzleProps) {
  const flow = props.flow ?? DEFAULT
  const speed = useAmount(props.speed, 1)
  const turn = usePhase(speed * 0.22)
  const hid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const pts = flow.points
  const rMax = Math.max(...pts.map((p) => p.radius))
  const S = Math.min(62, 112 / rMax) // box units per unit of radius
  const X = (x: number) => x * 400
  const top = (i: number) => CY - pts[i]!.radius * S
  const bot = (i: number) => CY + pts[i]!.radius * S
  const vMax = Math.max(...pts.map((p) => p.v))
  // travel time from the inlet to each section: a streak moves a fixed share of the whole trip per unit of time, so it speeds up where the gas does
  const clock = useMemo(() => {
    const t = [0]
    for (let i = 1; i < pts.length; i++) t.push(t[i - 1]! + (pts[i]!.x - pts[i - 1]!.x) / ((pts[i]!.v + pts[i - 1]!.v) / 2))
    return t.map((v) => v / t[t.length - 1]!)
  }, [pts])
  const where = (s: number): number => {
    let i = 1
    while (i < clock.length - 1 && clock[i]! < s) i++
    const u = (s - clock[i - 1]!) / (clock[i]! - clock[i - 1]! || 1)
    return i - 1 + Math.min(1, Math.max(0, u)) // fractional index
  }
  const at = (fi: number) => {
    const i = Math.min(pts.length - 2, Math.floor(fi)), u = fi - i
    return { x: X(pts[i]!.x + (pts[i + 1]!.x - pts[i]!.x) * u), r: (pts[i]!.radius + (pts[i + 1]!.radius - pts[i]!.radius) * u) * S, v: pts[i]!.v + (pts[i + 1]!.v - pts[i]!.v) * u }
  }

  const cutaway = () => {
    const ductTop = pts.map((_, i) => `${i ? 'L' : 'M'}${X(pts[i]!.x).toFixed(1)} ${top(i).toFixed(1)}`).join('')
    const ductBot = pts.map((_, i) => `L${X(pts[pts.length - 1 - i]!.x).toFixed(1)} ${bot(pts.length - 1 - i).toFixed(1)}`).join('')
    const duct = `${ductTop}${ductBot}Z`
    const body = `M0 ${CY - 134} L400 ${CY - 134} L400 ${CY + 134} L0 ${CY + 134} Z ${duct}`
    const n = 26
    const streaks = Array.from({ length: n }, (_, k) => {
      const s = (k / n + turn) % 1
      const a = at(where(s))
      const lane = (hash(k, 11) * 2 - 1) * 0.8 // across the duct, as a share of its radius
      const len = 4 + 34 * (a.v / vMax)
      return { k, x: a.x, y: CY + lane * a.r * 0.9, len }
    })
    return (
      <g>
        <defs>
          <pattern id={`${hid}h`} width={14} height={14} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={14} stroke="var(--color-fg)" strokeWidth={2.2} opacity={0.22} />
          </pattern>
          <clipPath id={`${hid}c`}><path d={duct} /></clipPath>
        </defs>
        <path className="cy-shell" fillRule="evenodd" d={body} />
        <path fillRule="evenodd" d={body} style={{ fill: `url(#${hid}h)` }} />
        <g clipPath={`url(#${hid}c)`}>
          {pts.slice(0, -1).map((p, i) => (
            <rect key={i} x={X(p.x) - 0.4} y={0} width={X(pts[i + 1]!.x - p.x) + 0.9} height={300} style={{ fill: gasColor((p.T + pts[i + 1]!.T) / 2, flow.input.T0) }} />
          ))}
          {streaks.map(({ k, x, y, len }) => <line key={k} x1={x - len / 2} x2={x + len / 2} y1={y} y2={y} className="cy-streak" />)}
        </g>
        <path className="cy-wall-line" d={ductTop} />
        <path className="cy-wall-line" d={ductBot.replace(/^L/, 'M').replace(/Z$/, '')} />
      </g>
    )
  }

  const symbol = (
    <g>
      <path className="cy-line" d={`M0 ${CY - 70} Q150 ${CY - 70} 170 ${CY - 18} Q190 ${CY - 18} 230 ${CY - 18} Q260 ${CY - 18} 400 ${CY - 62}`} fill="none" />
      <path className="cy-line" d={`M0 ${CY + 70} Q150 ${CY + 70} 170 ${CY + 18} Q190 ${CY + 18} 230 ${CY + 18} Q260 ${CY + 18} 400 ${CY + 62}`} fill="none" />
      <path className="cy-line" d={`M20 ${CY} L380 ${CY}`} strokeWidth={4} />
      <path className="cy-fill-metal" d={`M392 ${CY} L368 ${CY - 11} L368 ${CY + 11} Z`} />
    </g>
  )
  return <MachineFrame {...props} name="Nozzle" ports={NOZZLE_PORTS} symbol={symbol} cutaway={cutaway} />
}
