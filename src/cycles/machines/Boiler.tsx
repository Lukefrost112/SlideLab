import { useId } from 'react'
import { hash, lerp, MachineFrame, pathSamples, roundedPoints, usePhase, useAmount, useFluidColor } from '../draw.tsx'
import type { MachineProps, Port } from '../draw.tsx'

// Water-tube boiler with a steam drum. Feed water enters at the left and runs in a tube back and forth through the furnace above the flames;
// it heats, starts to boil and rises as a mixture of water and steam bubbles into the drum. In the drum the steam separates from the water
// and leaves from the top. Flames flicker on a clock that only the lab clock drives.

export const BOILER_PORTS: Record<'in' | 'out', Port> = { in: { x: 0, y: 214, side: 'left' }, out: { x: 300, y: 0, side: 'top' } }
export const BOILER_ROUTE: [number, number][] = [[0, 214], [330, 214], [330, 182], [70, 182], [70, 80], [190, 80], [300, 80], [300, 0]]

const TUBE: [number, number][] = [[0, 214], [330, 214], [330, 182], [70, 182], [70, 100]]
const TW = 24 // the water tube's inner width
const DRUM = { x: 40, y: 30, w: 320, h: 90 }
const LEVEL = 82

export function Boiler(props: MachineProps) {
  const speed = useAmount(props.speed, 1)
  const turn = usePhase(speed * 0.4)
  const fire = usePhase(speed * 2.2)
  const hid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const fluidColor = useFluidColor()
  const fin = props.fluidIn ?? { x: 0, t: 0.1 }
  const fout = props.fluidOut ?? { x: 1, t: 0.9 }

  const cutaway = () => {
    const pts = roundedPoints(TUBE, 24, 7)
    const along = pathSamples(pts, 0)
    const N = 60
    const seg = Array.from({ length: N }, (_, i) => {
      const f = (i + 0.5) / N
      // liquid warms up, then boils in the last third of the way
      const x = f < 0.62 ? 0 : lerp(0, 0.55, (f - 0.62) / 0.38)
      const t = lerp(fin.t ?? 0.1, 0.55, Math.min(1, f / 0.62))
      return { a: along.at(i / N), b: along.at((i + 1) / N), x, t, color: fluidColor(x, t) }
    })
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
    const bubbles = Array.from({ length: 18 }, (_, k) => {
      const f = (k / 18 + turn) % 1
      const p = along.at(0.62 + 0.38 * f)
      return { k, x: p.x + (hash(k, 4) - 0.5) * 9, y: p.y + (hash(k, 5) - 0.5) * 9, r: 2.5 + 4.5 * f }
    })
    const rise = Array.from({ length: 16 }, (_, k) => {
      const f = (k / 16 + turn * 1.2) % 1
      return { k, x: DRUM.x + 24 + hash(k, 6) * (DRUM.w - 48), y: DRUM.y + DRUM.h - 10 - f * (DRUM.h - 10 - (LEVEL - DRUM.y)), r: 2.6 + 2.8 * hash(k, 7) }
    })
    const flames = Array.from({ length: 9 }, (_, k) => {
      const x = 62 + k * 34
      const h = 34 + 22 * Math.sin(2 * Math.PI * (fire + hash(k, 8))) + 8 * hash(k, 3)
      const lean = 6 * Math.sin(2 * Math.PI * (fire * 0.7 + hash(k, 9)))
      return { k, x, h, lean }
    })
    const level = Array.from({ length: 22 }, (_, i) => `${i ? 'L' : 'M'}${DRUM.x + 6 + ((DRUM.w - 12) * i) / 21} ${(LEVEL + 1.6 * Math.sin(i * 0.9 + turn * 6)).toFixed(1)}`).join('')
    const water = fluidColor(0, 0.55), steam = fluidColor(1, 0.7)
    return (
      <g>
        <defs>
          <pattern id={`${hid}h`} width={14} height={14} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={14} stroke="var(--color-fg)" strokeWidth={2.2} opacity={0.22} />
          </pattern>
          <clipPath id={`${hid}f`}><rect x={46} y={158} width={308} height={108} rx={10} /></clipPath>
          <clipPath id={`${hid}d`}><rect x={DRUM.x + 5} y={DRUM.y + 5} width={DRUM.w - 10} height={DRUM.h - 10} rx={22} /></clipPath>
        </defs>
        {/* furnace: brickwork, hatched, with the fire chamber cut out */}
        <rect className="cy-shell" x={28} y={140} width={344} height={140} rx={20} />
        <rect x={28} y={140} width={344} height={140} rx={20} style={{ fill: `url(#${hid}h)` }} />
        <rect x={46} y={158} width={308} height={108} rx={10} className="cy-cavity" style={{ fill: 'color-mix(in oklab, var(--color-danger) 14%, var(--color-bg))' }} />
        <g clipPath={`url(#${hid}f)`}>
          {flames.map(({ k, x, h, lean }) => (
            <g key={k}>
              <path d={`M${x - 15} 268 Q${x - 14} ${268 - h * 0.55} ${x + lean} ${268 - h} Q${x + 14} ${268 - h * 0.55} ${x + 15} 268 Z`} style={{ fill: 'var(--color-danger)' }} opacity={0.9} />
              <path d={`M${x - 8} 268 Q${x - 8} ${268 - h * 0.4} ${x + lean * 0.7} ${268 - h * 0.68} Q${x + 8} ${268 - h * 0.4} ${x + 8} 268 Z`} style={{ fill: 'var(--color-accent)' }} />
            </g>
          ))}
        </g>
        {/* steam drum: liquid below the level, steam above */}
        <rect className="cy-shell" x={DRUM.x} y={DRUM.y} width={DRUM.w} height={DRUM.h} rx={26} />
        <g clipPath={`url(#${hid}d)`}>
          <rect x={DRUM.x} y={DRUM.y} width={DRUM.w} height={DRUM.h} style={{ fill: steam }} />
          <path d={`${level} L${DRUM.x + DRUM.w - 6} ${DRUM.y + DRUM.h} L${DRUM.x + 6} ${DRUM.y + DRUM.h} Z`} style={{ fill: water }} />
          {rise.map(({ k, x, y, r }) => <circle key={k} className="cy-bubble" cx={x} cy={y} r={r} style={{ fill: 'var(--cy-vapour)' }} />)}
        </g>
        <path d={level} className="cy-line-thin" opacity={0.7} />
        {/* steam leaves the top */}
        <path d={`M300 ${DRUM.y + 8} L300 -2`} className="cy-pipe-wall" strokeWidth={41} />
        <path d={`M300 ${DRUM.y + 10} L300 -2`} className="cy-pipe-fluid" strokeWidth={32} style={{ stroke: fluidColor(fout.x, fout.t ?? 0.9) }} />
        <path d={`M300 ${DRUM.y + 10} L300 0`} className="cy-pipe-flow" strokeWidth={5} strokeDashoffset={turn * 120} />
        {/* the tube of water through the furnace */}
        <path d={d} className="cy-pipe-wall" strokeWidth={TW + 8} />
        {seg.map(({ a, b, color }, i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={TW} strokeLinecap="round" />)}
        <path d={d} className="cy-pipe-flow" strokeWidth={4} strokeDashoffset={-turn * 120} />
        {bubbles.map(({ k, x, y, r }) => <circle key={k} className="cy-bubble" cx={x} cy={y} r={r} style={{ fill: 'var(--cy-vapour)' }} />)}
      </g>
    )
  }

  const symbol = (
    <g>
      <path className="cy-line" d="M0 238 L60 238" />
      <rect className="cy-line" x={60} y={60} width={240} height={200} rx={14} style={{ fill: 'var(--color-surface)' }} />
      <path className="cy-line" d="M300 0 L300 60" />
      <path className="cy-line" d="M92 238 L130 188 L168 238 L206 188 L244 238 L270 200" />
      <path className="cy-line-thin" d="M80 150 Q110 120 140 150 T200 150 T260 150" opacity={0.7} />
    </g>
  )
  return <MachineFrame {...props} name="Boiler" ports={BOILER_PORTS} symbol={symbol} cutaway={cutaway} />
}
