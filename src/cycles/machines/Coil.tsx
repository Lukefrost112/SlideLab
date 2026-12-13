import { PIPE_W, clamp01, useFluidColor, hash, lerp, MachineFrame, pathSamples, roundedPoints, usePhase, useAmount } from '../draw.tsx'
import type { MachineProps, Port } from '../draw.tsx'
import { heatColor as rampColor } from '../heatRamp.ts'

// The two finned-tube coils share one drawing: a refrigerant tube folded into rows inside a housing of fins, with air going through.
// Evaporator: the liquid boils (bubbles grow, the tube turns from blue to orange) while the air that passes cools.
// Condenser: the vapour condenses (drops form and the tube turns from orange to blue) while the air that passes warms.

type Kind = 'evaporator' | 'condenser'
type Pt = readonly [number, number]
export const EVAPORATOR_PORTS: Record<'in' | 'out', Port> = { in: { x: 0, y: 95, side: 'left' }, out: { x: 60, y: 300, side: 'bottom' } }
export const CONDENSER_PORTS: Record<'in' | 'out', Port> = { in: { x: 400, y: 230, side: 'right' }, out: { x: 60, y: 0, side: 'top' } }

const PATH_OF: Record<Kind, Pt[]> = {
  evaporator: [[0, 95], [340, 95], [340, 205], [60, 205], [60, 300]],
  condenser: [[400, 230], [60, 230], [60, 150], [340, 150], [340, 70], [60, 70], [60, 0]],
}
const HOUSING = { x: 34, y: 28, w: 332, h: 244 }
const TUBE = PIPE_W

/** Vapour fraction and heat along the tube, f = 0 at the inlet to 1 at the outlet. */
function profile(kind: Kind, f: number, xin: number, xout: number, tin: number, tout: number, tsat = 0.1): { x: number; t: number } {
  if (kind === 'evaporator') {
    const q = clamp01(f / 0.78)
    return { x: lerp(xin, xout, q), t: f < 0.78 ? tin : lerp(tin, tout, (f - 0.78) / 0.22) }
  }
  // condenser: cool the hot gas, condense it, then cool the liquid
  const d = clamp01(f / 0.14), c = clamp01((f - 0.14) / 0.66)
  return { x: lerp(xin, xout, c), t: f < 0.14 ? lerp(tin, tsat, d) : f < 0.8 ? tsat : lerp(tsat, tout, (f - 0.8) / 0.2) }
}

