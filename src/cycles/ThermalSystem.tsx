import { Fragment } from 'react'
import { FitBox } from '../components/chart/FitBox.tsx'
import { pickByStep, useStepIds } from '../components/util.ts'
import { useStep } from '../core/steps.ts'
import { Pipe, useAmount, usePhase } from './draw.tsx'
import type { Amount } from './draw.tsx'
import { checkSystem, loopsOf, SAMPLE_SYSTEM } from './thermalSystem.ts'
import type { PartKind, ThermalMode, ThermalPart, ThermalSystemDef } from './thermalSystem.ts'

// How the coolant circuits of an electric car connect: parts on branches around one many-way valve. A mode says which branches the valve joins;
// the joined loops are coloured and flowing, everything else is dimmed, and the rotor in the valve turns to the angle of the mode.
// The numbers (kW at each part) come from the mode's data and are sample values: the loops are checked closed and balanced before anything is drawn.

export interface ThermalSystemProps {
  /** The parts and modes. Default: a sample system with five modes (see `SAMPLE_SYSTEM`). Define your own to show another vehicle. */
  system?: ThermalSystemDef
  /** Which mode is shown: a mode id, or an object by step. Default: the first mode. */
  mode?: string | Record<string, string>
  /** The speed of the flow, 0 to 1. Default 1. */
  speed?: number
  width?: number
  height?: number
  title?: string
}

export function ThermalSystem(props: ThermalSystemProps) {
  const def = props.system ?? SAMPLE_SYSTEM
  checkSystem(def) // refuses a system that is open or does not add up, with the mode and the part named
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Svg {...props} system={def} width={w} height={h} />}</FitBox>
}

const LOOP_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)']
const PART_W = 220, PART_H = 120
const PORT_R = 66, PORT_SPREAD = 14 // valve ring radius and the angle between the two ports of a branch, degrees
const kW = (w: number) => `${(Math.abs(w) / 1000).toFixed(1)} kW`
const rad = (deg: number) => (deg * Math.PI) / 180
const dir = (deg: number): [number, number] => [Math.sin(rad(deg)), -Math.cos(rad(deg))]

interface Geo { id: string; part: ThermalPart; cx: number; cy: number; inPort: [number, number]; outPort: [number, number]; inAt: [number, number]; outAt: [number, number]; above: boolean }

function layout(def: ThermalSystemDef, w: number, h: number): { vx: number; vy: number; geo: Record<string, Geo> } {
  const vx = w / 2 - 70, vy = h / 2
  const rx = Math.min(560, w * 0.31), ry = h / 2 - 134
  const geo: Record<string, Geo> = {}
  for (const p of def.parts) {
    const [dx, dy] = dir(p.angle)
    const cx = vx + dx * rx, cy = vy + dy * ry
    // the pipes meet the side of the part that faces the valve
    const ux = vx - cx, uy = vy - cy, l = Math.hypot(ux, uy)
    const nx = ux / l, ny = uy / l
    const ext = Math.min(nx === 0 ? 1e9 : PART_W / 2 / Math.abs(nx), ny === 0 ? 1e9 : PART_H / 2 / Math.abs(ny))
    const px = -ny, py = nx
    const q1: [number, number] = [cx + nx * ext + px * 30, cy + ny * ext + py * 30]
    const q2: [number, number] = [cx + nx * ext - px * 30, cy + ny * ext - py * 30]
    const inPort: [number, number] = [vx + dir(p.angle - PORT_SPREAD)[0] * PORT_R, vy + dir(p.angle - PORT_SPREAD)[1] * PORT_R]
    const outPort: [number, number] = [vx + dir(p.angle + PORT_SPREAD)[0] * PORT_R, vy + dir(p.angle + PORT_SPREAD)[1] * PORT_R]
    const d = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1])
    const straight = d(inPort, q1) + d(outPort, q2) <= d(inPort, q2) + d(outPort, q1)
    geo[p.id] = { id: p.id, part: p, cx, cy, inPort, outPort, inAt: straight ? q1 : q2, outAt: straight ? q2 : q1, above: cy <= vy + 1 }
  }
  return { vx, vy, geo }
}

