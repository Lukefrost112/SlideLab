import { FitBox } from '../chart/FitBox.tsx'
import { Grow } from './Grow.tsx'
import { clamp01 } from '../chart/scales.ts'
import { useReached, useStepIds } from '../util.ts'
import { isLeaf, isParallel, isSeries, layoutNetwork, networkCells, resistance, solveNetwork, staircase, validateNetwork } from './network.ts'
import type { NetLeaf, NetNode, Placed, Solved } from './network.ts'

export type { NetNode } from './network.ts'

export interface NetworkProps {
  /** The network as a tree: an element `{ name, value, at }`, or `{ series: [...] }` / `{ parallel: [...] }` of two or more. Values are above 0. */
  network: NetNode
  /** Unit of the values: `Ω` for a circuit, `K/W` for a heat path. */
  unit: string
  /**
   * What drives it: exactly one of `through` (a flow in: a current, a heat flow) or `across` (a difference: a voltage, a temperature
   * difference). Drawn as a source at the left, with a ground at each end.
   */
  drive?: { through?: number; across?: number; throughUnit?: string; acrossUnit?: string }
  /** Step at which the flow through and the difference across every element are written under it (needs `drive`). */
  solveAt?: string
  /** Step at which the total of the whole network is written below it. */
  totalAt?: string
  /**
   * A staircase under the network: the drop across each member of the main line, drawn in proportion (they add up to the whole).
   * `base` is the level at the far end (the coolant, say) and `unit` the unit of the levels written at the ends, like `°C`.
   * Needs `drive`.
   */
  staircase?: { at: string; base?: number; unit?: string }
  /** Word in front of the total. Default `Total`. */
  totalLabel?: string
  width?: number
  height?: number
  title?: string
}

const CH = 204, RAIL = 34, PAD = 18, CAP = 50
const SOURCE_W = 250, TAIL_W = 90, TOTAL_H = 96, STAIR_H = 300

const num = (v: number, max = 3) => String(Number(v.toFixed(max)))
const SIZES = (cw: number) => ({ cw, ch: CH, rail: RAIL, pad: PAD, cap: CAP })

export function Network(props: NetworkProps) {
  validateNetwork(props.network)
  if (props.staircase && !props.drive) throw new Error('<Network> staircase needs a drive: the drops are only known once something flows')
  if (props.solveAt && !props.drive) throw new Error('<Network> solveAt needs a drive: without a flow or a difference there is nothing to solve for')
  if (props.drive) solveNetwork(props.network, props.drive) // checks the drive
  const fits = (w: number, h: number) => { try { plan(props, w, h); return true } catch { return false } }
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Grow width={w} height={h} max={1.5} fits={fits}>{(iw, ih) => <Body {...props} width={iw} height={ih} />}</Grow>}</FitBox>
}

/** The sizes for a network in a box W x H, or an error saying why it does not fit. */
function plan(props: NetworkProps, W: number, H: number) {
  const net = props.network
  const drive = props.drive
  const left = drive ? SOURCE_W : 0
  const right = drive ? TAIL_W : 0
  const bottom = (props.totalAt ? TOTAL_H : 0) + (props.staircase ? STAIR_H : 0)
  // one cell width that makes the network fill the width: the layout width is linear in it, so two layouts give the line
  const w1 = layoutNetwork(net, SIZES(100)).w, w2 = layoutNetwork(net, SIZES(200)).w
  const slope = (w2 - w1) / 100, base = w1 - 100 * slope
  const cw = Math.min(280, (W - left - right - base) / slope)
  const cells = networkCells(net)
  if (cw < 150) throw new Error(`<Network> this network is ${cells.cols} elements wide and does not fit at this width: each element would be ${Math.floor(cw)} px wide (needs 150). Make the picture wider or put some elements in parallel.`)
  const L = layoutNetwork(net, SIZES(cw))
  if (L.h + bottom > H + 1) throw new Error(`<Network> this network is ${cells.rows} elements tall and needs ${Math.ceil(L.h + bottom)} px; only ${Math.floor(H)} are free. Make the picture taller or leave out the total.`)
  return { left, right, bottom, cw, L }
}

