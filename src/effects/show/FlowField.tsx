import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactElement } from 'react'
import { clock } from '../../core/clock.ts'
import { useStep, useStepValue } from '../../core/steps.ts'
import { usePreview } from '../../core/preview.ts'
import { random } from '../../core/random.ts'
import { cssColor, isSoftwareGL } from '../gl.ts'
import { prefersReducedMotion } from '../layerContext.ts'
import { blocked, channelHalf, flowFn, indexAt, lifeEnvelope, trace } from './flow.ts'
import type { FlowName, Streamline } from './flow.ts'

// Thousands of short bright streaks that follow a flow. The flows are closed formulas (see flow.ts, and docs/showpieces.md for each one):
// the streamlines are traced once, then every streak is a function of the lab clock: where it is on its line at time t. No state, so it seeks.

export interface FlowFieldProps {
  /** One flow, or a flow by step id (the old one fades out as the new one fades in). */
  flow: FlowName | Record<string, FlowName>
  /** Streaks. Default 2000 (fewer without a GPU). */
  count?: number
  /** Flow time per second: 1 is the speed of the flow itself. Default 0.7. */
  speed?: number
  /** Length of a streak in flow time. Default 0.4. */
  trail?: number
  /** Width of a streak in px at 1920 wide. Default 3. */
  width?: number
  /** Colours from slow to fast, any CSS colours. Default cool blue, cream, orange. */
  ramp?: string[]
  /** Draw the solid parts (the cylinder, the channel walls). Default true. */
  solids?: boolean
  seed?: number
  className?: string
  style?: CSSProperties
}

const RAMP = ['#1d5c8a', '#3f9bbd', '#efe9dd', '#ffb066', '#ff6a1f']
const BUCKETS = 14
const TAILS = 3

