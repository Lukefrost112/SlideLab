import { createContext, useContext, useRef } from 'react'
import type { ReactNode, SVGProps } from 'react'
import { useClock } from '../core/clock.ts'
import { useStep } from '../core/steps.ts'
import { useByStep, oneOf } from '../components/util.ts'
import { heatColor } from './heatRamp.ts'

// Shared by every machine and by the Loop: colours of the fluid, phase of motion, the common frame of a machine.

/** Every machine is drawn in a box of this size; ports are given in these units. */
export const BOX = { w: 400, h: 300 } as const

export type Side = 'top' | 'bottom' | 'left' | 'right'
export interface Port { x: number; y: number; side: Side }
export type Phase = 'liquid' | 'mix' | 'vapour'

/** What the fluid is at one place: vapour fraction 0 (liquid) to 1 (vapour), and how hot, 0 (cool) to 1 (hot). */
export interface FluidLook {
  x: number
  t?: number
  /** Where the temperature sits while the fluid changes phase (the plateau in a condenser), on the same 0..1 scale as `t`. Default 0.1. */
  tSat?: number
}

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
export const lerp = (a: number, b: number, f: number): number => a + (b - a) * f

/** Colour of the fluid: blue liquid, orange vapour, a blend in between; hot vapour leans towards the danger colour. Phase is the only meaning. */
export function fluidColor(x: number, t = 0): string {
  const v = Math.round(clamp01(x) * 100)
  const base = v >= 100 ? 'var(--cy-vapour)' : v <= 0 ? 'var(--cy-liquid)' : `color-mix(in oklch, var(--cy-vapour) ${v}%, var(--cy-liquid))`
  // cool vapour is pale, hot vapour deep and red: the same orange family, so the phase stays the first thing you see
  const pale = Math.round(clamp01(x) * (1 - clamp01(t)) * 34)
  const hot = Math.round(clamp01(t) * clamp01(x) * 62)
  if (pale > 0) return `color-mix(in oklab, var(--color-fg) ${pale}%, ${base})`
  return hot === 0 ? base : `color-mix(in oklab, var(--color-danger) ${hot}%, ${base})`
}

/** What the fluid's colour shows: `phase` (blue liquid to orange vapour) or `temperature` (the theme's heat ramp, t on a fixed scale). */
export type ColorBy = 'phase' | 'temperature'
const ColorByContext = createContext<ColorBy>('phase')
export const ColorByProvider = ColorByContext.Provider
/** The colour function machines use for fluid: phase from x (and t), or temperature from t alone. */
export function useFluidColor(): (x: number, t?: number) => string {
  return useContext(ColorByContext) === 'temperature' ? (_x, t = 0) => heatColor(t) : fluidColor
}

/** Deterministic noise in 0..1 from two integers: stands in for randomness, which slides may not use. */
export function hash(i: number, k = 0): number {
  const s = Math.sin(i * 127.1 + k * 311.7 + 17.3) * 43758.5453
  return s - Math.floor(s)
}

export type Amount = number | Record<string, number>
/** A number that may be given per step (`{ idle: 0, run: 1 }`, tweened) or as a plain value (used as is, so a slider answers at once). */
export function useAmount(v: Amount | undefined, fallback: number, duration = 0.8): number {
  const step = useStep()
  const map = typeof v === 'object' && v !== null ? v : { [step.id]: v ?? fallback }
  // hooks must run in the same order every time: always call useByStep
  const moved = useByStep(map as Record<string, number>, { duration })
  return typeof v === 'object' && v !== null ? moved : (v ?? fallback)
}

/**
 * Turns completed at `rate` turns per second, read from the lab clock. When the rate changes, the angle carries on from where it was
 * (the new rate counts from that moment), so a slider or a step never makes a wheel jump. Mounted at a still, it is `rate * time`.
 */
export function usePhase(rate: number): number {
  const ms = useClock()
  const a = useRef({ t0: 0, p0: 0, rate })
  const s = a.current
  if (s.rate !== rate) {
    s.p0 += (s.rate * (ms - s.t0)) / 1000
    s.t0 = ms
    s.rate = rate
  }
  return s.p0 + (rate * (ms - s.t0)) / 1000
}

export type Look = 'symbol' | 'cutaway'
export const LOOKS: readonly Look[] = ['symbol', 'cutaway']

/** How much of the cutaway shows: 0 symbol, 1 cutaway. A step map ({ a: 'symbol', b: 'cutaway' }) grows the one into the other. */
export function useLookAmount(look: Look | Record<string, Look> | undefined, who: string): number {
  // (called for every machine, also when `cut` is given: hooks keep their order)
  const step = useStep()
  const map: Record<string, number> = {}
  let target = 1
  if (typeof look === 'object' && look !== null) {
    for (const [k, v] of Object.entries(look)) map[k] = oneOf(who, `look.${k}`, v, LOOKS, 'cutaway') === 'cutaway' ? 1 : 0
    target = -1
  } else {
    target = oneOf(who, 'look', look, LOOKS, 'cutaway') === 'cutaway' ? 1 : 0
  }
  const moved = useByStep(target === -1 ? map : { [step.id]: target }, { duration: 0.9, ease: 'power2.inOut' })
  return target === -1 ? moved : target
}

export interface MachineProps {
  /** `cutaway` (what is inside, moving) or `symbol` (the schematic sign); or per step, which then grows from one into the other. Default `cutaway`. */
  look?: Look | Record<string, Look>
  /** Position and size when placed inside another SVG (the Loop does this). */
  x?: number
  y?: number
  width?: number | string
  height?: number | string
  /** One sentence for screen readers. */
  title?: string
  /** What the fluid is where it enters and leaves, for colours. */
  fluidIn?: FluidLook
  fluidOut?: FluidLook
  /** 0 to 1, how much of the machine's own picture is on: a machine that is switched off holds still. */
  speed?: Amount
  /** Overrides `look` with a number: 0 symbol to 1 cutaway (the Loop uses it to grow one machine at a time). */
  cut?: number
}