/** The earliest step at which anything of this node is on screen; undefined when part of it is always there. */
function firstAt(n: NetNode, ids: string[]): string | undefined {
  if (isLeaf(n)) return n.at
  const kids = isSeries(n) ? n.series : n.parallel
  const ats = kids.map((k) => firstAt(k, ids))
  if (ats.some((a) => a === undefined)) return undefined
  return ats.reduce((a, b) => (ids.indexOf(a!) <= ids.indexOf(b!) ? a : b))
}

function Body(props: NetworkProps & { width: number; height: number }) {
  const { width: W, height: H, network: net } = props
  const ids = useStepIds()
  const drive = props.drive
  const { left, right, bottom, L } = plan(props, W, H)
  const solved = drive ? solveNetwork(net, drive) : []
  const at = (path: string) => solved.find((s) => s.path === path)
  const R = resistance(net)
  const shift = Math.max(0, (W - left - right - L.w) / 2) // the whole drawing sits in the middle
  const ox = shift + left
  const oy = Math.max(0, (H - bottom - L.h) / 2)
  const M = oy + L.mid
  const xr = ox + L.w
  const solveP = useReached(props.solveAt, 0, 1, { duration: 0.6 })

  return (
    <div style={{ width: W, height: H, position: 'relative' }} role="img" aria-label={props.title ?? `A network of resistances with a total of ${num(R)} ${props.unit}`}>
      <svg className="sl-nw" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
        {L.wires.map((w, i) => <Wire key={i} w={w} ox={ox} oy={oy} node={w[4]} net={net} ids={ids} />)}
        {L.dots.map((d, i) => <Dot key={i} d={d} ox={ox} oy={oy} node={d[2]} net={net} ids={ids} />)}
        {L.groups.map((g, i) => <Equiv key={i} g={g} ox={ox} oy={oy} unit={props.unit} />)}
        {L.leaves.map((l, i) => <Element key={i} cell={l} ox={ox} oy={oy} unit={props.unit} solved={at(l.path)} drive={drive} solveP={solveP} />)}
        {drive && <Source drive={drive} x={shift} y={M} to={ox} />}
        {drive && <Ground x={xr + 40} y={M} from={xr} />}
        {props.staircase && drive && <Stairs net={net} drive={drive} L={L} ox={ox} y0={oy + L.h + 24} W={W} cfg={props.staircase} />}
      </svg>
      {props.totalAt && <Total at={props.totalAt} label={props.totalLabel ?? 'Total'} value={`${num(R)} ${props.unit}`} x={shift + 32} y={oy + L.h + 18 + (props.staircase ? STAIR_H : 0)} />}
    </div>
  )
}

function useAppear(at: string | undefined) {
  return useReached(at, 0, 1, { duration: 0.6 })
}

function Wire(props: { w: [number, number, number, number, string]; ox: number; oy: number; node: string; net: NetNode; ids: string[] }) {
  const [x1, y1, x2, y2] = props.w
  const node = nodeAt(props.net, props.node)
  const p = useAppear(node ? firstAt(node, props.ids) : undefined)
  return <line className="sl-nw-wire" x1={props.ox + x1} y1={props.oy + y1} x2={props.ox + x2} y2={props.oy + y2} opacity={clamp01(p)} />
}
function Dot(props: { d: [number, number, string]; ox: number; oy: number; node: string; net: NetNode; ids: string[] }) {
  const node = nodeAt(props.net, props.node)
  const p = useAppear(node ? firstAt(node, props.ids) : undefined)
  return <circle className="sl-nw-dot" cx={props.ox + props.d[0]} cy={props.oy + props.d[1]} r={9} opacity={clamp01(p)} />
}

