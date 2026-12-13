import { FitBox } from '../components/chart/FitBox.tsx'
import { oneOf, pickByStep, useStepIds } from '../components/util.ts'
import { useStep } from '../core/steps.ts'
import { useClock } from '../core/clock.ts'
import { Compressor, COMPRESSOR_ROUTE, COMPRESSOR_PORTS } from './machines/Compressor.tsx'
import { Condenser, Evaporator, CONDENSER_PORTS, CONDENSER_ROUTE, EVAPORATOR_PORTS, EVAPORATOR_ROUTE } from './machines/Coil.tsx'
import { ExpansionValve, VALVE_PORTS, VALVE_ROUTE } from './machines/ExpansionValve.tsx'
import { BOX, PIPE_W, ColorByProvider, clamp01, fluidColor, lerp, pathSamples, useAmount, usePhase } from './draw.tsx'
import type { Amount, ColorBy, FluidLook, Port } from './draw.tsx'
import { HEAT_GRADIENT, heatColor } from './heatRamp.ts'
import type { CyclePoint, Refrigeration } from './refrigeration.ts'
import { C, K } from './fluids.ts'

// The circuit: four machines on a grid, pipes between their ports, the fluid coloured by phase, numbered state points, heat and work arrows.
// Left column is the high-pressure side, right column the low-pressure side; the fluid runs clockwise from the valve.

export type Focus = 'all' | 'none' | 'compressor' | 'condenser' | 'valve' | 'evaporator'
const FOCUS: readonly Focus[] = ['all', 'none', 'compressor', 'condenser', 'valve', 'evaporator']
export type PointLabels = 'none' | 'numbers' | 'values'
const POINT_LABELS: readonly PointLabels[] = ['none', 'numbers', 'values']
export type Mode = 'heating' | 'cooling'
const MODES: readonly Mode[] = ['heating', 'cooling']

const GX_MIN = 160, GX_MAX = 560, GY = 120 // gaps between cells in box units: the pipes run through them; the horizontal gap grows so the circuit fills the width
const CH = 2 * BOX.h + GY
type Id = 'valve' | 'evaporator' | 'compressor' | 'condenser'
const CELL: Record<Id, { col: 0 | 1; row: 0 | 1 }> = { valve: { col: 0, row: 0 }, evaporator: { col: 1, row: 0 }, compressor: { col: 1, row: 1 }, condenser: { col: 0, row: 1 } }
const origin = (id: Id, gx: number) => ({ x: CELL[id].col * (BOX.w + gx), y: CELL[id].row * (BOX.h + GY) })
const absAt = (gx: number, id: Id, p: Port | readonly [number, number]): [number, number] => {
  const o = origin(id, gx)
  return Array.isArray(p) ? [o.x + p[0], o.y + p[1]] : [o.x + (p as Port).x, o.y + (p as Port).y]
}
const NAMES: Record<Id, string> = { valve: 'Expansion valve', evaporator: 'Evaporator', compressor: 'Compressor', condenser: 'Condenser' }

export interface LoopProps {
  /** The solved cycle (from `refrigeration`): it sets the colours, the numbers and the arrows. */
  cycle: Refrigeration
  /** Which machine grows into its cutaway while the others step back: a machine name, `all` (every cutaway), or `none` (every symbol). Per step. Default `all`. */
  focus?: Focus | Record<string, Focus>
  /** `heating` (the cabin side is the condenser) or `cooling` (the cabin side is the evaporator). Changes the words and the heat arrows, nothing in the fluid. Per step. */
  mode?: Mode | Record<string, Mode>
  /** Heat and work arrows with their values. Per step. Default true. */
  energy?: boolean | Record<string, boolean>
  /** Numbered state points on the pipes: `none`, `numbers`, or `values` (temperature and pressure too). Per step. Default `numbers`. */
  points?: PointLabels | Record<string, PointLabels>
  /** A dot that runs round the circuit, once in eight seconds; the same dot runs round a `PropertyPlot` in step with it. Per step. */
  marker?: boolean | Record<string, boolean>
  /** What the colour of the fluid shows: `phase` (blue liquid, orange vapour; default) or `temperature` (the theme's heat ramp on a fixed scale, see `tempScale`). */
  color?: ColorBy
  /** Temperature scale for `color="temperature"`, degC, cool end first. Default [-20, 80]. */
  tempScale?: [number, number]
  /** A small key for the colours (liquid, mixture, vapour; or the temperature scale). Default true. */
  legend?: boolean
  /** 0 to 1: how fast everything runs. 0 holds still. Default 1. */
  speed?: Amount
  /** Size in stage pixels; left out, the loop fills the space it is given. */
  width?: number
  height?: number
  /** One sentence for screen readers. */
  title?: string
}

