// A battery pack seen from above: 8 x 5 cells coloured by temperature (sample data, made from a formula so it can be checked).
export const COLS = 8, ROWS = 5, T_MIN = 30, T_STEP = 2.6

export function cellTemp(c: number, r: number, spread: number, peak: number): number {
  return T_MIN + 1 + peak * Math.exp(-((c - 3.5) ** 2 / 7 + (r - 2) ** 2 / 3.2)) + spread * ((c * 7 + r * 3) % 5) / 4
}
export const bin = (t: number) => Math.min(6, Math.max(0, Math.floor((t - T_MIN) / T_STEP)))

/** The cells only; the numbers are the caption of BeforeAfter, so the divider never cuts through them. */
export function PackGrid(props: { peak: number; spread: number }) {
  const W = 1728, H = 560, top = 130, bottom = 96, cw = W / COLS, ch = (H - top - bottom) / ROWS
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ background: 'var(--color-bg)' }} aria-hidden>
      {Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => {
        const t = cellTemp(c, r, props.spread, props.peak)
        return <rect key={`${r}-${c}`} x={c * cw + 5} y={top + r * ch + 5} width={cw - 10} height={ch - 10} rx={ch / 2 - 6} fill={`var(--seq-${bin(t) + 1})`} />
      }))}
    </svg>
  )
}

export const hottest = (peak: number, spread: number) => {
  let m = -Infinity
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) m = Math.max(m, cellTemp(c, r, spread, peak))
  return Math.round(m)
}

export function Caption(props: { value: number; text: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, whiteSpace: 'nowrap' }}>
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 76, letterSpacing: '-0.03em', lineHeight: 1 }}>{props.value} °C</span>
      <span style={{ fontSize: 34, color: 'var(--color-muted)' }}>{props.text}</span>
    </div>
  )
}
