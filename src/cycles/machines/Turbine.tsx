import { useId } from 'react'
import { hash, lerp, MachineFrame, usePhase, useAmount, useFluidColor } from '../draw.tsx'
import type { MachineProps, Port } from '../draw.tsx'

// Axial steam turbine, cut along its axis. Steam comes in hot and dense at the left, and the passage widens (the casing flares and the
// rotor drum swells) because the steam expands as its pressure falls. Four stages: in each, fixed blades fastened to the casing turn
// the steam, and moving blades on the rotor drum take its push. The drum shows its turning with stripes that run across it.

export const TURBINE_PORTS: Record<'in' | 'out', Port> = { in: { x: 0, y: 150, side: 'left' }, out: { x: 400, y: 150, side: 'right' } }
export const TURBINE_ROUTE: [number, number][] = [[0, 150], [400, 150]]

const CY = 150
const X0 = 40, X1 = 360 // the casing's cavity
const casingR = (x: number): number => (x < 76 ? lerp(18, 48, ((x - X0) / (76 - X0)) ** 0.8) : x > 332 ? lerp(98, 18, ((x - 332) / (X1 - 332)) ** 1.2) : lerp(48, 98, (x - 76) / (332 - 76)))
const hubR = (x: number): number => (x < 66 || x > 328 ? 0 : lerp(20, 40, (x - 66) / (328 - 66)))
const STAGES = [112, 168, 224, 280]