function Svg(props: ThermalSystemProps & { system: ThermalSystemDef; width: number; height: number }) {
  const { system: def, width, height } = props
  const step = useStep()
  const ids = useStepIds()
  const modeOf = (id: string): ThermalMode => {
    const m = def.modes.find((x) => x.id === id)
    if (!m) throw new Error(`ThermalSystem: no mode '${id}' (modes: ${def.modes.map((x) => x.id).join(', ')})`)
    return m
  }
  const raw = props.mode ?? def.modes[0]!.id
  const modeId = typeof raw === 'object' ? pickByStep(raw, ids, step.index) : raw
  const mode = modeOf(modeId)
  const loops = loopsOf(def, mode)
  const { vx, vy, geo } = layout(def, width, height)
  const flow = usePhase(0.5 * (props.speed ?? 1))
  // the amount of everything that depends on the mode, tweened by step
  const per = (f: (m: ThermalMode) => number): Amount => typeof raw === 'object' ? Object.fromEntries(Object.entries(raw).map(([k, id]) => [k, f(modeOf(id))])) : f(mode)
  const rotor = useAmount(per((m) => m.valve), 0, 1.3)
  const hpAmount = useAmount(per((m) => (m.heatPump ? 1 : 0)), 0)
  const colorOf = (id: string, m: ThermalMode): string => {
    const k = loopsOf(def, m).findIndex((l) => l.includes(id))
    return k < 0 ? 'var(--color-muted)' : LOOP_COLORS[k % LOOP_COLORS.length]!
  }
  const firstActive = (pred: (m: ThermalMode) => boolean) => def.modes.find(pred)
  // every distinct join of any mode is one chord inside the valve
  const joinKeys = [...new Set(def.modes.flatMap((m) => m.joins.map(([a, b]) => `${a}>${b}`)))]
  const chiller = def.parts.find((p) => p.kind === 'chiller')

  return (
    <svg className="cy-plot" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? `Coolant circuits around one valve. Mode: ${mode.label}`}>
      {def.parts.map((p) => {
        const g = geo[p.id]!
        const inLoop = (m: ThermalMode) => (m.joins.some(([a, b]) => a === p.id || b === p.id) ? 1 : 0)
        return <BranchView key={p.id} g={g} flow={flow} amount={per(inLoop)} color={colorOf(p.id, firstActive((m) => inLoop(m) === 1) ?? mode)} liveColor={colorOf(p.id, mode)} heat={mode.heat[p.id] ?? 0} active={inLoop(mode) === 1} />
      })}
      <Valve vx={vx} vy={vy} rotor={rotor} joinKeys={joinKeys} def={def} geo={geo} mode={mode} per={per} flow={flow} colorOf={colorOf} firstActive={firstActive} />
      {chiller && geo[chiller.id] && <HeatPumpBlock g={geo[chiller.id]!} amount={hpAmount} hp={mode.heatPump} width={width} height={height} />}
      {loops.length === 0 && <text className="cy-text cy-text-muted" x={width / 2} y={height - 10} textAnchor="middle">No circuits joined</text>}
    </svg>
  )
}