function Coil(props: MachineProps & { kind: Kind }) {
  const { kind } = props
  const evap = kind === 'evaporator'
  const fluidColor = useFluidColor()
  const speed = useAmount(props.speed, 1)
  const turn = usePhase(speed * 0.5)
  const fin = props.fluidIn ?? (evap ? { x: 0.25, t: 0 } : { x: 1, t: 1 })
  const fout = props.fluidOut ?? (evap ? { x: 1, t: 0.15 } : { x: 0, t: 0.1 })
  const pts = roundedPoints(PATH_OF[kind], 40, 8)
  const along = pathSamples(pts, 0)
  const N = 70
  const seg = Array.from({ length: N }, (_, i) => {
    const a = along.at(i / N), b = along.at((i + 1) / N)
    const m = profile(kind, (i + 0.5) / N, fin.x, fout.x, fin.t ?? 0, fout.t ?? 0, fout.tSat ?? fin.tSat)
    return { a, b, color: fluidColor(m.x, m.t) }
  })
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  const ports = evap ? EVAPORATOR_PORTS : CONDENSER_PORTS

  const cutaway = () => {
    const fins: number[] = []
    for (let x = HOUSING.x + 20; x < HOUSING.x + HOUSING.w - 8; x += 17) fins.push(x)
    // air: vertical streaks through the fins, between the tube rows and over them; colour is temperature, on the theme's ramp
    const air: { x: number; f: number }[] = []
    for (let i = 0; i < 9; i++) air.push({ x: HOUSING.x + 38 + i * 36, f: hash(i, 3) })
    const airColor = (u: number) => rampColor(evap ? lerp(0.45, 0.05, u) : lerp(0.12, 0.8, u)) // u = 0 where the air enters
    const flowLen = 36
    const drift = turn * flowLen * 2
    // bubbles (evaporator) or drops (condenser) riding the fluid
    const items = Array.from({ length: evap ? 17 : 15 }, (_, k) => {
      const f = (k / (evap ? 17 : 15) + turn * 0.9) % 1
      const m = profile(kind, f, fin.x, fout.x, fin.t ?? 0, fout.t ?? 0, fout.tSat ?? fin.tSat)
      const p = along.at(f)
      const side = (hash(k, 1) - 0.5) * TUBE * 0.5
      return { f, m, x: p.x - p.dy * side, y: p.y + p.dx * side, k }
    })
    return (
      <g>
        <defs><clipPath id="cy-box-clip"><rect x={0} y={0} width={400} height={300} /></clipPath></defs>
        <rect className="cy-shell" x={HOUSING.x} y={HOUSING.y} width={HOUSING.w} height={HOUSING.h} rx={22} />
        <rect className="cy-cavity" x={HOUSING.x + 7} y={HOUSING.y + 7} width={HOUSING.w - 14} height={HOUSING.h - 14} rx={16} />
        {fins.map((x) => <line key={x} className="cy-fin" x1={x} x2={x} y1={HOUSING.y + 16} y2={HOUSING.y + HOUSING.h - 16} />)}
        {air.map(({ x, f }) => {
          const y0 = HOUSING.y + 18, y1 = HOUSING.y + HOUSING.h - 18
          const n = 5
          return Array.from({ length: n }, (_, j) => {
            const u = (((j + f) / n + (evap ? 1 - 1 : 0) + drift / ((y1 - y0) * n * 0.5)) % 1 + 1) % 1
            const yy = evap ? y0 + u * (y1 - y0) : y1 - u * (y1 - y0)
            const uu = evap ? u : u
            const len = 22
            const dir = evap ? 1 : -1
            return <line key={`${x}-${j}`} className="cy-air" x1={x} x2={x} y1={yy} y2={yy + dir * len} style={{ stroke: airColor(uu) }} opacity={clamp01(Math.min(u, 1 - u) * 6)} />
          })
        })}
        <path d={d} className="cy-pipe-wall" strokeWidth={TUBE + 9} />
        <g clipPath="url(#cy-box-clip)">
        {seg.map((s, i) => <line key={i} x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} stroke={s.color} strokeWidth={TUBE} strokeLinecap="round" />)}
        </g>
        {items.map(({ f, m, x, y, k }) => {
          if (evap) {
            const r = 2.5 + 8.5 * clamp01((f - 0.02) / 0.45) * (0.7 + 0.5 * hash(k, 2))
            return f < 0.84 ? <circle key={k} className="cy-bubble" cx={x} cy={y} r={r} style={{ fill: 'var(--cy-vapour)' }} opacity={clamp01((0.84 - f) * 12)} /> : null
          }
          const r = 2 + 6.5 * clamp01((1 - m.x) * 1.2) * (0.7 + 0.5 * hash(k, 2))
          return m.x < 0.97 && f < 0.82 ? <circle key={k} className="cy-drop" cx={x} cy={y} r={r} style={{ fill: 'var(--cy-liquid)' }} /> : null
        })}
        <path d={d} className="cy-pipe-flow" strokeWidth={5} strokeDashoffset={-turn * 72} />
      </g>
    )
  }

  // symbol: housing outline with the tube folded inside, drawn as one line
  const symbol = (
    <g>
      <rect className="cy-line" x={HOUSING.x + 6} y={HOUSING.y + 12} width={HOUSING.w - 12} height={HOUSING.h - 24} rx={8} style={{ fill: 'var(--color-surface)' }} />
      <path className="cy-line" d={roundedPoints(PATH_OF[kind], 26, 6).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')} />
    </g>
  )
  return <MachineFrame {...props} name={evap ? 'Evaporator' : 'Condenser'} ports={ports} symbol={symbol} cutaway={cutaway} />
}

export function Evaporator(props: MachineProps) {
  return <Coil {...props} kind="evaporator" />
}
export function Condenser(props: MachineProps) {
  return <Coil {...props} kind="condenser" />
}

/** The way the fluid goes through each coil, in box units: used to run a marker round the circuit. */
export const EVAPORATOR_ROUTE: [number, number][] = roundedPoints(PATH_OF.evaporator, 40, 8)
export const CONDENSER_ROUTE: [number, number][] = roundedPoints(PATH_OF.condenser, 40, 8)