function FlowLayer(props: { name: FlowName; active: Record<string, number> | undefined; count: number; speed: number; trail: number; width: number; ramp: string[]; solids: boolean; seed: number }): ReactElement {
  const { name, active, count, speed, trail, width, ramp, solids, seed } = props
  const preview = usePreview()
  const canvas = useRef<HTMLCanvasElement>(null)
  const here = useStep().id
  const op = useStepValue(active ?? { [here]: 1 }, { duration: 1.1, ease: 'power1.inOut' })
  useLayoutEffect(() => {
    const cv = canvas.current
    if (!cv || preview) return
    const g = cv.getContext('2d', { alpha: true })!
    const soft = isSoftwareGL()
    const scale = soft ? 0.5 : 1
    const W = Math.round(1920 * scale), H = Math.round(1080 * scale)
    cv.width = W
    cv.height = H
    const aspect = 1920 / 1080
    const half = aspect // box is x in [-aspect, aspect], y in [-1, 1]
    const f = flowFn(name)
    const rng = random(`flow:${seed}:${name}`)
    const lines: Streamline[] = []
    const nLines = Math.max(40, Math.round((soft ? Math.min(count, 1200) : count) / 3))
    for (let i = 0; i < nLines * 3 && lines.length < nLines; i++) {
      const x = (rng() * 2 - 1) * half
      const y = rng() * 2 - 1
      if (blocked(name, x, y)) continue
      const l = trace(name, f, x, y, half)
      if (l && l.total > 0.4) lines.push(l)
    }
    // colours as 0..255 triples, then bucket ramp
    const stops = ramp.map((c) => cssColor(c, cv))
    const colour = (k: number): string => {
      const p = k * (stops.length - 1)
      const i = Math.min(stops.length - 2, Math.floor(p))
      const u = p - i
      const a = stops[i]!, b = stops[i + 1]!
      return `${Math.round((a[0] + (b[0] - a[0]) * u) * 255)},${Math.round((a[1] + (b[1] - a[1]) * u) * 255)},${Math.round((a[2] + (b[2] - a[2]) * u) * 255)}`
    }
    const cols = Array.from({ length: BUCKETS }, (_, i) => colour(i / (BUCKETS - 1)))
    let vmax = 0
    for (const l of lines) for (let i = 0; i < l.n; i += 4) vmax = Math.max(vmax, l.pts[i * 3 + 2]!)
    vmax = Math.max(vmax * 0.9, 0.2)
    const parts: { line: number; phase: number }[] = []
    lines.forEach((_, i) => {
      for (let k = 0; k < 3; k++) parts.push({ line: i, phase: (k + rng() * 0.8) / 3 })
    })
    const buckets: number[][] = Array.from({ length: BUCKETS * TAILS }, () => [])
    const sx = W / (2 * half), sy = H / 2
    const X = (x: number) => (x + half) * sx
    const Y = (y: number) => (1 - (y + 1) / 2) * H
    const still = prefersReducedMotion()
    const draw = () => {
      const o = op.current as number
      g.clearRect(0, 0, W, H)
      if (o < 0.01) return
      const t = still ? 2.4 : clock.seconds
      for (const b of buckets) b.length = 0
      const M = 7
      for (const p of parts) {
        const line = lines[p.line]!
        const T = line.total
        const tau = (((p.phase * T + t * speed) % T) + T) % T
        const env = lifeEnvelope(tau / T)
        if (env < 0.04) continue
        let px = 0, py = 0
        for (let m = 0; m <= M; m++) {
          const tm = Math.max(0, tau - (m / M) * trail)
          const i = indexAt(line, tm)
          const x = X(line.pts[i * 3]!), y = Y(line.pts[i * 3 + 1]!)
          if (m > 0) {
            const k = Math.min(BUCKETS - 1, Math.floor(Math.min(1, line.pts[i * 3 + 2]! / vmax) ** 1.5 * (BUCKETS - 1) + 0.5))
            const tail = Math.min(TAILS - 1, Math.floor(((M - m) / M) * TAILS * (0.6 + 0.4 * env)))
            const arr = buckets[k * TAILS + tail]!
            arr.push(px, py, x, y)
          }
          px = x
          py = y
        }
      }
      g.lineCap = 'round'
      g.lineWidth = Math.max(1, width * scale)
      g.globalCompositeOperation = 'lighter'
      for (let k = 0; k < BUCKETS; k++) {
        for (let a = 0; a < TAILS; a++) {
          const arr = buckets[k * TAILS + a]!
          if (arr.length === 0) continue
          g.strokeStyle = `rgba(${cols[k]},${((0.18 + 0.3 * (a / (TAILS - 1)) ** 1.1) * o).toFixed(3)})`
          g.beginPath()
          for (let i = 0; i < arr.length; i += 4) {
            g.moveTo(arr[i]!, arr[i + 1]!)
            g.lineTo(arr[i + 2]!, arr[i + 3]!)
          }
          g.stroke()
        }
      }
      g.globalCompositeOperation = 'source-over'
      if (solids) {
        const fill = 'rgb(14,15,18)'
        g.lineWidth = 3 * scale
        g.strokeStyle = `rgba(${cols[BUCKETS - 3]},${0.8 * o})`
        g.fillStyle = fill
        if (name === 'cylinder') {
          g.beginPath()
          g.arc(X(0), Y(0), 0.3 * sy * 0.98, 0, Math.PI * 2)
          g.globalAlpha = o
          g.fill()
          g.globalAlpha = 1
          g.stroke()
        } else if (name === 'channel') {
          g.globalAlpha = o
          for (const s of [1, -1]) {
            g.beginPath()
            g.moveTo(X(-half), Y(s * 1.1))
            for (let i = 0; i <= 80; i++) {
              const x = -half + (i / 80) * 2 * half
              g.lineTo(X(x), Y(s * channelHalf(x)))
            }
            g.lineTo(X(half), Y(s * 1.1))
            g.closePath()
            g.fill()
            g.stroke()
          }
          g.globalAlpha = 1
        }
      }
    }
    draw()
    const a = op.subscribe(draw)
    const b = clock.subscribe(draw)
    return () => {
      a()
      b()
    }
  }, [name, count, speed, trail, width, solids, seed, preview, op, ramp.join()])
  if (preview) return <div style={{ position: 'absolute', inset: 0 }} />
  return <canvas ref={canvas} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
}

export function FlowField(props: FlowFieldProps): ReactElement {
  const { flow, count = 2000, speed = 0.7, trail = 0.4, width = 3, ramp = RAMP, solids = true, seed = 1, className, style } = props
  const names = typeof flow === 'string' ? [flow] : [...new Set(Object.values(flow))]
  const label = names.join(', ')
  return (
    <div className={className} role="img" aria-label={`Flow: ${label}`} style={{ position: 'absolute', inset: 0, ...style }}>
      {names.map((n) => (
        <FlowLayer
          key={n}
          name={n}
          active={typeof flow === 'string' ? undefined : Object.fromEntries(Object.entries(flow).map(([s, f]) => [s, f === n ? 1 : 0]))}
          count={count}
          speed={speed}
          trail={trail}
          width={width}
          ramp={ramp}
          solids={solids}
          seed={seed}
        />
      ))}
    </div>
  )
}
