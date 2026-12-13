import { createContext, useContext, useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { clock } from '../../core/clock.ts'
import { useStepValue } from '../../core/steps.ts'
import type { MotionRef } from '../../core/steps.ts'
import { usePreview } from '../../core/preview.ts'
import { prefersReducedMotion } from '../layerContext.ts'
import { PointerTrail } from './pointer.ts'

// Real depth with plain DOM: a 3D scene (CSS perspective) of flat layers at different distances. A step moves the camera
// (sideways, up, in, tilted) or moves layers apart; near layers move more than far ones, as they do through a window.
// Everything stays real text and real shapes, so it prints and reads like any slide. The pointer (or a finger) tilts the
// camera a little while presenting, and the camera comes back when it stops or leaves.

export interface Camera {
  /** Sideways and up, px. Positive x moves the camera right (the scene appears to go left). */
  x: number
  y: number
  /** Dolly towards the scene in px: nearer layers grow faster than far ones. */
  z: number
  /** Tilt in degrees about the horizontal and the vertical axis. */
  rx: number
  ry: number
}
const REST: Camera = { x: 0, y: 0, z: 0, rx: 0, ry: 0 }
const KEYS: (keyof Camera)[] = ['x', 'y', 'z', 'rx', 'ry']

export interface ParallaxProps {
  children: ReactNode
  /** The camera by step id; missing values are 0, a step you leave out keeps the one before. */
  camera?: Record<string, Partial<Camera>>
  /** Distance of the eye from the slide plane in px: smaller is a stronger perspective. Default 2200. */
  perspective?: number
  /** Distance behind the slide plane the camera turns around, px. Default 0. */
  pivot?: number
  /** Slow ambient drift in px, on the lab clock. Default 8; 0 for none. */
  drift?: number
  /** How far the pointer or a finger may tilt the camera, in degrees. Default 3; 0 to switch it off. */
  play?: number
  /** Seconds a camera move takes. Default 1.8. */
  duration?: number
  className?: string
  style?: CSSProperties
}

interface Ctx { perspective: number }
const PCtx = createContext<Ctx>({ perspective: 2200 })

export function Parallax(props: ParallaxProps): ReactElement {
  const preview = usePreview()
  const { children, camera, perspective = 2200, pivot = 0, drift = 8, play = 3, duration = 1.8, className, style } = props
  if (perspective < 200) throw new Error('<Parallax perspective> is a distance in px, 200 or more (default 2200)')
  const map: Record<string, number[]> = {}
  if (camera) for (const [id, c] of Object.entries(camera)) map[id] = KEYS.map((k) => c[k] ?? 0)
  const reduced = prefersReducedMotion()
  const cam = useValue<number[]>(camera ? map : KEYS.map((k) => REST[k]), { duration: reduced ? 0.15 : duration, ease: 'power2.inOut' })
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const live = useRef({ px: 0, py: 0, lastMs: 0, idleMs: 0 })

  useLayoutEffect(() => {
    const el = host.current
    const sc = scene.current
    if (!el || !sc || preview) return
    const trail = new PointerTrail()
    const stop = play > 0 ? trail.attach(el) : () => {}
    const apply = () => {
      const c = cam.current as number[]
      const t = clock.seconds
      const L = live.current
      const w = el.offsetWidth || 1920, h = el.offsetHeight || 1080
      // live only: the pointer's place, smoothed, fading out when it has been still for a while
      if (clock.mode === 'live') {
        const dt = Math.min(0.1, Math.max(0, (clock.ms - L.lastMs) / 1000))
        L.lastMs = clock.ms
        const here = trail.here
        if (here && clock.ms - here.ms < 2500) {
          const k = 1 - Math.exp(-dt * 5)
          L.px += ((here.x / w - 0.5) * 2 - L.px) * k
          L.py += ((here.y / h - 0.5) * 2 - L.py) * k
        } else {
          const k = 1 - Math.exp(-dt * 2.2)
          L.px -= L.px * k
          L.py -= L.py * k
        }
      }
      const dx = drift * (Math.sin(t * 0.37) + 0.5 * Math.sin(t * 0.71 + 1.3))
      const dy = drift * 0.6 * (Math.cos(t * 0.31 + 0.4) + 0.5 * Math.sin(t * 0.63))
      const x = c[0]! + dx, y = c[1]! + dy
      const rx = c[3]! - L.py * play * 0.8 + dy * 0.004
      const ry = c[4]! + L.px * play + dx * 0.004
      // The scene moves the opposite way to the camera. Turning is about the pivot plane.
      sc.style.transform = `translate3d(${-x}px, ${-y}px, ${c[2]}px) rotateX(${rx}deg) rotateY(${ry}deg)`
    }
    apply()
    const offMotion = cam.subscribe(apply)
    const offClock = clock.subscribe(apply)
    return () => {
      offMotion()
      offClock()
      stop()
    }
  }, [cam, drift, play, preview])

  return (
    <PCtx.Provider value={{ perspective }}>
      <div ref={host} data-lab-play={play > 0 ? '' : undefined} className={className} style={{ position: 'absolute', inset: 0, perspective: `${perspective}px`, perspectiveOrigin: '50% 50%', overflow: 'hidden', ...style }}>
        <div ref={scene} style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transformOrigin: `50% 50% ${-pivot}px` }}>{children}</div>
      </div>
    </PCtx.Provider>
  )
}