/** Where the marker is round the circuit, 0 to 1: leg k (0..3) is state k+1 to k+2. A pure function of the clock, so the Loop and a PropertyPlot agree. */
export function useMarker(): number {
  const ms = useClock()
  return ((ms / 8000 + 0.125) % 1 + 1) % 1
}

const lookOf = (s: CyclePoint, tMin: number, tMax: number, tSat?: number): FluidLook => ({ x: s.x, t: tMax > tMin ? clamp01((s.T - tMin) / (tMax - tMin)) : 0, tSat })

function useChoice<T extends string>(who: string, prop: string, v: T | Record<string, T> | undefined, allowed: readonly T[], fallback: T): T {
  const step = useStep()
  const ids = useStepIds()
  if (typeof v === 'object' && v !== null) {
    for (const [k, x] of Object.entries(v)) oneOf(who, `${prop}.${k}`, x, allowed, fallback)
    return pickByStep(v, ids, step.index)
  }
  return oneOf(who, prop, v, allowed, fallback)
}
function useFlag(v: boolean | Record<string, boolean> | undefined, fallback: boolean): number {
  const map: Amount | undefined = typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).map(([k, b]) => [k, b ? 1 : 0])) : v === undefined ? fallback ? 1 : 0 : v ? 1 : 0
  return useAmount(map, fallback ? 1 : 0)
}

export function Loop(props: LoopProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <LoopSvg {...props} width={w} height={h} />}</FitBox>
}

