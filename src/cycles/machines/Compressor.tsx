import { useId } from 'react'
import { useFluidColor, MachineFrame, Pipe, usePhase, useAmount } from '../draw.tsx'
import type { MachineProps, Port } from '../draw.tsx'

// Electric scroll compressor (what a car heat pump uses). Cutaway: the scroll seen along its axis, with the motor behind it.
// Gas comes in at the rim, is trapped between the two spiral walls and carried to the centre as the moving wall orbits (it does not turn),
// so the pockets shrink and the gas gets squeezed and hot; it leaves through the hole in the middle. The motor rotates the shaft at the same speed.

export const COMPRESSOR_PORTS: Record<'in' | 'out', Port> = { in: { x: 60, y: 0, side: 'top' }, out: { x: 0, y: 230, side: 'left' } }

const C = { x: 140, y: 152 } // centre of the scroll
const R = 112 // radius of the scroll housing
const A = 7.3 // base circle of the spiral walls
const TW = 7.6 // wall thickness
const ORB = Math.PI * A - TW // orbit radius: the walls just touch at their closest

/** Involute of a circle (a spiral whose turns are 2 pi A apart), from parameter t0 to t1, turned by `rot`, moved by (dx, dy). */
function involute(t0: number, t1: number, rot: number, dx: number, dy: number, n = 90): string {
  const c = Math.cos(rot), s = Math.sin(rot)
  let d = ''
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n
    const x = A * (Math.cos(t) + t * Math.sin(t)), y = A * (Math.sin(t) - t * Math.cos(t))
    d += `${i ? 'L' : 'M'}${(C.x + dx + x * c - y * s).toFixed(2)} ${(C.y + dy + x * s + y * c).toFixed(2)}`
  }
  return d
}
const T0 = 1.25
const T1 = Math.sqrt((((R - 7) / A) ** 2) - 1)

function arcBlock(r0: number, r1: number, a0: number, a1: number): string {
  const p = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
  return `M${p(r0, a0)}L${p(r1, a0)}A${r1} ${r1} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`
}

export function Compressor(props: MachineProps) {
  const speed = useAmount(props.speed, 1)
  // one orbit per turn of the shaft; 0.8 turns a second at full speed reads well and is slow enough to follow
  const turn = usePhase(speed * 0.8)
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const fluidColor = useFluidColor()
  const inLook = props.fluidIn ?? { x: 1, t: 0 }
  const outLook = props.fluidOut ?? { x: 1, t: 1 }
  const cold = fluidColor(inLook.x, inLook.t ?? 0)
  const hot = fluidColor(outLook.x, outLook.t ?? 1)
  const mid = `color-mix(in oklab, ${hot} 55%, ${cold})`
  const phi = 2 * Math.PI * turn
  const ox = ORB * Math.cos(phi), oy = ORB * Math.sin(phi)
  const rot = -0.5
  const D = { x: 62, y: 230 } // where the discharge passage meets the housing

  const cutaway = () => (
    <g>
      <defs>
        <radialGradient id={`${gid}g`} cx={C.x} cy={C.y} r={R} gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: hot }} />
          <stop offset="0.4" style={{ stopColor: mid }} />
          <stop offset="1" style={{ stopColor: cold }} />
        </radialGradient>
        <clipPath id={`${gid}c`}><circle cx={C.x} cy={C.y} r={R - 3} /></clipPath>
      </defs>
      {/* casing, filled with the cool suction gas that also flows round the motor */}
      <rect className="cy-shell" x={8} y={22} width={384} height={260} rx={36} />
      <rect x={14} y={28} width={372} height={248} rx={30} style={{ fill: cold }} opacity={0.16} />
      {/* motor, behind the scroll: stator with coils, rotor with magnets turning */}
      <g transform="translate(292 152)">
        <circle r={96} className="cy-part" />
        <circle r={69} className="cy-cavity" />
        {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} className="cy-copper" x={-15} y={-92} width={30} height={25} rx={7} transform={`rotate(${k * 60})`} />)}
        <g transform={`rotate(${turn * 360})`}>
          <circle r={57} className="cy-part" />
          {[0, 1, 2, 3].map((k) => <path key={k} d={arcBlock(34, 51, (k * Math.PI) / 2 + 0.14, ((k + 1) * Math.PI) / 2 - 0.14)} className="cy-moving" style={{ fill: k % 2 ? 'var(--color-surface)' : 'var(--color-accent-2)' }} />)}
          <rect x={-5} y={-24} width={10} height={14} rx={3} className="cy-fill-metal" />
        </g>
        <circle r={13} className="cy-part" />
      </g>
      {/* the shaft that joins motor and scroll (behind the scroll's plate, so only its end shows) */}
      {/* scroll: gas between the walls, coloured from cool at the rim to hot at the centre */}
      <circle cx={C.x} cy={C.y} r={R} style={{ fill: `url(#${gid}g)` }} className="cy-shell" />
      <g clipPath={`url(#${gid}c)`}>
        <path d={involute(T0, T1, rot + Math.PI, ox, oy)} className="cy-moving-wall" strokeWidth={TW} />
        <path d={involute(T0, T1, rot, 0, 0)} className="cy-fixed-wall" strokeWidth={TW} />
      </g>
      {/* discharge: through the plate behind (dashed, hidden) to the passage at the lower left */}
      <circle cx={C.x} cy={C.y} r={11} style={{ fill: hot }} className="cy-shell" strokeWidth={3.5} />
      <path d={`M${C.x} ${C.y} L${D.x} ${D.y}`} fill="none" strokeWidth={6} strokeLinecap="round" strokeDasharray="1 13" style={{ stroke: hot }} />
      <Pipe d={`M${D.x} ${D.y} L-2 ${D.y}`} color={hot} flow={turn * 0.8} />
      <Pipe d="M60 -2 L60 40" color={cold} flow={turn * 0.8} />
    </g>
  )

  // symbol: circle with a V pointing at the discharge, as drawn in refrigeration schematics
  const S = { x: 150, y: 150, r: 100 }
  const rim = (a: number) => [S.x + S.r * Math.cos(a), S.y + S.r * Math.sin(a)] as const
  const aD = Math.atan2(230 - S.y, 90 - S.x)
  const [v1x, v1y] = rim(aD + 1.95), [v2x, v2y] = rim(aD - 1.95), [dx, dy] = rim(aD)
  const symbol = (
    <g>
      <path className="cy-line" d={`M60 0 L60 ${S.y - Math.sqrt(S.r ** 2 - (60 - S.x) ** 2)}`} />
      <path className="cy-line" d={`M0 230 L${dx} ${dy}`} />
      <circle className="cy-line" cx={S.x} cy={S.y} r={S.r} style={{ fill: 'var(--color-surface)' }} />
      <path className="cy-line" d={`M${v1x} ${v1y} L${dx} ${dy} L${v2x} ${v2y}`} />
    </g>
  )

  return <MachineFrame {...props} name="Compressor" ports={COMPRESSOR_PORTS} symbol={symbol} cutaway={cutaway} />
}

/** The way the gas goes through the compressor, in box units. */
export const COMPRESSOR_ROUTE: [number, number][] = [[60, 0], [60, 70], [140, 152], [62, 230], [0, 230]]
