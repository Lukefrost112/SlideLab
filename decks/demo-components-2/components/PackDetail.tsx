import { COLS, ROWS, bin, cellTemp } from './PackGrid.tsx'

/** A pack from above at 1600 x 1000, drawn with detail that only shows when it is enlarged: terminal rings, weld spots, a busbar, a sensor on its wire. No text. */
export const PACK_W = 1600, PACK_H = 1000
export function PackDetail() {
  const pitch = 190, r = 74, x0 = (PACK_W - COLS * pitch) / 2 + pitch / 2, y0 = (PACK_H - ROWS * pitch) / 2 + pitch / 2
  const cx = (c: number) => x0 + c * pitch, cy = (rr: number) => y0 + rr * pitch
  return (
    <svg width={PACK_W} height={PACK_H} viewBox={`0 0 ${PACK_W} ${PACK_H}`} style={{ background: 'var(--color-bg)' }} aria-hidden>
      <rect x={6} y={6} width={PACK_W - 12} height={PACK_H - 12} rx={30} fill="none" stroke="var(--color-fg)" strokeWidth={10} />
      {Array.from({ length: ROWS - 1 }, (_, rr) => (
        <rect key={`b${rr}`} x={cx(0) - r} y={cy(rr) + pitch / 2 - 11} width={(COLS - 1) * pitch + 2 * r} height={22} rx={6} fill="color-mix(in srgb, var(--color-fg) 35%, var(--color-bg))" />
      ))}
      {Array.from({ length: ROWS }, (_, rr) => Array.from({ length: COLS }, (_, c) => (
        <g key={`${rr}-${c}`}>
          <circle cx={cx(c)} cy={cy(rr)} r={r} fill={`var(--seq-${bin(cellTemp(c, rr, 2, 9)) + 1})`} stroke="var(--color-fg)" strokeWidth={5} />
          <circle cx={cx(c)} cy={cy(rr)} r={r * 0.56} fill="none" stroke="var(--color-fg)" strokeWidth={4} />
          {[0, 1, 2, 3].map((k) => <circle key={k} cx={cx(c) + Math.cos(k * Math.PI / 2 + 0.4) * r * 0.78} cy={cy(rr) + Math.sin(k * Math.PI / 2 + 0.4) * r * 0.78} r={5} fill="var(--color-fg)" />)}
        </g>
      )))}
      {/* a temperature sensor between four cells, on its wire */}
      <path d={`M ${cx(3) + pitch / 2} ${cy(2) + pitch / 2} C ${cx(3) + pitch / 2 + 80} ${cy(2) + pitch / 2 + 90}, ${PACK_W - 140} ${cy(4) + 60}, ${PACK_W - 30} ${cy(4) + 60}`} fill="none" stroke="var(--color-fg)" strokeWidth={6} />
      <rect x={cx(3) + pitch / 2 - 24} y={cy(2) + pitch / 2 - 24} width={48} height={48} rx={8} fill="var(--color-accent)" stroke="var(--color-fg)" strokeWidth={5} />
    </svg>
  )
}