export interface ParallaxLayerProps {
  children?: ReactNode
  /** Distance behind the slide plane in px (negative: in front of it). A record moves the layer by step. Default 0. */
  z?: number | Record<string, number>
  /** Opacity, also by step. Default 1. */
  opacity?: number | Record<string, number>
  /** Sideways and up shift in px, also by step: where this layer sits on the slide. */
  x?: number | Record<string, number>
  y?: number | Record<string, number>
  /** Seconds a move by step takes. Default 1.8. */
  duration?: number
  className?: string
  style?: CSSProperties
}

/**
 * A value that is either fixed or given by step. Which of the two is a property of the component's use, not of the moment, so the
 * hook order never changes between renders of the same component.
 */
function useValue<T extends number | number[]>(v: T | Record<string, T>, opts: { duration: number; ease: string }): MotionRef<T> {
  const isMap = typeof v === 'object' && !Array.isArray(v)
  const fixed = useRef<MotionRef<T>>(null)
  if (isMap) return useStepValue(v as Record<string, T>, opts) as MotionRef<T> // eslint-disable-line react-hooks/rules-of-hooks
  fixed.current = { current: v as T, subscribe: () => () => {} }
  return fixed.current
}

/** One flat layer of the scene. It is drawn at the size it has on the slide, wherever its depth is. */
export function ParallaxLayer(props: ParallaxLayerProps): ReactElement {
  const { children, z, opacity, x, y, duration = 1.8, className, style } = props
  const { perspective } = useContext(PCtx)
  const reduced = prefersReducedMotion()
  const o = { duration: reduced ? 0.15 : duration, ease: 'power2.inOut' }
  const mz = useValue(z ?? 0, o)
  const mo = useValue(opacity ?? 1, o)
  const mx = useValue(x ?? 0, o)
  const my = useValue(y ?? 0, o)
  const el = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const e = el.current
    if (!e) return
    const apply = () => {
      const d = mz.current
      // pushed back by d, it would look smaller by P / (P + d): scaled up by the inverse it keeps the size it was designed at
      e.style.transform = `translate3d(${mx.current}px, ${my.current}px, ${-d}px) scale(${(perspective + d) / perspective})`
      e.style.opacity = String(mo.current)
    }
    apply()
    const subs = [mz, mo, mx, my].map((m: MotionRef<number>) => m.subscribe(apply))
    return () => subs.forEach((u) => u())
  }, [mz, mo, mx, my, perspective])
  return (
    <div ref={el} className={className} style={{ position: 'absolute', inset: 0, backfaceVisibility: 'hidden', ...style }}>
      {children}
    </div>
  )
}
