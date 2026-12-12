import { rampGradient } from './ramp.ts'

/** A horizontal scale for a temperature picture: the deck's thermal ramp between two temperatures. */
export function HeatLegend(props: { from: number; to: number; width: number; label: string }) {
  return (
    <div style={{ width: props.width }}>
      <div style={{ height: 28, background: rampGradient(props.from, props.to, 'to right') }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 28, fontWeight: 700 }} className="sc-num">
        <span>{props.from} °C</span>
        <span style={{ color: 'var(--color-muted)', fontWeight: 600 }}>{props.label}</span>
        <span>{props.to} °C</span>
      </div>
    </div>
  )
}