function BranchView(p: { g: Geo; flow: number; amount: Amount; color: string; liveColor: string; heat: number; active: boolean }) {
  const { g } = p
  const a = useAmount(p.amount, 0)
  const pipe = (from: [number, number], to: [number, number]) => `M${from[0].toFixed(1)} ${from[1].toFixed(1)}L${to[0].toFixed(1)} ${to[1].toFixed(1)}`
  const dIn = pipe(g.inPort, g.inAt), dOut = pipe(g.outAt, g.outPort)
  const dim = 0.38
  const labelY = g.above ? g.cy - PART_H / 2 - 56 : g.cy + PART_H / 2 + 38
  const valueY = labelY + 38
  const gives = p.heat > 0
  return (
    <g>
      <g opacity={dim}><Pipe d={dIn} color="var(--color-muted)" width={14} /><Pipe d={dOut} color="var(--color-muted)" width={14} /></g>
      <g opacity={a}>
        <Pipe d={dIn} color={p.color} flow={-p.flow} width={14} />
        <Pipe d={dOut} color={p.color} flow={-p.flow} width={14} />
      </g>
      <Pump at={[(g.inPort[0] * 0.45 + g.inAt[0] * 0.55), (g.inPort[1] * 0.45 + g.inAt[1] * 0.55)]} spin={a > 0.5 ? p.flow * 2 : 0} color={p.liveColor} lit={a} />
      <g transform={`translate(${g.cx - PART_W / 2} ${g.cy - PART_H / 2})`} opacity={dim + (1 - dim) * a}>
        <rect width={PART_W} height={PART_H} rx={20} className="cy-shell" style={{ fill: p.active && gives ? 'color-mix(in srgb, var(--color-accent) 22%, var(--color-surface))' : undefined, stroke: p.active ? p.liveColor : undefined }} />
        <Glyph kind={g.part.kind} on={a} turn={p.flow} />
      </g>
      <g opacity={0.72 + 0.28 * a}>
        <text className="cy-text" x={g.cx} y={labelY} textAnchor="middle">{g.part.label}</text>
        <text className="cy-text" x={g.cx} y={valueY} textAnchor="middle" style={{ fill: 'var(--color-accent)', opacity: a }}>{p.heat === 0 ? '' : `${gives ? 'gives' : 'takes'} ${kW(p.heat)}`}</text>
      </g>
    </g>
  )
}

function Pump(p: { at: [number, number]; spin: number; color: string; lit: number }) {
  return (
    <g transform={`translate(${p.at[0].toFixed(1)} ${p.at[1].toFixed(1)})`}>
      <circle r={17} className="cy-shell" style={{ strokeWidth: 3.5, stroke: p.lit > 0.5 ? p.color : undefined }} />
      <g transform={`rotate(${(p.spin * 360).toFixed(1)})`}>
        {[0, 120, 240].map((r) => <path key={r} transform={`rotate(${r})`} d="M0 0L2 -13A13 13 0 0 1 11 -6Z" className="cy-moving" style={{ strokeWidth: 2 }} />)}
      </g>
    </g>
  )
}

function Valve(p: { vx: number; vy: number; rotor: number; joinKeys: string[]; def: ThermalSystemDef; geo: Record<string, Geo>; mode: ThermalMode; per: (f: (m: ThermalMode) => number) => Amount; flow: number; colorOf: (id: string, m: ThermalMode) => string; firstActive: (f: (m: ThermalMode) => boolean) => ThermalMode | undefined }) {
  const { vx, vy } = p
  return (
    <g>
      <circle cx={vx} cy={vy} r={PORT_R + 20} className="cy-shell" style={{ strokeWidth: 6 }} />
      {p.joinKeys.map((k) => {
        const [a, b] = k.split('>') as [string, string]
        const has = (m: ThermalMode) => (m.joins.some(([x, y]) => x === a && y === b) ? 1 : 0)
        return <Chord key={k} a={p.geo[a]!.outPort} b={p.geo[b]!.inPort} v={[vx, vy]} per={p.per(has)} color={p.colorOf(a, p.firstActive((m) => has(m) === 1) ?? p.mode)} liveColor={p.colorOf(a, p.mode)} flow={p.flow} />
      })}
      {p.def.parts.map((q) => (
        <Fragment key={q.id}>
          <circle cx={p.geo[q.id]!.inPort[0]} cy={p.geo[q.id]!.inPort[1]} r={7} className="cy-part" />
          <circle cx={p.geo[q.id]!.outPort[0]} cy={p.geo[q.id]!.outPort[1]} r={7} className="cy-part" />
        </Fragment>
      ))}
      <g transform={`translate(${vx} ${vy}) rotate(${p.rotor.toFixed(1)})`}>
        <circle r={30} className="cy-part" />
        {[0, 90, 180, 270].map((r) => <rect key={r} transform={`rotate(${r})`} x={-6} y={-30} width={12} height={20} rx={3} style={{ fill: 'var(--color-accent)', stroke: 'var(--color-bg)', strokeWidth: 2 }} />)}
        <circle r={9} style={{ fill: 'var(--color-bg)' }} />
      </g>
    </g>
  )
}

