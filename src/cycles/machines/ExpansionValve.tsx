import { useId } from 'react'
import { PIPE_W, clamp01, useFluidColor, hash, MachineFrame, rounded, usePhase, useAmount } from '../draw.tsx'
import type { MachineProps, Port } from '../draw.tsx'

// Electronic expansion valve: liquid under high pressure comes up the inlet, squeezes through the gap between a needle and its seat,
// and expands into the outlet chamber. The needle lifts a little or a lot (`opening`). Behind the gap the pressure is low, some of the liquid
// flashes into vapour and the jet turns into a cold mixture of liquid and bubbles. The valve does no work and gives no heat:
// enthalpy in equals enthalpy out.

export const VALVE_PORTS: Record<'in' | 'out', Port> = { in: { x: 60, y: 300, side: 'bottom' }, out: { x: 400, y: 95, side: 'right' } }

export interface ExpansionValveProps extends MachineProps {
  /** 0 closed to 1 wide open. Default 0.5. */
  opening?: number | Record<string, number>
}

const SEAT_Y = 158 // top face of the seat plate
const SEAT_H = 14
const HOLE = 13 // half width of the orifice
const SLOPE = 0.36 // the needle's cone: half width per unit of height
const NX = 230 // axis of the needle
const LIFT = 34 // how far the needle travels

export function ExpansionValve(props: ExpansionValveProps) {
  const opening = clamp01(useAmount(props.opening, 0.5))
  const speed = useAmount(props.speed, 1)
  const turn = usePhase(speed * 0.45 * (0.3 + opening))
  const hid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const fluidColor = useFluidColor()
  const fin = props.fluidIn ?? { x: 0, t: 0.1 }
  const fout = props.fluidOut ?? { x: 0.3, t: 0 }
  const cIn = fluidColor(fin.x, fin.t ?? 0)
  const cOut = fluidColor(fout.x, fout.t ?? 0)
  const apex = SEAT_Y + HOLE / SLOPE - 2 - LIFT * opening // the needle's point; lifts as the valve opens
  const gap = Math.max(0, HOLE - SLOPE * (apex - SEAT_Y + 2))
  const inPath = rounded([[60, 302], [60, 214], [NX, 214], [NX, 176]], 34)
  const chamber = 'M170 62 Q170 52 182 52 L336 52 Q352 52 352 68 L352 122 Q352 140 334 140 L170 140 Z'
  const shoulder = apex - 18 / SLOPE

  const cutaway = () => {
    const n = 20
    const bubbles = Array.from({ length: n }, (_, k) => {
      const f = (k / n + turn) % 1
      const side = hash(k, 5) - 0.5
      const x = NX + (side < 0 ? -1 : 1) * HOLE * 0.6 + f * 112 * (side < 0 ? 0.5 : 1) + side * 10
      const y = SEAT_Y - 6 - f * 34 + side * (10 + 50 * f)
      return { k, x, y: Math.min(132, Math.max(66, y)), r: (2.5 + 8.5 * f) * (0.7 + 0.6 * hash(k, 7)) }
    })
    return (
      <g>
        <defs>
          <pattern id={`${hid}h`} width={14} height={14} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={14} stroke="var(--color-fg)" strokeWidth={2.2} opacity={0.22} />
          </pattern>
          <clipPath id={`${hid}c`}><path d={chamber} /></clipPath>
        </defs>
        {/* the valve body is solid metal: cut, so hatched; the channels are the clear parts */}
        <rect className="cy-shell" x={30} y={34} width={342} height={232} rx={24} />
        <rect x={30} y={34} width={342} height={232} rx={24} style={{ fill: `url(#${hid}h)` }} />
        {/* outlet chamber and neck */}
        <path d="M352 95 L402 95" className="cy-pipe-wall" strokeWidth={PIPE_W + 9} />
        <path d={chamber} className="cy-pipe-wall" strokeWidth={5} style={{ fill: cOut }} />
        <path d="M350 95 L402 95" className="cy-pipe-fluid" strokeWidth={PIPE_W} style={{ stroke: cOut }} />
        <path d="M356 95 L402 95" className="cy-pipe-flow" strokeWidth={5} strokeDashoffset={-turn * 72} />
        {/* the needle's bore */}
        <rect className="cy-cavity" x={NX - 13} y={36} width={26} height={22} />
        <g clipPath={`url(#${hid}c)`}>
          {bubbles.map(({ k, x, y, r }) => <circle key={k} className="cy-bubble" cx={x} cy={y} r={r} style={{ fill: 'var(--cy-vapour)' }} opacity={gap > 0.6 ? 0.95 : 0} />)}
        </g>
        {/* inlet channel: liquid under pressure */}
        <path d={inPath} className="cy-pipe-wall" strokeWidth={PIPE_W + 9} />
        <path d={inPath} className="cy-pipe-fluid" strokeWidth={PIPE_W} style={{ stroke: cIn }} />
        <path d={inPath} className="cy-pipe-flow" strokeWidth={5} strokeDashoffset={-turn * 72} />
        {/* seat: two jaws round the orifice */}
        <rect className="cy-part" x={NX - 46} y={SEAT_Y} width={46 - HOLE} height={SEAT_H} rx={3} />
        <rect className="cy-part" x={NX + HOLE} y={SEAT_Y} width={46 - HOLE} height={SEAT_H} rx={3} />
        {/* needle: stem, shoulder, cone */}
        <path className="cy-part" d={`M${NX - 8} 30 L${NX - 8} ${shoulder} L${NX - 18} ${shoulder} L${NX} ${apex} L${NX + 18} ${shoulder} L${NX + 8} ${shoulder} L${NX + 8} 30 Z`} />
        {/* stepper motor that drives the stem */}
        <rect className="cy-part" x={NX - 40} y={0} width={80} height={40} rx={8} />
        <rect className="cy-copper" x={NX - 29} y={9} width={58} height={13} rx={4} />
      </g>
    )
  }

  const symbol = (
    <g>
      <path className="cy-line" d="M60 300 L60 95 L400 95" />
      <path className="cy-line" d="M170 50 L170 140 L290 50 L290 140 Z" style={{ fill: 'var(--color-surface)' }} />
      <path className="cy-line" d="M120 190 L340 0" strokeWidth={4} />
      <path className="cy-fill-metal" d="M340 0 L316 8 L332 22 Z" />
    </g>
  )

  return <MachineFrame {...props} name="ExpansionValve" ports={VALVE_PORTS} symbol={symbol} cutaway={cutaway} />
}

/** The way the fluid goes through the valve, in box units. */
export const VALVE_ROUTE: [number, number][] = [[60, 300], [60, 214], [230, 214], [230, 150], [230, 95], [400, 95]]
