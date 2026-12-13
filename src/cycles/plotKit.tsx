import { linearTicks, makeScale } from '../components/chart/scales.ts'

// The frame the three battery-heat plots share: scales, grid, axes, tick labels and axis titles, in the same style as PropertyPlot.

export interface Frame {
  width: number
  height: number
  left: number
  top: number
  w: number
  h: number
  dx: [number, number]
  dy: [number, number]
  sx: (v: number) => number
  sy: (v: number) => number
}

export function makeFrame(width: number, height: number, dx: [number, number], dy: [number, number], pad: { left?: number; top?: number; right?: number; bottom?: number } = {}): Frame {
  const left = pad.left ?? 130, top = pad.top ?? 64, right = pad.right ?? 44, bottom = pad.bottom ?? 108
  const w = width - left - right, h = height - top - bottom
  return { width, height, left, top, w, h, dx, dy, sx: makeScale('linear', dx, [left, left + w]), sy: makeScale('linear', dy, [top + h, top]) }
}

export const pathOf = (f: Frame, pts: readonly (readonly [number, number])[]): string => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${f.sx(a).toFixed(1)} ${f.sy(b).toFixed(1)}`).join('')

export function Axes(p: { f: Frame; xLabel: string; xUnit?: string; yLabel: string; yUnit?: string; xTicks?: number[]; yTicks?: number[]; skipXZero?: boolean }) {
  const { f } = p
  const xt = p.xTicks ?? linearTicks(f.dx[0], f.dx[1], 6), yt = p.yTicks ?? linearTicks(f.dy[0], f.dy[1], 6)
  const stepOf = (t: number[]) => (t.length > 1 ? Math.abs(t[1]! - t[0]!) : 1)
  const dec = (t: number[]) => { const st = stepOf(t); return st >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(st) - 1e-9)) }
  const fmtWith = (t: number[]) => (v: number) => v.toFixed(dec(t))
  const fmtX = fmtWith(xt), fmtY = fmtWith(yt)
  return (
    <g>
      {yt.map((t) => <line key={`gy${t}`} className="cy-grid" x1={f.left} x2={f.left + f.w} y1={f.sy(t)} y2={f.sy(t)} />)}
      {xt.map((t) => <line key={`gx${t}`} className="cy-grid" x1={f.sx(t)} x2={f.sx(t)} y1={f.top} y2={f.top + f.h} />)}
      <line className="cy-axis" x1={f.left} x2={f.left + f.w} y1={f.sy(Math.max(0, f.dy[0]))} y2={f.sy(Math.max(0, f.dy[0]))} />
      <line className="cy-axis" x1={f.left} x2={f.left} y1={f.top} y2={f.top + f.h} />
      {yt.map((t) => <text key={`ty${t}`} className="cy-tick" x={f.left - 16} y={Math.min(f.sy(t), f.top + f.h - 24)} textAnchor="end" dominantBaseline="central">{fmtY(t)}</text>)}
      {xt.filter((t) => !(p.skipXZero && t === f.dx[0])).map((t) => <text key={`tx${t}`} className="cy-tick" x={f.sx(t)} y={f.top + f.h + 40} textAnchor="middle">{fmtX(t)}</text>)}
      <text className="cy-label" x={f.left} y={f.top - 30}>{p.yLabel}{p.yUnit && <tspan className="cy-unit">{`  ${p.yUnit}`}</tspan>}</text>
      <text className="cy-label" x={f.left + f.w} y={f.top + f.h + 96} textAnchor="end">{p.xLabel}{p.xUnit && <tspan className="cy-unit">{`  ${p.xUnit}`}</tspan>}</text>
    </g>
  )
}
