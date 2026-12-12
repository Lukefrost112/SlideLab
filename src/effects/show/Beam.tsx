import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactElement } from 'react'
import { clock } from '../../core/clock.ts'
import { useStepValue } from '../../core/steps.ts'
import { usePreview } from '../../core/preview.ts'
import { prefersReducedMotion } from '../layerContext.ts'

// Pulses of light that run along lines: where energy, data or heat goes. Give it paths of your own (`paths`, SVG path data in the
// 1920x1080 slide) or point it at the lines of something that is already on the slide (`selector`, e.g. the edges of a Diagram).
// The speed and the number of pulses are step values, so a step can switch the flow on, speed it up or stop it. Position comes from the
// lab clock only, so a still shows the pulses where the clock is.

export interface BeamLevel {
  /** Pulses running along each line. 0 switches the flow off. */
  amount?: number
  /** Laps per second. */
  speed?: number
}

export interface BeamProps {
  /** SVG path data (in slide px) to run along. */
  paths?: string[]
  /** CSS selector of path elements to run along, searched in this component's parent (their own position and scale are followed). */
  selector?: string
  /** Flow by step id; a step you leave out keeps the one before. Default: 2 pulses at 0.3 laps per second all the time. */
  flow?: Record<string, BeamLevel>
  /** Length of a pulse in px. Default 90. */
  length?: number
  /** Thickness in px. Default 6. */
  width?: number
  /** CSS colour. Default the accent. */
  color?: string
  /** Draw the line itself faintly under the pulses. Default true for `paths`. */
  line?: boolean
  /** Seconds a change of flow takes. Default 0.8. */
  duration?: number
  className?: string
  style?: CSSProperties
}

const NS = 'http://www.w3.org/2000/svg'

export function Beam(props: BeamProps): ReactElement {
  const preview = usePreview()
  const { paths, selector, flow, length = 90, width = 6, color = 'var(--color-accent)', duration = 0.8, className, style } = props
  if (!paths && !selector) throw new Error('<Beam> needs paths={[ "M0 0 L100 100" ]} or selector=".sl-edge"')
  const f = flow ?? { all: { amount: 2, speed: 0.3 } }
  const map: Record<string, number[]> = {}
  for (const [id, l] of Object.entries(f)) map[id] = [l.amount ?? 2, l.speed ?? 0.3]
  const level = useStepValue(map, { duration: prefersReducedMotion() ? 0.1 : duration, ease: 'power1.inOut' })
  const host = useRef<SVGSVGElement>(null)
  const key = JSON.stringify([paths, selector, length, width, color, props.line])
  useLayoutEffect(() => {
    const svg = host.current
    if (!svg || preview) return
    while (svg.firstChild) svg.removeChild(svg.firstChild)
    interface Run { d: string; total: number; matrix: string; dash: SVGPathElement[] }
    const runs: Run[] = []
    const mk = (d: string, matrix: string, model: SVGGeometryElement) => {
      const total = model.getTotalLength()
      if (!(total > 1)) return
      const g = document.createElementNS(NS, 'g')
      if (matrix) g.setAttribute('transform', matrix)
      if (props.line ?? !selector) {
        const base = document.createElementNS(NS, 'path')
        base.setAttribute('d', d)
        base.setAttribute('fill', 'none')
        base.setAttribute('stroke', color)
        base.setAttribute('stroke-opacity', '0.18')
        base.setAttribute('stroke-width', String(width * 0.5))
        g.append(base)
      }
      const dash: SVGPathElement[] = []
      for (let i = 0; i < 8; i++) {
        for (const [w, o, blur] of [[width * 2.6, 0.22, true], [width, 1, false]] as const) {
          const p = document.createElementNS(NS, 'path')
          p.setAttribute('d', d)
          p.setAttribute('fill', 'none')
          p.setAttribute('stroke', color)
          p.setAttribute('stroke-width', String(w))
          p.setAttribute('stroke-linecap', 'round')
          p.setAttribute('stroke-opacity', String(o))
          if (blur) p.setAttribute('filter', 'url(#sl-beam-blur)')
          p.style.display = 'none'
          g.append(p)
          dash.push(p)
        }
      }
      svg.append(g)
      runs.push({ d, total, matrix, dash })
    }
    const defs = document.createElementNS(NS, 'defs')
    defs.innerHTML = `<filter id="sl-beam-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${width * 1.2}"/></filter>`
    svg.append(defs)
    const geometry = document.createElementNS(NS, 'path')
    geometry.setAttribute('fill', 'none')
    svg.append(geometry)
    if (paths) {
      for (const d of paths) {
        geometry.setAttribute('d', d)
        mk(d, '', geometry)
      }
    }
    if (selector) {
      const scope = svg.parentElement ?? document.body
      const inv = svg.getScreenCTM()?.inverse()
      scope.querySelectorAll<SVGGeometryElement>(selector).forEach((el) => {
        if (!(el instanceof SVGGeometryElement) || !inv) return
        const m = inv.multiply(el.getScreenCTM()!)
        mk(el.getAttribute('d') ?? '', `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`, el)
      })
    }
    const draw = () => {
      const [amount, speed] = level.current as number[]
      const t = clock.seconds
      for (const [ri, r] of runs.entries()) {
        const n = Math.round(amount!)
        for (let i = 0; i < 8; i++) {
          const show = i < n && speed! > 0.001
          for (let k = 0; k < 2; k++) {
            const p = r.dash[i * 2 + k]!
            if (!show) {
              p.style.display = 'none'
              continue
            }
            // position along the line, in px of path length; each run starts a little differently so neighbours do not move in step
            const lap = (t * speed! + i / Math.max(1, n) + ri * 0.137) % 1
            const pos = lap * (r.total + length) - length
            p.style.display = ''
            p.setAttribute('stroke-dasharray', `${length} ${r.total + length}`)
            p.setAttribute('stroke-dashoffset', String(-pos))
          }
        }
      }
    }
    draw()
    const off1 = level.subscribe(draw)
    const off2 = clock.subscribe(draw)
    return () => {
      off1()
      off2()
    }
  }, [key, level, preview])
  return <svg ref={host} className={className} aria-hidden="true" viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible', ...style }} />
}