function Chord(p: { a: [number, number]; b: [number, number]; v: [number, number]; per: Amount; color: string; liveColor: string; flow: number }) {
  // from the outlet port of one branch, bending round the hub, to the inlet port of the next
  const per = useAmount(p.per, 0)
  const cx = p.v[0] + (p.a[0] + p.b[0] - 2 * p.v[0]) * 0.12, cy = p.v[1] + (p.a[1] + p.b[1] - 2 * p.v[1]) * 0.12
  const d = `M${p.a[0].toFixed(1)} ${p.a[1].toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${p.b[0].toFixed(1)} ${p.b[1].toFixed(1)}`
  return <g opacity={per}><Pipe d={d} color={per > 0.5 ? p.liveColor : p.color} flow={-p.flow} width={11} /></g>
}

function HeatPumpBlock(p: { g: Geo; amount: number; hp?: { qIn: number; work: number; qOut: number }; width: number; height: number }) {
  const { g } = p
  const x0 = g.cx + PART_W / 2 + 120, w = Math.min(190, p.width - 64 - x0 - 8), y0 = g.cy - 62
  const dim = 0.7, o = dim + (1 - dim) * p.amount
  const arrow = (x1: number, y1: number, x2: number, y2: number, cls: string) => {
    const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L
    const nx = -uy, ny = ux, hw = 15, hl = 26, sw = 6
    const bx = x2 - ux * hl, by = y2 - uy * hl
    return <path className={cls} d={`M${x1 + nx * sw} ${y1 + ny * sw}L${bx + nx * sw} ${by + ny * sw}L${bx + nx * hw} ${by + ny * hw}L${x2} ${y2}L${bx - nx * hw} ${by - ny * hw}L${bx - nx * sw} ${by - ny * sw}L${x1 - nx * sw} ${y1 - ny * sw}Z`} />
  }
  return (
    <g opacity={o}>
      <rect x={x0} y={y0} width={w} height={124} rx={20} className="cy-shell" style={{ strokeDasharray: '14 10', fill: 'none' }} />
      <text className="cy-text" x={x0 + w / 2} y={y0 + 52} textAnchor="middle">Heat pump</text>
      <text className="cy-text" x={x0 + w / 2} y={y0 + 90} textAnchor="middle">circuit</text>
      {p.hp && p.amount > 0.5 && (
        <g>
          {arrow(g.cx + PART_W / 2 + 4, g.cy, x0 - 4, g.cy, 'cy-heat')}
          <text className="cy-text" x={(g.cx + PART_W / 2 + x0) / 2} y={g.cy - 28} textAnchor="middle" style={{ fill: 'var(--color-accent)' }}>{kW(p.hp.qIn)}</text>
          {arrow(x0 + w / 2, y0 - 58, x0 + w / 2, y0 - 4, 'cy-work')}
          <text className="cy-text" x={x0 + w / 2 + 28} y={y0 - 24} textAnchor="start" style={{ fill: 'var(--color-accent-2)' }}>{kW(p.hp.work)}</text>
          {arrow(x0 + w / 2, y0 + 128, x0 + w / 2, y0 + 190, 'cy-heat')}
          <text className="cy-text" x={x0 + w / 2 + 28} y={y0 + 170} textAnchor="start" style={{ fill: 'var(--color-accent)' }}>{kW(p.hp.qOut)}</text>
          <text className="cy-text" x={x0 + w / 2} y={y0 + 228} textAnchor="middle" style={{ fill: 'var(--color-accent)' }}>to outside air</text>
        </g>
      )}
    </g>
  )
}

