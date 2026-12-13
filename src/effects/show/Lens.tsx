import { useId, useLayoutEffect, useMemo, useRef } from 'react'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { clock } from '../../core/clock.ts'
import { useStepValue } from '../../core/steps.ts'
import { usePreview } from '../../core/preview.ts'
import { trackAsset } from '../../core/assets.ts'
import { prefersReducedMotion } from '../layerContext.ts'
import { PointerTrail } from './pointer.ts'
import { LENS_MAX, lensMap } from './lensMath.ts'

// A disc of liquid glass over the slide. What is under it is bent as by a thick lens and magnified (the content is not copied: the browser
// bends what is behind the glass), with a bright rim and a soft highlight. A step puts it somewhere; presenting live, a finger or the pointer
// carries it and it floats back. Where the browser cannot bend what is behind it, the disc is plain frosted glass.

export interface LensTarget {
  /** Centre in px of the 1920x1080 slide. */
  x: number
  y: number
  /** Radius in px. Default 200. */
  r?: number
  /** 0 hides the lens (it shrinks away), 1 shows it. Default 1. */
  show?: number
}

export interface LensProps {
  children?: ReactNode
  /** Where the lens is, by step id; a step you leave out keeps the one before. */
  targets: Record<string, LensTarget>
  /** How strongly it bends, 0..1. Default 0.7. */
  strength?: number
  duration?: number
  /** Let the pointer carry the lens while presenting. Default true. */
  play?: boolean
  className?: string
  style?: CSSProperties
}

export function Lens(props: LensProps): ReactElement {
  const preview = usePreview()
  const { children, targets, strength = 0.7, duration = 1.1, play = true, className, style } = props
  const id = useId().replace(/:/g, '')
  const map = useStepValue(
    Object.fromEntries(Object.entries(targets).map(([k, v]) => [k, [v.x, v.y, v.r ?? 200, v.show ?? 1]])),
    { duration: prefersReducedMotion() ? 0.15 : duration, ease: 'power3.inOut' },
  )
  const host = useRef<HTMLDivElement>(null)
  const disc = useRef<HTMLDivElement>(null)
  const disp = useRef<SVGFEDisplacementMapElement>(null)
  const img = useRef<SVGFEImageElement>(null)
  const live = useRef({ px: 0, py: 0, k: 0, lastMs: 0 })
  // the map is made once, before the filter first draws
  const mapUrl = useMemo(() => (typeof document === 'undefined' ? '' : lensMap(256)), [])
  useLayoutEffect(() => {
    const el = host.current
    const d = disc.current
    if (!el || !d || preview) return
    // the map is an image: tell the lab to wait until it has decoded, so that a still is not taken before the glass can bend
    const im = new Image()
    im.src = mapUrl
    trackAsset('lens-map', im.decode().catch(() => {}))
    const trail = new PointerTrail()
    const stop = play ? trail.attach(el) : () => {}
    const draw = () => {
      const v = map.current as number[]
      const L = live.current
      const w = el.offsetWidth || 1920, h = el.offsetHeight || 1080
      let x = v[0]!, y = v[1]!
      if (clock.mode === 'live') {
        const dt = Math.min(0.1, Math.max(0, (clock.ms - L.lastMs) / 1000))
        L.lastMs = clock.ms
        const here = trail.here
        const near = here && clock.ms - here.ms < 2200
        const target = near ? 1 : 0
        L.k += (target - L.k) * (1 - Math.exp(-dt * (near ? 9 : 1.6)))
        if (here && near) {
          L.px = here.x * (1920 / w)
          L.py = here.y * (1080 / h)
        }
        x += (L.px - x) * L.k
        y += (L.py - y) * L.k
      }
      const r = Math.max(1, v[2]! * Math.min(1, Math.max(0, v[3]!)))
      d.style.width = d.style.height = `${r * 2}px`
      d.style.transform = `translate(${x - r}px, ${y - r}px)`
      d.style.opacity = v[3]! < 0.02 ? '0' : '1'
      disp.current?.setAttribute('scale', String(r * LENS_MAX * 2.008 * strength))
    }
    draw()
    const o1 = map.subscribe(draw)
    const o2 = clock.subscribe(draw)
    return () => {
      o1()
      o2()
      stop()
    }
  }, [map, preview, play, strength, mapUrl])
  return (
    <div ref={host} data-lab-play={play ? '' : undefined} className={className} style={{ position: 'absolute', inset: 0, ...style }}>
      <div data-lab-allow="text-covered contrast" style={{ position: 'absolute', inset: 0 }}>{children}</div>
      {!preview && (
        <>
          <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
            <filter id={`${id}-lens`} x="0" y="0" width="1" height="1" filterUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
              <feImage ref={img} href={mapUrl} result="map" preserveAspectRatio="none" />
              <feDisplacementMap ref={disp} in="SourceGraphic" in2="map" scale="120" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </svg>
          <div
            ref={disc}
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              borderRadius: '50%',
              pointerEvents: 'none',
              backdropFilter: `url(#${id}-lens) saturate(1.25) brightness(1.08)`,
              WebkitBackdropFilter: `url(#${id}-lens) saturate(1.25) brightness(1.08)`,
              boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.55), inset 0 0 38px rgba(255,255,255,0.22), inset 14px 18px 40px rgba(255,255,255,0.18), 0 30px 60px rgba(0,0,0,0.35)',
              background: 'radial-gradient(circle at 30% 24%, rgba(255,255,255,0.34), rgba(255,255,255,0) 38%), radial-gradient(circle at 50% 50%, rgba(255,255,255,0) 62%, rgba(255,255,255,0.14) 100%)',
              willChange: 'transform',
            }}
          />
        </>
      )}
    </div>
  )
}