/** The node at a path like `network.series[1].parallel[0]`. */
function nodeAt(root: NetNode, path: string): NetNode | undefined {
  let n: NetNode = root
  for (const m of path.matchAll(/\.(series|parallel)\[(\d+)\]/g)) {
    const kids: NetNode[] | undefined = m[1] === 'series' ? (n as { series?: NetNode[] }).series : (n as { parallel?: NetNode[] }).parallel
    if (!kids) return undefined
    n = kids[Number(m[2])]!
  }
  return n
}

function Element(props: { cell: Placed; ox: number; oy: number; unit: string; solved?: Solved; drive?: NetworkProps['drive']; solveP: number }) {
  const { cell } = props
  const leaf = cell.node as NetLeaf
  const p = useAppear(leaf.at)
  const x = props.ox + cell.x, y = props.oy + cell.y
  const mid = y + cell.mid, cx = x + cell.w / 2
  const bw = Math.min(cell.w * 0.56, 120), bh = 46
  const q = props.solved && props.drive
  const du = props.drive?.acrossUnit ?? '', tu = props.drive?.throughUnit ?? ''
  return (
    <g opacity={clamp01(p)}>
      <line className="sl-nw-wire" x1={x} x2={cx - bw / 2} y1={mid} y2={mid} />
      <line className="sl-nw-wire" x1={cx + bw / 2} x2={x + cell.w} y1={mid} y2={mid} />
      <rect className="sl-nw-box" x={cx - bw / 2} y={mid - bh / 2} width={bw} height={bh} />
      {leaf.name && <text className="sl-nw-name" x={cx} y={mid - bh / 2 - 28} textAnchor="middle" dominantBaseline="central">{leaf.name}</text>}
      <text className="sl-nw-value" x={cx} y={mid + bh / 2 + 34} textAnchor="middle" dominantBaseline="central">{num(leaf.value)} {props.unit}</text>
      {q && (
        <text className="sl-nw-flow" x={cx} y={mid + bh / 2 + 78} textAnchor="middle" dominantBaseline="central" opacity={clamp01(props.solveP)}>
          {num(props.solved!.through)} {tu} · {num(props.solved!.across)} {du}
        </text>
      )}
    </g>
  )
}

function Equiv(props: { g: Placed; ox: number; oy: number; unit: string }) {
  const node = props.g.node as Exclude<NetNode, NetLeaf>
  const p = useAppear(node.equiv)
  const name = node.name ?? (isParallel(node) ? 'Parallel' : 'Series')
  const x = props.ox + props.g.x, y = props.oy + props.g.y
  return (
    <g opacity={clamp01(p)}>
      <rect className="sl-nw-equiv" x={x + 2} y={y + 2} width={props.g.w - 4} height={props.g.h - 4} rx={10} />
      <text className="sl-nw-eqtext" x={x + props.g.w / 2} y={y + props.g.h - CAP / 2 - 6} textAnchor="middle" dominantBaseline="central">{name} = {num(resistance(node))} {props.unit}</text>
    </g>
  )
}

function Source(props: { drive: NonNullable<NetworkProps['drive']>; x: number; y: number; to: number }) {
  const across = props.drive.across !== undefined
  const cx = props.x + 120, r = 46
  const value = across ? `${num(props.drive.across!)} ${props.drive.acrossUnit ?? ''}` : `${num(props.drive.through!)} ${props.drive.throughUnit ?? ''}`
  const gx = props.x + 32
  return (
    <g>
      <line className="sl-nw-wire" x1={gx} x2={cx - r} y1={props.y} y2={props.y} />
      <line className="sl-nw-wire" x1={cx + r} x2={props.to} y1={props.y} y2={props.y} />
      <circle className="sl-nw-source" cx={cx} cy={props.y} r={r} />
      {across ? (
        <>
          <line className="sl-nw-plate" x1={cx - 10} x2={cx - 10} y1={props.y - 24} y2={props.y + 24} />
          <line className="sl-nw-plate sl-nw-plate-short" x1={cx + 12} x2={cx + 12} y1={props.y - 13} y2={props.y + 13} />
        </>
      ) : (
        <path className="sl-nw-arrow" d={`M ${cx - 24} ${props.y} H ${cx + 18} M ${cx + 4} ${props.y - 14} L ${cx + 20} ${props.y} L ${cx + 4} ${props.y + 14}`} />
      )}
      <text className="sl-nw-name" x={cx} y={props.y - r - 26} textAnchor="middle" dominantBaseline="central">{value}</text>
      <line className="sl-nw-wire" x1={gx} x2={gx} y1={props.y} y2={props.y + 60} />
      <GroundBars x={gx} y={props.y + 60} />
    </g>
  )
}

