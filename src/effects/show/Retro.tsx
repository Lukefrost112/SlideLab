import { useId, useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { clock } from '../../core/clock.ts'
import { useStep, useStepValue } from '../../core/steps.ts'
import { usePreview } from '../../core/preview.ts'
import { prefersReducedMotion } from '../layerContext.ts'
import { vhsBand } from './retroMath.ts'

// A look for everything inside it: an old screen, a tape, a two-colour print. The content stays real and sharp text underneath the look
// (the look is filters and overlays), so a PDF has the same words. The look comes in and out by step.

export type RetroKind = 'crt' | 'vhs' | 'duotone' | 'print'

export interface RetroProps {
  children?: ReactNode
  kind?: RetroKind
  /** How much of the look there is by step id, 0 (none) to 1. A step you leave out keeps the one before. Default always 1. */
  amount?: Record<string, number>
  /** For `duotone`: the dark and the light colour, any CSS colours. Default the theme's background and accent. */
  duo?: [string, string]
  duration?: number
  className?: string
  style?: CSSProperties
}

export function Retro(props: RetroProps): ReactElement {
  const preview = usePreview()
  const { children, kind = 'crt', amount, duo, duration = 1.0, className, style } = props
  const id = useId().replace(/:/g, '')
  const here = useStep().id
  const m = useStepValue(amount ?? { [here]: 1 }, { duration: prefersReducedMotion() ? 0.15 : duration, ease: 'power1.inOut' })
  const host = useRef<HTMLDivElement>(null)
  const over = useRef<HTMLDivElement>(null)
  const band = useRef<HTMLDivElement>(null)
  const shift = useRef<SVGFEOffsetElement>(null)
  const shiftB = useRef<SVGFEOffsetElement>(null)
  const ramp = useRef<{ r: SVGFEFuncRElement | null; g: SVGFEFuncGElement | null; b: SVGFEFuncBElement | null }>({ r: null, g: null, b: null })
  const mix = useRef<SVGFEColorMatrixElement>(null)
  useLayoutEffect(() => {
    const el = host.current
    if (!el || preview) return
    let lo: [number, number, number] = [0.05, 0.06, 0.07]
    let hi: [number, number, number] = [1, 0.48, 0.18]
    if (kind === 'duotone' || kind === 'print') {
      const read = (c: string): [number, number, number] => {
        const probe = document.createElement('span')
        probe.style.color = c
        el.append(probe)
        const v = getComputedStyle(probe).color
        probe.remove()
        const mm = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(v)
        if (mm) return [Number(mm[1]) / 255, Number(mm[2]) / 255, Number(mm[3]) / 255]
        const cc = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(v)
        return cc ? [Number(cc[1]), Number(cc[2]), Number(cc[3])] : [0, 0, 0]
      }
      lo = read(duo?.[0] ?? 'var(--color-bg, #0e0f12)')
      hi = read(duo?.[1] ?? 'var(--color-accent, #ff7a2f)')
    }
    const draw = () => {
      const a = prefersReducedMotion() ? Math.min(1, m.current as number) : (m.current as number)
      const t = clock.seconds
      if (kind === 'duotone' || kind === 'print') {
        // luminance in, two colours out: mixed with the original by `a`
        for (const [node, k] of [[ramp.current.r, 0], [ramp.current.g, 1], [ramp.current.b, 2]] as const) {
          if (!node) continue
          const lin = [lo[k]! * a, 1 + (hi[k]! - 1) * a]
          const tv = lin.map((v) => v.toFixed(4)).join(' ')
          node.setAttribute('tableValues', tv)
        }
        if (mix.current) {
          const w = a
          const l = [0.2126 * w + (1 - w), 0.7152 * w, 0.0722 * w]
          mix.current.setAttribute('values', `${l[0]} ${l[1]} ${l[2]} 0 0  ${0.2126 * w} ${0.7152 * w + (1 - w)} ${0.0722 * w} 0 0  ${0.2126 * w} ${0.7152 * w} ${0.0722 * w + (1 - w)} 0 0  0 0 0 1 0`)
        }
      }
      if (kind === 'vhs') {
        const wob = Math.sin(t * 7.1) * 1.5 + Math.sin(t * 2.3) * 2
        shift.current?.setAttribute('dx', (a * (5 + wob)).toFixed(2))
        shiftB.current?.setAttribute('dx', (-a * (5 + wob)).toFixed(2))
        const b = band.current
        if (b) {
          const y = vhsBand(t)
          b.style.top = `${(y * 100).toFixed(2)}%`
          b.style.opacity = String(a * 0.55)
        }
      }
      if (over.current) over.current.style.opacity = String(a)
    }
    draw()
    const o1 = m.subscribe(draw)
    const o2 = clock.subscribe(draw)
    return () => {
      o1()
      o2()
    }
  }, [m, kind, preview, duo?.join()])
  const filter = kind === 'vhs' ? `url(#${id}-vhs)` : kind === 'duotone' || kind === 'print' ? `url(#${id}-duo)` : kind === 'crt' ? `url(#${id}-crt)` : undefined
  return (
    <div ref={host} className={className} style={{ position: 'absolute', inset: 0, ...style }}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <filter id={`${id}-vhs`} x="-2%" y="-2%" width="104%" height="104%" colorInterpolationFilters="sRGB">
            <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
            <feOffset ref={shift} in="r" dx="5" dy="0" result="ro" />
            <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
            <feOffset ref={shiftB} in="b" dx="-5" dy="0" result="bo" />
            <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
            <feBlend in="ro" in2="g" mode="screen" result="rg" />
            <feBlend in="rg" in2="bo" mode="screen" />
          </filter>
          <filter id={`${id}-duo`} colorInterpolationFilters="sRGB">
            <feColorMatrix ref={mix} type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" />
            <feComponentTransfer>
              <feFuncR ref={(n) => { ramp.current.r = n }} type="table" tableValues="0 1" />
              <feFuncG ref={(n) => { ramp.current.g = n }} type="table" tableValues="0 1" />
              <feFuncB ref={(n) => { ramp.current.b = n }} type="table" tableValues="0 1" />
            </feComponentTransfer>
          </filter>
          <filter id={`${id}-crt`} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="1.05 0 0 0 0  0 1.08 0 0 0  0 0 1.0 0 0  0 0 0 1 0" />
          </filter>
        </defs>
      </svg>
      <div data-lab-allow={kind === 'duotone' || kind === 'print' ? 'contrast' : undefined} style={{ position: 'absolute', inset: 0, filter }}>{children}</div>
      {!preview && (
        <div ref={over} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
          {(kind === 'crt' || kind === 'vhs') && (
            <>
              <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.0) 0px, rgba(0,0,0,0.0) 2px, rgba(0,0,0,0.30) 3px, rgba(0,0,0,0.30) 4px)', mixBlendMode: 'multiply' }} />
              <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)' }} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(255,0,60,0.045), rgba(0,255,120,0.03) 50%, rgba(0,80,255,0.045))', mixBlendMode: 'screen' }} />
            </>
          )}
          {kind === 'vhs' && <div ref={band} style={{ position: 'absolute', left: 0, right: 0, height: '9%', background: 'linear-gradient(180deg, rgba(255,255,255,0), rgba(255,255,255,0.22) 55%, rgba(255,255,255,0))', mixBlendMode: 'screen' }} />}
          {kind === 'print' && (
            <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(circle at 50% 50%, rgba(0,0,0,0.45) 0, rgba(0,0,0,0.45) 1.6px, rgba(0,0,0,0) 2.2px)', backgroundSize: '7px 7px', mixBlendMode: 'multiply' }} />
          )}
        </div>
      )}
    </div>
  )
}