function Glyph(p: { kind: PartKind; on: number; turn: number }) {
  const cx = PART_W / 2, cy = PART_H / 2
  const live = p.on > 0.5
  const line = { fill: 'none', stroke: 'var(--cy-metal)', strokeWidth: 4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  switch (p.kind) {
    case 'battery':
      return (
        <g>
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={26 + i * 34} y={30} width={26} height={60} rx={5} style={{ fill: live ? 'var(--color-accent-2)' : 'var(--color-surface)', stroke: 'var(--cy-metal)', strokeWidth: 3.5 }} />)}
          <rect x={cx - 14} y={18} width={28} height={8} rx={3} style={{ fill: 'var(--cy-metal)' }} />
        </g>
      )
    case 'motor':
      return (
        <g>
          <circle cx={cx - 34} cy={cy} r={38} className="cy-part" />
          <g transform={`translate(${cx - 34} ${cy}) rotate(${(live ? p.turn * 720 : 0).toFixed(1)})`}>{[0, 60, 120].map((r) => <rect key={r} transform={`rotate(${r})`} x={-30} y={-6} width={60} height={12} rx={5} className="cy-moving" />)}</g>
          <rect x={cx + 24} y={cy - 32} width={52} height={64} rx={6} className="cy-part" />
          <path d={`M${cx + 34} ${cy - 14}h30M${cx + 34} ${cy}h30M${cx + 34} ${cy + 14}h30`} style={line} />
        </g>
      )
    case 'cabin':
      return (
        <g>
          <path d={`M26 ${cy + 26}L48 ${cy - 4}Q58 ${cy - 30} 86 ${cy - 30}L134 ${cy - 30}Q160 ${cy - 30} 172 ${cy - 4}L196 ${cy + 26}Z`} className="cy-part" />
          <path d={`M62 ${cy - 6}L72 ${cy - 22}L100 ${cy - 22}L100 ${cy - 6}ZM110 ${cy - 6}L110 ${cy - 22}L134 ${cy - 22}L148 ${cy - 6}Z`} style={{ fill: 'var(--cy-cavity)', stroke: 'var(--cy-metal)', strokeWidth: 3 }} />
          <circle cx={62} cy={cy + 28} r={11} className="cy-part" /><circle cx={160} cy={cy + 28} r={11} className="cy-part" />
        </g>
      )
    case 'radiator':
      return (
        <g>
          {Array.from({ length: 10 }, (_, i) => <rect key={i} x={24 + i * 17} y={22} width={7} height={76} rx={2} className="cy-part" />)}
          <path d={`M20 ${cy - 14}h180M20 ${cy + 14}h180`} style={{ ...line, stroke: live ? 'var(--color-accent)' : 'var(--cy-metal)' }} />
        </g>
      )
    case 'chiller':
      return (
        <g>
          {Array.from({ length: 6 }, (_, i) => <rect key={i} x={30} y={20 + i * 15} width={160} height={9} rx={3} style={{ fill: i % 2 ? 'var(--series-1)' : 'color-mix(in srgb, var(--color-fg) 22%, var(--color-surface))', stroke: 'var(--cy-metal)', strokeWidth: 2.5 }} />)}
        </g>
      )
    case 'heater':
      return (
        <path d={`M26 ${cy}h26l12 -30l24 60l24 -60l24 60l24 -60l12 30h26`} style={{ ...line, strokeWidth: 7, stroke: live ? 'var(--color-accent)' : 'var(--cy-metal)' }} />
      )
  }
}