interface FrameProps extends MachineProps {
  name: string
  symbol: ReactNode
  cutaway: (cut: number) => ReactNode
  ports: Record<string, Port>
}

/** The common frame of a machine: an SVG of the standard box, the two looks, and the ports written into the DOM for tests. */
export function MachineFrame(p: FrameProps) {
  const lookCut = useLookAmount(p.look, p.name)
  const cut = p.cut ?? lookCut
  const svg: SVGProps<SVGSVGElement> = { viewBox: `0 0 ${BOX.w} ${BOX.h}`, width: p.width ?? '100%', height: p.height ?? '100%', x: p.x, y: p.y, overflow: 'visible', preserveAspectRatio: 'xMidYMid meet' }
  // the cutaway grows out of the symbol: it scales up from the middle while it fades in
  const grow = 0.86 + 0.14 * cut
  return (
    <svg className="cy-machine" role="img" aria-label={p.title ?? `${p.name}`} data-machine={p.name} data-cut={cut.toFixed(2)} {...svg}>
      {cut < 1 && <g className="cy-symbol" opacity={1 - cut}>{p.symbol}</g>}
      {cut > 0 && <g className="cy-cutaway" opacity={cut} transform={`translate(${(BOX.w / 2) * (1 - grow)} ${(BOX.h / 2) * (1 - grow)}) scale(${grow})`}>{p.cutaway(cut)}</g>}
    </svg>
  )
}

/** A pipe of the machine's own: stroke twice, an outer wall and the fluid inside. Matches the pipes the Loop draws between machines. */
export const PIPE_W = 32
export function Pipe(p: { d: string; color: string; flow?: number; width?: number }) {
  const w = p.width ?? PIPE_W
  return (
    <g>
      <path d={p.d} className="cy-pipe-wall" strokeWidth={w + 8} />
      <path d={p.d} className="cy-pipe-fluid" strokeWidth={w} stroke={p.color} />
      {p.flow !== undefined && <path d={p.d} className="cy-pipe-flow" strokeWidth={Math.max(4, w * 0.22)} strokeDashoffset={-p.flow * 36} />}
    </g>
  )
}

/** Points of a polyline as an SVG path. */
export const poly = (pts: readonly (readonly [number, number])[]): string => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('')

/** A path with rounded corners (radius r) through the given points. */
export function rounded(pts: readonly (readonly [number, number])[], r: number): string {
  if (pts.length < 3) return poly(pts)
  let d = `M${pts[0]![0]} ${pts[0]![1]}`
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1]!, [x, y] = pts[i]!, [nx, ny] = pts[i + 1]!
    const l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(nx - x, ny - y)
    const k = Math.min(r, l1 / 2, l2 / 2)
    const ax = x - ((x - px) / l1) * k, ay = y - ((y - py) / l1) * k
    const bx = x + ((nx - x) / l2) * k, by = y + ((ny - y) / l2) * k
    d += `L${ax.toFixed(2)} ${ay.toFixed(2)}Q${x} ${y} ${bx.toFixed(2)} ${by.toFixed(2)}`
  }
  const [lx, ly] = pts[pts.length - 1]!
  return d + `L${lx} ${ly}`
}

/** Sample a polyline every `step` units: positions and tangents, for placing bubbles, drops and arrows along a tube. */
export interface Along { x: number; y: number; dx: number; dy: number; s: number }
export function pathSamples(pts: readonly (readonly [number, number])[], n: number): { len: number; at: (f: number) => Along } {
  const segs: { x0: number; y0: number; x1: number; y1: number; l: number; s0: number }[] = []
  let len = 0
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!
    const l = Math.hypot(x1 - x0, y1 - y0)
    if (l > 0) { segs.push({ x0, y0, x1, y1, l, s0: len }); len += l }
  }
  void n
  return {
    len,
    at: (f) => {
      const s = clamp01(f) * len
      let g = segs[segs.length - 1]!
      for (const sg of segs) if (s <= sg.s0 + sg.l) { g = sg; break }
      const u = (s - g.s0) / g.l
      return { x: g.x0 + (g.x1 - g.x0) * u, y: g.y0 + (g.y1 - g.y0) * u, dx: (g.x1 - g.x0) / g.l, dy: (g.y1 - g.y0) / g.l, s }
    },
  }
}

/** The same rounded path as `rounded`, as many points (for colouring a tube along its length and placing things on it). */
export function roundedPoints(pts: readonly (readonly [number, number])[], r: number, steps = 7): [number, number][] {
  const out: [number, number][] = [[pts[0]![0], pts[0]![1]]]
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1]!, [x, y] = pts[i]!, [nx, ny] = pts[i + 1]!
    const l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(nx - x, ny - y)
    const k = Math.min(r, l1 / 2, l2 / 2)
    const ax = x - ((x - px) / l1) * k, ay = y - ((y - py) / l1) * k
    const bx = x + ((nx - x) / l2) * k, by = y + ((ny - y) / l2) * k
    for (let j = 0; j <= steps; j++) {
      const u = j / steps
      out.push([(1 - u) * (1 - u) * ax + 2 * u * (1 - u) * x + u * u * bx, (1 - u) * (1 - u) * ay + 2 * u * (1 - u) * y + u * u * by])
    }
  }
  out.push([pts[pts.length - 1]![0], pts[pts.length - 1]![1]])
  return out
}