const GroundBars = (p: { x: number; y: number }) => (
  <g>
    {[44, 30, 16].map((w, i) => <line key={i} className="sl-nw-wire sl-nw-gnd" x1={p.x - w / 2} x2={p.x + w / 2} y1={p.y + i * 11} y2={p.y + i * 11} />)}
  </g>
)

function Ground(props: { x: number; y: number; from: number }) {
  return (
    <g>
      <line className="sl-nw-wire" x1={props.from} x2={props.x} y1={props.y} y2={props.y} />
      <line className="sl-nw-wire" x1={props.x} x2={props.x} y1={props.y} y2={props.y + 60} />
      <GroundBars x={props.x} y={props.y + 60} />
    </g>
  )
}

function Total(props: { at: string; label: string; value: string; x: number; y: number }) {
  const p = useAppear(props.at)
  return (
    <div className="sl-nw-total" style={{ left: props.x, top: props.y + (1 - clamp01(p)) * 14, opacity: clamp01(p) }}>
      <span className="sl-nw-totlabel">{props.label}</span> <span className="sl-nw-totvalue">{props.value}</span>
    </div>
  )
}

/** The temperature (or voltage) profile along the main line: each member is a ramp from the level before it to the level after it. */
function Stairs(props: { net: NetNode; drive: NonNullable<NetworkProps['drive']>; L: ReturnType<typeof layoutNetwork>; ox: number; y0: number; W: number; cfg: NonNullable<NetworkProps['staircase']> }) {
  const { steps, total } = staircase(props.net, props.drive)
  const p = useReached(props.cfg.at, 0, 1, { duration: 1.6, ease: 'none' })
  const SH = 200, top = props.y0 + 54, base = top + SH
  const k = SH / total
  const lvl = props.cfg.base ?? 0, unit = props.cfg.unit ?? props.drive.acrossUnit ?? ''
  const du = props.drive.acrossUnit ?? ''
  const cols = steps.map((s) => props.L.nodes.find((n) => n.path === s.path)!)
  const x0 = props.ox + cols[0]!.x, x1 = props.ox + cols.at(-1)!.x + cols.at(-1)!.w
  return (
    <g>
      <line className="sl-nw-wire" x1={x0 - 10} x2={x1 + 10} y1={base} y2={base} opacity={clamp01(p * 4)} />
      {steps.map((s, i) => {
        const c = cols[i]!
        const xa = props.ox + c.x, xb = xa + c.w
        const ya = base - s.from * k, yb = base - s.to * k
        const q = clamp01(p * steps.length - i)
        const label = `−${num(s.across)} ${du}`
        return (
          <g key={s.path} opacity={q}>
            <path className="sl-nw-ramp" d={`M${xa} ${base}L${xa} ${ya}L${xb} ${yb}L${xb} ${base}Z`} />
            <path className="sl-nw-ramp-line" d={`M${xa} ${ya}L${xb} ${yb}`} />
            <text className="sl-nw-drop" x={(xa + xb) / 2} y={(ya + yb) / 2 - 30} textAnchor="middle" dominantBaseline="central">{label}</text>
          </g>
        )
      })}
      <g opacity={clamp01(p * 4)}>
        <text className="sl-nw-level" x={x0 - 18} y={base - total * k} textAnchor="end" dominantBaseline="central">{num(lvl + total)} {unit}</text>
        <text className="sl-nw-level" x={x1} y={base + 34} textAnchor="end" dominantBaseline="central">{num(lvl)} {unit}</text>
      </g>
    </g>
  )
}