function LoopSvg(props: LoopProps & { width: number; height: number }) {
  const { cycle, width, height } = props
  const focus = useChoice('Loop', 'focus', props.focus, FOCUS, 'all')
  const mode = useChoice('Loop', 'mode', props.mode, MODES, 'heating')
  const pointMode = useChoice('Loop', 'points', props.points, POINT_LABELS, 'numbers')
  const energy = useFlag(props.energy, true)
  const markerOn = useFlag(props.marker, false)
  const speed = useAmount(props.speed, 1)
  const marker = useMarker()
  const [s1, s2, s3, s4] = cycle.states
  const colorBy: ColorBy = props.color === 'temperature' ? 'temperature' : 'phase'
  if (props.color !== undefined && props.color !== 'phase' && props.color !== 'temperature') throw new Error(`Loop: color must be 'phase' or 'temperature', got ${JSON.stringify(props.color)}`)
  const scale = props.tempScale ?? [-20, 80]
  if (!(scale[1] > scale[0])) throw new Error('Loop: tempScale must run from the cool end to the hot end')
  const legendOn = props.legend !== false
  // phase: the colour keeps the cycle's own range; temperature: a fixed scale so a drag of the slider changes the colours
  const tMin = colorBy === 'temperature' ? K(scale[0]) : Math.min(s1.T, s4.T), tMax = colorBy === 'temperature' ? K(scale[1]) : s2.T
  const frac = (T: number) => clamp01((T - tMin) / (tMax - tMin))
  const tsatCond = colorBy === 'temperature' ? frac(K(cycle.input.condensing)) : undefined
  const tsatEvap = colorBy === 'temperature' ? frac(K(cycle.input.evaporating)) : undefined
  const L = (s: CyclePoint, tSat?: number) => lookOf(s, tMin, tMax, tSat)
  const fluidCol = (x: number, t: number) => (colorBy === 'temperature' ? heatColor(t) : fluidColor(x, t))

  // per-machine growth: 1 = cutaway and in front, 0 = symbol and stepped back
  const grow = (id: Id) => (focus === 'all' ? 1 : focus === 'none' ? 0 : focus === id ? 1 : 0)
  // the growth is tweened by the step: a map with only the current step makes useAmount move from wherever the value is now
  const stepId = useStep().id
  const cut: Record<Id, number> = {
    compressor: useAmount({ [stepId]: grow('compressor') }, 0),
    condenser: useAmount({ [stepId]: grow('condenser') }, 0),
    valve: useAmount({ [stepId]: grow('valve') }, 0),
    evaporator: useAmount({ [stepId]: grow('evaporator') }, 0),
  }
  const spot = focus === 'all' || focus === 'none' ? 0 : 1

  // layout: margins in stage pixels for the labels and arrows, the rest goes to the picture
  // without the energy arrows the key goes in a row under the circuit, so the circuit can use the whole width; with them it stands in the left margin
  const keyRow = legendOn && props.energy === false
  const ml = props.energy === false ? 24 : 270, mr = props.energy === false ? 24 : 330, mt = 124, mb = keyRow ? 120 : 70
  // the height sets the size of the machines, unless the width cannot hold them; the gap between the columns takes up the rest of the width
  const sc = Math.max(0.05, Math.min((height - mt - mb) / CH, (width - ml - mr) / (2 * BOX.w + GX_MIN)))
  const gx = Math.min(GX_MAX, Math.max(GX_MIN, (width - ml - mr) / sc - 2 * BOX.w))
  const CWs = (2 * BOX.w + gx) * sc
  const ox = ml + (width - ml - mr - CWs) / 2
  const oy = mt + (height - mt - mb - CH * sc) / 2
  const P = (id: Id, p: Port | readonly [number, number]): [number, number] => { const [x, y] = absAt(gx, id, p); return [ox + x * sc, oy + y * sc] }

  // pipes between machines (straight: the ports are placed to line up)
  type Pipe = { n: 1 | 2 | 3 | 4; a: [number, number]; b: [number, number]; s: CyclePoint }
  const pipes: Pipe[] = [
    { n: 1, a: P('evaporator', EVAPORATOR_PORTS.out), b: P('compressor', COMPRESSOR_PORTS.in), s: s1 },
    { n: 2, a: P('compressor', COMPRESSOR_PORTS.out), b: P('condenser', CONDENSER_PORTS.in), s: s2 },
    { n: 3, a: P('condenser', CONDENSER_PORTS.out), b: P('valve', VALVE_PORTS.in), s: s3 },
    { n: 4, a: P('valve', VALVE_PORTS.out), b: P('evaporator', EVAPORATOR_PORTS.in), s: s4 },
  ]
  const flowPhase = usePhase(speed * 0.8)
  const pipeW = PIPE_W * sc

  // the marker's way round: through each machine's own route, then along its outgoing pipe
  const routes: Record<Id, [number, number][]> = { compressor: COMPRESSOR_ROUTE, condenser: CONDENSER_ROUTE, valve: VALVE_ROUTE, evaporator: EVAPORATOR_ROUTE }
  const legs: [number, number][][] = [
    [...routes.compressor.map((p) => P('compressor', p))],
    [...routes.condenser.map((p) => P('condenser', p))],
    [...routes.valve.map((p) => P('valve', p))],
    [...routes.evaporator.map((p) => P('evaporator', p))],
  ]
  // leg k starts at state k+1 (the pipe before the machine) and ends at state k+2: pipe midpoint to pipe midpoint
  const mid = pipes.map((p) => [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2] as [number, number])
  const legRoute = (k: number): [number, number][] => [mid[k]!, ...legs[k]!, mid[(k + 1) % 4]!]
  const mk = (() => {
    const k = Math.min(3, Math.floor(marker * 4)), u = marker * 4 - k
    return pathSamples(legRoute(k), 0).at(u)
  })()

  const heat = mode === 'heating'
  const kW = (w: number) => `${(w / 1000).toFixed(1)} kW`
  const opening = clamp01(0.2 + 0.6 * (cycle.input.massFlow / 0.04))
  const cellCenter = (id: Id): [number, number] => P(id, [BOX.w / 2, BOX.h / 2])
  const dim = (id: Id) => 1 - spot * 0.5 * (1 - cut[id])
  const scaleOf = (_id: Id) => 1

  const machine = (id: Id) => {
    const o = P(id, [0, 0])
    const [cx, cy] = cellCenter(id)
    const size = { x: o[0], y: o[1], width: BOX.w * sc, height: BOX.h * sc }
    const common = { ...size, cut: cut[id], speed }
    const el = id === 'compressor' ? <Compressor {...common} fluidIn={L(s1)} fluidOut={L(s2)} />
      : id === 'condenser' ? <Condenser {...common} fluidIn={L(s2)} fluidOut={L(s3, tsatCond)} />
      : id === 'valve' ? <ExpansionValve {...common} opening={opening} fluidIn={L(s3)} fluidOut={L(s4)} />
      : <Evaporator {...common} fluidIn={L(s4, tsatEvap)} fluidOut={L(s1, tsatEvap)} />
    return (
      <g key={id} opacity={dim(id)} transform={`translate(${cx} ${cy}) scale(${scaleOf(id)}) translate(${-cx} ${-cy})`}>{el}</g>
    )
  }

  const aboveRow = (id: Id) => CELL[id].row === 0
  const labelPos = (id: Id): [number, number] => {
    const [cx, cy] = cellCenter(id)
    return [cx, aboveRow(id) ? cy - (BOX.h / 2) * sc - 30 : cy + (BOX.h / 2) * sc + 40]
  }
  const sideWord = (id: Id): string | undefined => {
    if (id === 'condenser') return heat ? 'cabin' : 'outdoor'
    if (id === 'evaporator') return heat ? 'outdoor' : 'cabin'
    return undefined
  }

  const arrow = (x: number, y: number, dir: 1 | -1, len: number, thick: number, cls: string, opacity: number) => {
    // block arrow pointing left (dir -1) or right (dir 1), starting at x
    const h = thick, head = thick * 0.9, xe = x + dir * len
    const d = `M${x} ${y - h / 2} L${xe - dir * head} ${y - h / 2} L${xe - dir * head} ${y - h} L${xe} ${y} L${xe - dir * head} ${y + h} L${xe - dir * head} ${y + h / 2} L${x} ${y + h / 2} Z`
    return <path className={cls} d={d} opacity={opacity} />
  }

  // heat and work arrows sit beside the machines they belong to; their text sits further out
  const condRow = P('condenser', [0, 150])
  const evapRow = P('evaporator', [BOX.w, 150])
  const compRow = P('compressor', [BOX.w, 150])

  return (
    <svg className="cy-loop" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? 'A refrigeration circuit: compressor, condenser, expansion valve and evaporator'}>
      {/* pressure sides */}
      <g className="cy-label" opacity={0.95}>
        <text x={P('valve', [0, 0])[0]} y={Math.max(30, P('valve', [0, 0])[1] - 74)}>High pressure</text>
        <text x={P('evaporator', [0, 0])[0]} y={Math.max(30, P('evaporator', [0, 0])[1] - 74)}>Low pressure</text>
      </g>
      {pipes.map((p) => {
        const col = fluidCol(p.s.x, L(p.s).t ?? 0)
        const d = `M${p.a[0]} ${p.a[1]} L${p.b[0]} ${p.b[1]}`
        // a pipe is a thin coloured line between two signs and grows into a real pipe between two cutaways
        const ends: Record<number, [Id, Id]> = { 1: ['evaporator', 'compressor'], 2: ['compressor', 'condenser'], 3: ['condenser', 'valve'], 4: ['valve', 'evaporator'] }
        const a = (cut[ends[p.n]![0]] + cut[ends[p.n]![1]]) / 2
        const wall = lerp(7, pipeW + 8 * sc, a), core = lerp(3.5, pipeW, a)
        return (
          <g key={p.n}>
            <path d={d} className="cy-pipe-wall" strokeWidth={wall} />
            <path d={d} className="cy-pipe-fluid" strokeWidth={core} style={{ stroke: col }} />
            <path d={d} className="cy-pipe-flow" strokeWidth={Math.max(4, pipeW * 0.2)} strokeDashoffset={-(flowPhase * 72 * sc)} opacity={a} />
          </g>
        )
      })}
      <ColorByProvider value={colorBy}>{(['valve', 'evaporator', 'condenser', 'compressor'] as Id[]).map(machine)}</ColorByProvider>
      {(['valve', 'evaporator', 'condenser', 'compressor'] as Id[]).map((id) => {
        const [x, y] = labelPos(id)
        const w = sideWord(id)
        return (
          <text key={id} className="cy-text" x={x} y={y} textAnchor="middle" opacity={dim(id)}>
            {NAMES[id]}{w ? <tspan className="cy-text-muted">{`  ·  ${w}`}</tspan> : null}
          </text>
        )
      })}
      {markerOn > 0 && <circle cx={mk.x} cy={mk.y} r={15} className="cy-point" opacity={markerOn} style={{ fill: 'var(--color-accent)' }} />}
      {pointMode !== 'none' && pipes.map((p, i) => {
        const [x, y] = mid[i]!
        const vertical = Math.abs(p.b[0] - p.a[0]) < 1
        const T = C(p.s.T)
        return (
          <g key={p.n}>
            <circle className="cy-point" cx={x} cy={y} r={24} />
            <text className="cy-point-num" x={x} y={y + 1}>{p.n}</text>
            {pointMode === 'values' && (
              <g className="cy-text cy-halo">
                <text x={vertical ? x + 36 : x} y={vertical ? y - 10 : y + 60} textAnchor={vertical ? 'start' : 'middle'}>{`${T.toFixed(0)} °C`}</text>
                <text x={vertical ? x + 36 : x} y={vertical ? y + 34 : y + 104} textAnchor={vertical ? 'start' : 'middle'} className="cy-text-muted">{`${(p.s.p / 1e5).toFixed(1)} bar`}</text>
              </g>
            )}
          </g>
        )
      })}
      {energy > 0 && (
        <g opacity={energy}>
          {arrow(condRow[0] - 14, condRow[1], -1, 130, 22, 'cy-heat', 1)}
          <text className="cy-label" x={condRow[0] - 14} y={condRow[1] - 56} textAnchor="end">{heat ? 'Heat to cabin' : 'Heat to outdoors'}</text>
          <text className="cy-value" x={condRow[0] - 14} y={condRow[1] + 66} textAnchor="end">{kW(cycle.qCond)}</text>
          {arrow(evapRow[0] + 14 + 130, evapRow[1], -1, 130, 22, 'cy-heat', 1)}
          <text className="cy-label" x={evapRow[0] + 14} y={evapRow[1] - 56}>{heat ? 'Heat from outdoors' : 'Heat from cabin'}</text>
          <text className="cy-value" x={evapRow[0] + 14} y={evapRow[1] + 66}>{kW(cycle.qEvap)}</text>
          {arrow(compRow[0] + 14 + 130, compRow[1], -1, 130, 22, 'cy-work', 1)}
          <text className="cy-label" x={compRow[0] + 14} y={compRow[1] - 56}>Electric power</text>
          <text className="cy-value" x={compRow[0] + 14} y={compRow[1] + 66}>{kW(cycle.work)}</text>
        </g>
      )}
      {legendOn && (
        <g className="cy-legend" transform={keyRow ? `translate(${Math.max(24, width / 2 - 260)} 0)` : undefined}>
          {colorBy === 'phase' ? (['liquid', 'mixture', 'vapour'] as const).map((w, i) => (
            <g key={w} transform={keyRow ? `translate(${i * 190} ${height - 34})` : `translate(24 ${150 + i * 44})`}>
              <rect x={0} y={-15} width={44} height={30} rx={8} className="cy-shell" style={{ fill: fluidColor(i / 2, 0.2) }} strokeWidth={3} />
              <text className="cy-text" x={60} y={1} dominantBaseline="central">{w}</text>
            </g>
          )) : (
            <g transform={keyRow ? `translate(0 ${height - 34})` : 'translate(24 150)'}>
              <foreignObject x={0} y={0} width={176} height={30}><div style={{ width: 176, height: 30, borderRadius: 8, background: HEAT_GRADIENT, border: '3px solid var(--color-fg)', boxSizing: 'border-box' }} /></foreignObject>
              <text className="cy-text cy-text-muted" x={0} y={62}>{`${scale[0]}`}</text>
              <text className="cy-text cy-text-muted" x={176} y={62} textAnchor="end">{`${scale[1]} °C`}</text>
            </g>
          )}
        </g>
      )}
    </svg>
  )
}
