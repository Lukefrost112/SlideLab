import { Reveal } from 'slidelab'

export interface CurveRow {
  name: string
  /** Samples from the inlet (u = 0) to the outlet (u = 1), evenly spaced. */
  values: number[]
  /** The words under the name, e.g. "98 to 732 m/s". */
  range: string
  /** Colour: a theme variable such as `var(--series-1)`. */
  colour: string
  /** The scale runs from 0 to this value (default: the largest sample). */
  top?: number
}
export interface CurveMark { u: number; text: string; sub?: string }

const W = 1920

/**
 * Curves under a picture, lined up with it: `x0` and `x1` are the stage pixels where the model's inlet and outlet are (see `stagePoints`),
 * so a mark at u sits under the same place of the model. Every row starts at zero, so the heights are honest. Real DOM text, 28 px.
 */
export function CurveStrip(p: { x0: number; x1: number; top: number; rowHeight: number; rows: CurveRow[]; marks: CurveMark[]; at: string; until?: string; tagsTop: number; note?: string }) {
  const gap = 14
  const h = p.rows.length * (p.rowHeight + gap)
  const X = (u: number) => p.x0 + u * (p.x1 - p.x0)
  const rowTop = (i: number) => i * (p.rowHeight + gap) + 4
  return (
    <Reveal at={p.at} until={p.until} from={{ y: 0 }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: 1080, pointerEvents: 'none' }}>
        <svg width={W} height={h} viewBox={`0 0 ${W} ${h}`} style={{ position: 'absolute', left: 0, top: p.top }}>
          {p.marks.map((m) => <line key={m.text} x1={X(m.u)} x2={X(m.u)} y1={-(p.top - p.tagsTop - 66)} y2={h} stroke="var(--color-muted)" strokeWidth={2} strokeDasharray="4 8" />)}
          {p.rows.map((r, i) => {
            const top = r.top ?? Math.max(...r.values)
            const y0 = rowTop(i) + p.rowHeight, y = (v: number) => y0 - (v / top) * (p.rowHeight - 10)
            const pts = r.values.map((v, k) => `${X(k / (r.values.length - 1)).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
            const at = (u: number) => r.values[Math.round(u * (r.values.length - 1))]!
            return (
              <g key={r.name}>
                <line x1={p.x0} x2={p.x1} y1={y0} y2={y0} stroke="var(--color-line)" strokeWidth={2} />
                <polyline points={pts} fill="none" stroke={r.colour} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
                {p.marks.map((m) => <circle key={m.text} cx={X(m.u)} cy={y(at(m.u))} r={9} fill={r.colour} stroke="var(--color-bg)" strokeWidth={3} />)}
              </g>
            )
          })}
        </svg>
        {p.rows.map((r, i) => (
          <div key={r.name} style={{ position: 'absolute', left: 'var(--margin)', top: p.top + rowTop(i), height: p.rowHeight, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 2 }}>
            <div style={{ fontFamily: 'var(--font-label)', fontSize: 30, fontWeight: 700, color: r.colour, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{r.name}</div>
            <div style={{ fontFamily: 'var(--font-label)', fontSize: 28, color: 'var(--color-fg)', fontVariantNumeric: 'tabular-nums' }}>{r.range}</div>
          </div>
        ))}
        {p.marks.map((m) => (
          <div key={m.text} style={{ position: 'absolute', left: X(m.u), top: p.tagsTop, transform: 'translateX(-50%)', textAlign: 'center', fontFamily: 'var(--font-label)', fontSize: 28, lineHeight: 1.15, fontWeight: 700, color: 'var(--color-fg)', whiteSpace: 'nowrap' }}>
            {m.text}
            {m.sub ? <div style={{ fontWeight: 400, color: 'var(--color-muted)' }}>{m.sub}</div> : null}
          </div>
        ))}
        {p.note ? <div style={{ position: 'absolute', left: 'var(--margin)', top: p.tagsTop, width: 480, fontFamily: 'var(--font-label)', fontSize: 26, lineHeight: 1.2, color: 'var(--color-muted)' }}>{p.note}</div> : null}
      </div>
    </Reveal>
  )
}
