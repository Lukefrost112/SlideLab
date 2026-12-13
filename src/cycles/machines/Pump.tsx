import { useId } from 'react'
import { hash, MachineFrame, usePhase, useAmount, useFluidColor } from '../draw.tsx'
import type { MachineProps, Port } from '../draw.tsx'

// Centrifugal pump, cut across its axis. Liquid arrives along the axis (the pipe from the left runs up behind the impeller to its eye),
// the impeller flings it outwards between its curved vanes, and the volute, a casing whose channel grows round the impeller, gathers it
// and sends it out through the tangent at the top right. It turns anticlockwise, so the liquid at the right-hand side is going up.

export const PUMP_PORTS: Record<'in' | 'out', Port> = { in: { x: 0, y: 150, side: 'left' }, out: { x: 250, y: 0, side: 'top' } }
export const PUMP_ROUTE: [number, number][] = [[0, 150], [150, 150], [250, 150], [250, 0]]

const CX = 150, CY = 150
const R_IMP = 58, R_EYE = 16
const PHI0 = (102 / 180) * Math.PI // where the volute starts: the tongue, just past the top
const spiralAt = (u: number): { phi: number; r: number } => ({ phi: PHI0 + u * (2 * Math.PI - PHI0), r: 78 + 36 * u }) // the casing wall grows from the tongue round to the outlet in the east
const polar = (phi: number, r: number): [number, number] => [CX + r * Math.cos(phi), CY - r * Math.sin(phi)]

export function Pump(props: MachineProps) {
  const speed = useAmount(props.speed, 1)
  const turn = usePhase(speed * 0.45)
  const hid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const fluidColor = useFluidColor()
  const fin = props.fluidIn ?? { x: 0, t: 0.1 }
  const fout = props.fluidOut ?? { x: 0, t: 0.15 }
  const cIn = fluidColor(fin.x, fin.t ?? 0.1), cOut = fluidColor(fout.x, fout.t ?? 0.15)

  const cutaway = () => {
    const N = 80
    const outer = Array.from({ length: N + 1 }, (_, i) => { const { phi, r } = spiralAt(i / N); return polar(phi, r) })
    const inner = Array.from({ length: N + 1 }, (_, i) => polar(spiralAt(1 - i / N).phi, R_IMP + 3))
    const channel = `${outer.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')}${inner.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join('')}Z`
    const outlet = 'M250 152 L250 -2'
    const blades = 7
    const vanes = Array.from({ length: blades }, (_, k) => {
      const a0 = turn * 2 * Math.PI + (k / blades) * 2 * Math.PI
      return Array.from({ length: 11 }, (_, j) => {
        const u = j / 10, [x, y] = polar(a0 - 1.1 * u, R_EYE + (R_IMP - 4 - R_EYE) * u)
        return `${j ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
      }).join('')
    })
    const drops = Array.from({ length: 22 }, (_, k) => {
      const f = (k / 22 + turn * 0.9) % 1
      const [x, y] = polar(turn * 2 * Math.PI + hash(k, 2) * 6.28 - 1.1 * f, R_EYE + (R_IMP - 6 - R_EYE) * f)
      return { k, x, y }
    })
    const orbit = Array.from({ length: 16 }, (_, k) => {
      const f = (k / 16 + turn * 0.3) % 1
      const { phi, r } = spiralAt(f)
      const [x, y] = polar(phi, (R_IMP + 3 + r) / 2)
      return { k, x, y }
    })
    return (
      <g>
        <defs>
          <pattern id={`${hid}h`} width={14} height={14} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={14} stroke="var(--color-fg)" strokeWidth={2.2} opacity={0.22} />
          </pattern>
        </defs>
        {/* the casing is solid metal: cut, so hatched; the channels are the clear parts */}
        <rect className="cy-shell" x={22} y={22} width={256} height={256} rx={30} />
        <rect x={22} y={22} width={256} height={256} rx={30} style={{ fill: `url(#${hid}h)` }} />
        <path d={outlet} className="cy-pipe-wall" strokeWidth={41} />
        <path d={channel} className="cy-pipe-wall" strokeWidth={5} style={{ fill: cOut }} />
        <path d={outlet} className="cy-pipe-fluid" strokeWidth={32} style={{ stroke: cOut }} />
        <path d={outlet} className="cy-pipe-flow" strokeWidth={5} strokeDashoffset={turn * 120} />
        {orbit.map(({ k, x, y }) => <circle key={k} cx={x} cy={y} r={3.2} style={{ fill: 'var(--color-fg)' }} opacity={0.6} />)}
        {/* suction pipe: runs behind the casing to the eye of the impeller, so it is drawn faint where it is hidden */}
        <path d={`M-2 ${CY} L22 ${CY}`} className="cy-pipe-wall" strokeWidth={41} />
        <path d={`M-2 ${CY} L24 ${CY}`} className="cy-pipe-fluid" strokeWidth={32} style={{ stroke: cIn }} />
        <path d={`M0 ${CY} L22 ${CY}`} className="cy-pipe-flow" strokeWidth={5} strokeDashoffset={-turn * 120} />
        <path d={`M22 ${CY - 16} L${CX} ${CY - 16} M22 ${CY + 16} L${CX} ${CY + 16}`} className="cy-wall-line" strokeDasharray="3 10" opacity={0.6} />
        {/* impeller: a disc with curved vanes */}
        <circle cx={CX} cy={CY} r={R_IMP} className="cy-part" style={{ fill: cIn }} />
        {vanes.map((d, k) => <path key={k} d={d} className="cy-line" strokeWidth={6} />)}
        {drops.map(({ k, x, y }) => <circle key={k} cx={x} cy={y} r={3.2} style={{ fill: 'var(--color-fg)' }} opacity={0.6} />)}
        <circle cx={CX} cy={CY} r={R_EYE - 2} className="cy-cavity" />
        <circle cx={CX} cy={CY} r={7} className="cy-part" />
      </g>
    )
  }

  const symbol = (
    <g>
      <path className="cy-line" d={`M0 ${CY} L${CX - 62} ${CY}`} />
      <circle className="cy-line" cx={CX} cy={CY} r={66} style={{ fill: 'var(--color-surface)' }} />
      <path className="cy-line" d={`M${CX - 20} ${CY - 62} L${CX + 66} ${CY - 20} M${CX - 20} ${CY + 62} L${CX + 66} ${CY + 20}`} />
      <path className="cy-line" d={`M250 0 L250 ${CY - 66 + 20}`} />
    </g>
  )
  return <MachineFrame {...props} name="Pump" ports={PUMP_PORTS} symbol={symbol} cutaway={cutaway} />
}