export function Turbine(props: MachineProps) {
  const speed = useAmount(props.speed, 1)
  const turn = usePhase(speed * 0.4)
  const stream = usePhase(speed * 0.35)
  const hid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const fluidColor = useFluidColor()
  const fin = props.fluidIn ?? { x: 1, t: 1 }
  const fout = props.fluidOut ?? { x: 0.9, t: 0.35 }
  const cIn = fluidColor(fin.x, fin.t ?? 1), cOut = fluidColor(fout.x, fout.t ?? 0.3)

  const cutaway = () => {
    const xs = Array.from({ length: 41 }, (_, i) => lerp(X0, X1, i / 40))
    const top = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${(CY - casingR(x)).toFixed(1)}`).join('')
    const bot = [...xs].reverse().map((x) => `L${x.toFixed(1)} ${(CY + casingR(x)).toFixed(1)}`).join('')
    const cavity = `${top}${bot}Z`
    const hubTop = xs.filter((x) => x >= 66 && x <= 328)
    const hubPath = `M${hubTop[0]} ${CY - hubR(hubTop[0]!)} ${hubTop.map((x) => `L${x.toFixed(1)} ${(CY - hubR(x)).toFixed(1)}`).join('')} ${[...hubTop].reverse().map((x) => `L${x.toFixed(1)} ${(CY + hubR(x)).toFixed(1)}`).join('')} Z`
    // stripes on the drum: a point turning round the axis at angle a shows at height r sin(a); equal steps in angle bunch up at the edges
    const stripes = Array.from({ length: 9 }, (_, k) => ((k / 9 + turn) % 1) * 2 * Math.PI).filter((a) => Math.cos(a) > 0).map((a) => Math.sin(a))
    const particles = Array.from({ length: 30 }, (_, k) => {
      const f = (k / 30 + stream) % 1
      const x = lerp(X0 + 4, X1 - 4, f)
      const lane = hash(k, 3) < 0.5 ? -1 : 1
      const gap0 = hubR(x), gap1 = casingR(x)
      const u = 0.12 + 0.76 * hash(k, 9)
      const y = CY + lane * (gap0 + (gap1 - gap0) * u)
      const wob = 3 * Math.sin((x / 56) * Math.PI * 2 + k) // the steam is turned a little at each blade row
      return { k, x, y: y + wob * lane, len: 6 + 10 * f }
    })
    return (
      <g>
        <defs>
          <pattern id={`${hid}h`} width={14} height={14} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={14} stroke="var(--color-fg)" strokeWidth={2.2} opacity={0.22} />
          </pattern>
          <linearGradient id={`${hid}g`} gradientUnits="userSpaceOnUse" x1={X0} y1={0} x2={X1} y2={0}>
            <stop offset="0" style={{ stopColor: cIn }} />
            <stop offset="1" style={{ stopColor: cOut }} />
          </linearGradient>
          <clipPath id={`${hid}c`}><path d={cavity} /></clipPath>
        </defs>
        {/* casing: solid metal, cut */}
        <rect className="cy-shell" x={22} y={22} width={356} height={256} rx={26} />
        <rect x={22} y={22} width={356} height={256} rx={26} style={{ fill: `url(#${hid}h)` }} />
        {/* inlet and outlet pipes */}
        <path d={`M0 ${CY} L${X0 + 6} ${CY}`} className="cy-pipe-wall" strokeWidth={41} />
        <path d={`M${X1 - 6} ${CY} L400 ${CY}`} className="cy-pipe-wall" strokeWidth={41} />
        <path d={cavity} className="cy-pipe-wall" strokeWidth={5} style={{ fill: `url(#${hid}g)` }} />
        <path d={`M-2 ${CY} L${X0 + 10} ${CY}`} className="cy-pipe-fluid" strokeWidth={32} style={{ stroke: cIn }} />
        <path d={`M${X1 - 10} ${CY} L402 ${CY}`} className="cy-pipe-fluid" strokeWidth={32} style={{ stroke: cOut }} />
        <g clipPath={`url(#${hid}c)`}>
          {particles.map(({ k, x, y, len }) => <line key={k} x1={x - len / 2} x2={x + len / 2} y1={y} y2={y} className="cy-streak" opacity={0.7} />)}
          {STAGES.map((sx, i) => {
            const mirror = [-1, 1]
            return mirror.map((m) => {
              const r0 = hubR(sx), r1 = casingR(sx)
              const stator = `M${sx - 12} ${CY + m * (r1 + 2)} L${sx - 2} ${CY + m * (r1 + 2)} L${sx + 10} ${CY + m * (r0 + (r1 - r0) * 0.3)} L${sx} ${CY + m * (r0 + (r1 - r0) * 0.3)} Z`
              const rx = sx + 26, q0 = hubR(rx), q1 = casingR(rx)
              const rotor = `M${rx - 11} ${CY + m * (q0 - 2)} L${rx - 1} ${CY + m * (q0 - 2)} L${rx + 11} ${CY + m * (q1 - (q1 - q0) * 0.22)} L${rx + 1} ${CY + m * (q1 - (q1 - q0) * 0.22)} Z`
              return (
                <g key={`${i}${m}`}>
                  <path d={stator} className="cy-part" strokeWidth={2.5} />
                  <path d={rotor} className="cy-part" strokeWidth={2.5} style={{ fill: 'var(--color-accent-2)' }} />
                </g>
              )
            })
          })}
        </g>
        {/* rotor drum with its stripes, and the shaft through the middle */}
        <path d={hubPath} className="cy-part" />
        <g clipPath={`url(#${hid}c)`}>
          {stripes.map((s, i) => (
            <g key={i}>
              <line x1={74} x2={320} y1={CY + hubR(74) * s} y2={CY + hubR(320) * s} className="cy-line-thin" opacity={0.55} />
            </g>
          ))}
        </g>
        <rect className="cy-part" x={X0 + 14} y={CY - 7} width={X1 - X0 - 28} height={14} rx={7} />
      </g>
    )
  }

  const symbol = (
    <g>
      <path className="cy-line" d={`M0 ${CY} L90 ${CY}`} />
      <path className="cy-line" d={`M400 ${CY} L310 ${CY}`} />
      <path className="cy-line" d={`M90 ${CY - 38} L310 ${CY - 78} L310 ${CY + 78} L90 ${CY + 38} Z`} style={{ fill: 'var(--color-surface)' }} />
      <path className="cy-line" d={`M310 ${CY} L360 ${CY}`} strokeWidth={4} />
    </g>
  )
  return <MachineFrame {...props} name="Turbine" ports={TURBINE_PORTS} symbol={symbol} cutaway={cutaway} />
}
