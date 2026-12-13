import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { useStepValue } from '../../core/steps.ts'
import { usePreview } from '../../core/preview.ts'
import { trackAsset } from '../../core/assets.ts'
import { prefersReducedMotion } from '../layerContext.ts'
import { layoutText } from './shapes.ts'
import type { TextLayout } from './shapes.ts'
import { windowFocus } from './windowMath.ts'

// Giant letters as a window onto another scene, and the camera flies through the stroke of a letter until the scene fills the screen.
// The scene is ordinary content (any elements). It is cut by the shape of the text with a mask made from the real font; the zoom
// scales that mask while the scene itself stays at its own size, so what you see through the letters is the scene as it will be.

export interface TypeWindowProps {
  /** What shows through the letters, and what fills the screen after the fly-through. */
  children?: ReactNode
  /** Shown behind the letters, around them. Default: nothing (the slide's own background). */
  behind?: ReactNode
  text: string
  /** Font size in px at 1920 wide. Default 560. */
  size?: number
  weight?: number
  family?: string
  /** Centre of the text, as shares of the box. Default [0.5, 0.5]. */
  at?: [number, number]
  /** How far through the camera is, by step id: 0 outside, 1 inside the scene. A step you leave out keeps the one before. */
  through: Record<string, number>
  /** Seconds the fly-through takes. Default 2.4. */
  duration?: number
  /** Zoom at which the scene fills the screen. Default: found from the letters (their thickest stroke). */
  zoom?: number
  className?: string
  style?: CSSProperties
}

export function TypeWindow(props: TypeWindowProps): ReactElement {
  const preview = usePreview()
  const { children, behind, text, size = 560, weight = 800, family, at = [0.5, 0.5], through, duration = 2.4, className, style } = props
  const m = useStepValue(through, { duration: prefersReducedMotion() ? 0.2 : duration, ease: 'power3.inOut' })
  const host = useRef<HTMLDivElement>(null)
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const geo = useRef({ ox: 960, oy: 540, S: 12 })
  const [layout, setLayout] = useState<TextLayout | null>(null)
  const [ready, setReady] = useState(false)
  const draw = () => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const z = m.current as number
    const { ox, oy, S } = geo.current
    const k = Math.exp(z * Math.log(S))
    o.style.transformOrigin = `${ox}px ${oy}px`
    i.style.transformOrigin = `${ox}px ${oy}px`
    o.style.transform = k === 1 ? '' : `scale(${k})`
    i.style.transform = k === 1 ? '' : `scale(${1 / k})`
  }
  useLayoutEffect(() => {
    const el = host.current
    if (!el || preview) return
    let dead = false
    let done: () => void = () => {}
    trackAsset('type-window', new Promise<void>((r) => (done = r)))
    const go = async () => {
      const w = el.offsetWidth, h = el.offsetHeight
      const fam = family ?? (getComputedStyle(el).getPropertyValue('--font-display').trim() || 'sans-serif')
      await Promise.all([document.fonts?.ready, document.fonts?.load(`${weight} 64px ${fam}`, text)].filter(Boolean))
      if (dead) return
      const K = Math.min(2, 4096 / w)
      const c = document.createElement('canvas')
      c.width = Math.round(w * K)
      c.height = Math.round(h * K)
      const g = c.getContext('2d', { willReadFrequently: true })!
      g.scale(K, K)
      const t = layoutText(g, { text, size, weight, family, at }, w, h, fam)
      g.font = t.font
      g.fillStyle = '#fff'
      g.textAlign = t.align === 'center' ? 'center' : 'left'
      g.textBaseline = 'alphabetic'
      t.lines.forEach((l, i) => g.fillText(l, t.align === 'center' ? t.cx : t.left, t.baseline + i * t.step))
      // where to fly: the middle of the thickest stroke
      const cell = 8
      const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell)
      const small = document.createElement('canvas')
      small.width = gw
      small.height = gh
      const sg = small.getContext('2d', { willReadFrequently: true })!
      sg.drawImage(c, 0, 0, gw, gh)
      const px = sg.getImageData(0, 0, gw, gh).data
      const alpha = new Uint8Array(gw * gh)
      for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3]! > 160 ? 1 : 0
      const f = windowFocus(alpha, gw, gh)
      const ox = (f.x + 0.5) * cell, oy = (f.y + 0.5) * cell, r = Math.max(1, f.r * cell)
      const far = Math.max(Math.hypot(ox, oy), Math.hypot(w - ox, oy), Math.hypot(ox, h - oy), Math.hypot(w - ox, h - oy))
      const need = (far / r) * 1.08
      geo.current = { ox, oy, S: props.zoom ?? Math.min(80, Math.max(3, need)) }
      const url = c.toDataURL('image/png')
      if (!outer.current) return
      outer.current.style.webkitMaskImage = outer.current.style.maskImage = `url(${url})`
      outer.current.style.webkitMaskSize = outer.current.style.maskSize = `${w}px ${h}px`
      setLayout(t)
      setReady(true)
      draw()
    }
    void go().finally(done)
    const off = m.subscribe(draw)
    return () => {
      dead = true
      off()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, size, weight, family, at.join(), preview, props.zoom])
  if (preview) return <div className={className} style={{ position: 'absolute', inset: 0, ...style }} />
  void ready
  return (
    <div ref={host} className={className} style={{ position: 'absolute', inset: 0, overflow: 'hidden', ...style }}>
      {behind}
      <div ref={outer} style={{ position: 'absolute', inset: 0, maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat', visibility: ready ? 'visible' : 'hidden' }}>
        <div ref={inner} style={{ position: 'absolute', inset: 0 }}>{children}</div>
      </div>
      {layout && (
        <div
          aria-label={text}
          data-lab-allow="contrast text-covered"
          style={{
            position: 'absolute',
            left: layout.align === 'center' ? 0 : layout.left,
            width: layout.align === 'center' ? '100%' : undefined,
            top: layout.baseline - ((layout.step - (layout.ascent + layout.descent)) / 2 + layout.ascent),
            textAlign: layout.align === 'center' ? 'center' : 'left',
            font: layout.font,
            lineHeight: `${layout.step}px`,
            whiteSpace: 'pre',
            color: 'transparent',
            pointerEvents: 'none',
          }}
        >
          {layout.lines.join('\n')}
        </div>
      )}
    </div>
  )
}
