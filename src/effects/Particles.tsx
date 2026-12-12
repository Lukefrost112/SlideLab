import type { CSSProperties, ReactElement } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { trackAsset } from '../core/assets.ts'
import { usePreview } from '../core/preview.ts'
import { random } from '../core/random.ts'
import { useStep } from '../core/steps.ts'
import { attachSurface, compile, cssColor, loc } from './gl.ts'
import type { Painter, PaintInfo } from './gl.ts'
import { prefersReducedMotion } from './layerContext.ts'

// Thousands of dots that gather into text, a drawn shape or a pattern, and fly to the next one when the step changes.
// A dot's position is a function of its seeded start, its seeded target and one progress number, so the picture
// is the same every time and a step can be reached by jumping.

export type ParticleShape =
  | 'scatter'
  | 'grid'
  | 'ring'
  | 'wave'
  | { text: string; /** Font size in px at 1920 wide. Shrinks to fit. */ size?: number; weight?: number; family?: string }
  | { path: string; /** viewBox of the path, default 0 0 100 100. */ viewBox?: [number, number, number, number]; /** Draw the outline instead of filling. */ stroke?: boolean }

export interface ParticlesProps {
  /** Shape by step id, listed in step order. A step without an entry keeps the one before. */
  shapes: Record<string, ParticleShape>
  /** Number of dots. Default 9000. */
  count?: number
  /** Dot size in px at 1920 wide. Default 4.2. */
  size?: number
  /** CSS colours the dots are picked from. Default: the theme's accent, accent 2 and text colours. */
  colors?: string[]
  /** Seconds to move between shapes. Default 1.6. */
  duration?: number
  /** How far dots bow away from a straight line while travelling, 0 to 2. Default 1. */
  spread?: number
  seed?: number
  className?: string
  style?: CSSProperties
}

const VS = `#version 300 es
in vec2 aA; in vec2 aB; in vec4 aR;
uniform vec2 uRes; uniform vec2 uLayout;
uniform float uMix, uTime, uSize, uSpread;
uniform vec3 uC0, uC1, uC2;
out vec3 vCol; out float vAlpha;
void main() {
  float t = clamp(uMix * 1.5 - aR.x * 0.5, 0., 1.);
  float e = t * t * (3. - 2. * t);
  vec2 d = aB - aA;
  vec2 n = normalize(vec2(-d.y, d.x) + 1e-4);
  vec2 p = mix(aA, aB, e);
  p += n * sin(3.14159 * e) * (aR.y - .5) * min(length(d), 700.) * .6 * uSpread;
  float ph = aR.z * 6.2831;
  float calm = 1. - sin(3.14159 * e) * .0;
  p += vec2(sin(uTime * (.5 + aR.w * .7) + ph), cos(uTime * (.42 + aR.y * .6) + ph * 1.3)) * (1.2 + 3.2 * aR.w) * calm;
  vec2 clip = (p / uLayout) * 2. - 1.;
  gl_Position = vec4(clip.x, -clip.y, 0., 1.);
  gl_PointSize = max(1., uSize * (.55 + aR.w * .85) * (uRes.x / uLayout.x));
  vCol = aR.y < .62 ? uC0 : (aR.y < .86 ? uC1 : uC2);
  vAlpha = .5 + .5 * aR.x;
}`

const FS = `#version 300 es
precision highp float;
in vec3 vCol; in float vAlpha;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float a = smoothstep(1., .6, d) * vAlpha;
  outColor = vec4(vCol * a, a);
}`

interface State {
  from: Float32Array
  to: Float32Array
  /** Baked target of the move in progress, so that an interrupted move continues from where the dots are. */
  mix: number
  tween: gsap.core.Tween | null
}

function sampleShape(shape: ParticleShape, w: number, h: number, n: number, seed: string): Float32Array {
  const out = new Float32Array(n * 2)
  const rng = random(`${seed}:${typeof shape === 'string' ? shape : JSON.stringify(shape)}`)
  const put = (i: number, x: number, y: number) => {
    out[i * 2] = x
    out[i * 2 + 1] = y
  }
  if (typeof shape === 'string') {
    for (let i = 0; i < n; i++) {
      const u = rng()
      const v = rng()
      if (shape === 'scatter') put(i, u * w, v * h)
      else if (shape === 'grid') {
        const cols = Math.ceil(Math.sqrt((n * w) / h))
        put(i, (((i % cols) + 0.5) / cols) * w, ((Math.floor(i / cols) + 0.5) / Math.ceil(n / cols)) * h)
      } else if (shape === 'ring') {
        const a = u * Math.PI * 2
        const r = Math.min(w, h) * (0.36 + (v - 0.5) * 0.03)
        put(i, w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r)
      } else if (shape === 'wave') {
        const x = u * w
        put(i, x, h / 2 + Math.sin((x / w) * Math.PI * 4) * h * 0.18 + (v - 0.5) * h * 0.22 * Math.sin((x / w) * Math.PI))
      } else throw new Error(`<Particles> shape "${shape}" is not one of scatter, grid, ring, wave (or { text } or { path })`)
    }
    return out
  }
  // Text and paths are drawn on a small canvas; the dots are picked from the pixels that got ink.
  const scale = 0.5
  const cw = Math.max(8, Math.round(w * scale))
  const ch = Math.max(8, Math.round(h * scale))
  const c = document.createElement('canvas')
  c.width = cw
  c.height = ch
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = g.strokeStyle = '#fff'
  if ('text' in shape) {
    const lines = shape.text.split('\n')
    const family = shape.family ?? 'Inter'
    let size = (shape.size ?? 300) * scale
    const font = (s: number) => `${shape.weight ?? 800} ${s}px ${family}`
    g.font = font(size)
    const widest = Math.max(...lines.map((l) => g.measureText(l).width))
    if (widest > cw * 0.9) size *= (cw * 0.9) / widest
    g.font = font(size)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const lh = size * 1.0
    lines.forEach((l, i) => g.fillText(l, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * lh))
  } else {
    const [vx, vy, vw, vh] = shape.viewBox ?? [0, 0, 100, 100]
    const k = Math.min((cw * 0.8) / vw, (ch * 0.8) / vh)
    g.translate(cw / 2 - (vx + vw / 2) * k, ch / 2 - (vy + vh / 2) * k)
    g.scale(k, k)
    const p = new Path2D(shape.path)
    if (shape.stroke) {
      g.lineWidth = 3 / k * scale * 2
      g.stroke(p)
    } else g.fill(p)
  }
  const px = g.getImageData(0, 0, cw, ch).data
  const ink: number[] = []
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (px[(y * cw + x) * 4 + 3]! > 128) ink.push(x, y)
  if (ink.length === 0) throw new Error('<Particles>: the shape drew nothing (is the text empty, or the path outside its viewBox?)')
  const m = ink.length / 2
  for (let i = 0; i < n; i++) {
    const k = Math.floor(rng() * m)
    put(i, (ink[k * 2]! + rng()) / scale, (ink[k * 2 + 1]! + rng()) / scale)
  }
  return out
}

class ParticlePainter implements Painter {
  private prog: WebGLProgram | null = null
  private vao: WebGLVertexArrayObject | null = null
  private bufs: WebGLBuffer[] = []
  private uploaded: { from: Float32Array | null; to: Float32Array | null } = { from: null, to: null }
  private palette: [number, number, number][]
  private canvas: HTMLCanvasElement
  private st: State
  private n: number
  private size: number
  private spread: number
  private rand: Float32Array
  constructor(canvas: HTMLCanvasElement, st: State, n: number, size: number, spread: number, colors: string[], rand: Float32Array) {
    this.canvas = canvas
    this.st = st
    this.n = n
    this.size = size
    this.spread = spread
    this.rand = rand
    this.palette = colors.map((c) => cssColor(c, canvas))
  }
  init(gl: WebGL2RenderingContext): void {
    this.prog = compile(gl, VS, FS)
    this.vao = gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    const attr = (name: string, size: number, data: Float32Array) => {
      const b = gl.createBuffer()!
      this.bufs.push(b)
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
      const l = gl.getAttribLocation(this.prog!, name)
      gl.enableVertexAttribArray(l)
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0)
      return b
    }
    attr('aA', 2, this.st.from)
    attr('aB', 2, this.st.to)
    attr('aR', 4, this.rand)
    this.uploaded = { from: this.st.from, to: this.st.to }
  }
  paint(gl: WebGL2RenderingContext, info: PaintInfo): void {
    if (!this.prog) return
    gl.useProgram(this.prog)
    gl.bindVertexArray(this.vao)
    if (this.uploaded.from !== this.st.from) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs[0]!)
      gl.bufferData(gl.ARRAY_BUFFER, this.st.from, gl.DYNAMIC_DRAW)
      this.uploaded.from = this.st.from
    }
    if (this.uploaded.to !== this.st.to) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs[1]!)
      gl.bufferData(gl.ARRAY_BUFFER, this.st.to, gl.DYNAMIC_DRAW)
      this.uploaded.to = this.st.to
    }
    const u = (n: string) => loc(gl, this.prog!, n)
    gl.uniform2f(u('uRes'), info.w, info.h)
    gl.uniform2f(u('uLayout'), this.canvas.offsetWidth, this.canvas.offsetHeight)
    gl.uniform1f(u('uMix'), this.st.mix)
    gl.uniform1f(u('uTime'), info.time)
    gl.uniform1f(u('uSize'), this.size)
    gl.uniform1f(u('uSpread'), this.spread)
    const pal = this.palette
    for (let i = 0; i < 3; i++) {
      const c = pal[i % pal.length]!
      gl.uniform3f(u(`uC${i}`), c[0], c[1], c[2])
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArrays(gl.POINTS, 0, this.n)
    gl.disable(gl.BLEND)
  }
  dispose(gl: WebGL2RenderingContext): void {
    for (const b of this.bufs) gl.deleteBuffer(b)
    this.bufs = []
    if (this.prog) gl.deleteProgram(this.prog)
    if (this.vao) gl.deleteVertexArray(this.vao)
    this.prog = null
  }
}

const FILL: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }

export function Particles(props: ParticlesProps): ReactElement {
  const preview = usePreview()
  const { shapes, count = 9000, size = 4.2, duration = 1.6, spread = 1, seed = 1, className, style } = props
  const colors = props.colors ?? ['var(--color-fg)', 'var(--color-accent)', 'var(--color-accent-2)']
  const keys = Object.keys(shapes)
  if (keys.length === 0) throw new Error('<Particles shapes> needs at least one entry, for example { intro: "scatter", done: { text: "Hi" } }')
  const step = useStep()
  // The shape of the current step: the last listed step that has been reached (list them in step order).
  let current = keys[0]!
  for (const k of keys) if (step.reached(k)) current = k
  const ref = useRef<HTMLCanvasElement>(null)
  const st = useRef<State | null>(null)
  const live = useRef<{ key: string; targets: Map<string, Float32Array>; w: number; h: number; rand: Float32Array } | null>(null)

  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const w = canvas.offsetWidth
    const h = canvas.offsetHeight
    const targets = new Map<string, Float32Array>()
    let ready: () => void = () => {}
    trackAsset('particles', new Promise<void>((r) => (ready = r)))
    const rng = random(`particles:${seed}`)
    const rand = new Float32Array(count * 4)
    for (let i = 0; i < rand.length; i++) rand[i] = rng()
    const first = sampleShape(shapes[current]!, w, h, count, `${seed}`)
    targets.set(current, first)
    st.current = { from: first, to: first, mix: 1, tween: null }
    live.current = { key: current, targets, w, h, rand }
    let detach: (() => void) | null = null
    // Fonts first, so that text is cut from the right letters; the dots appear (already gathered) once they are ready.
    const start = async () => {
      await (document.fonts?.ready ?? Promise.resolve())
      if (!ref.current) return
      targets.clear()
      const f = sampleShape(shapes[live.current!.key]!, w, h, count, `${seed}`)
      targets.set(live.current!.key, f)
      st.current = { from: f, to: f, mix: 1, tween: null }
      detach = attachSurface(canvas, new ParticlePainter(canvas, st.current, count, size, spread, colors, rand), { seed })
    }
    void start().finally(ready)
    return () => {
      st.current?.tween?.kill()
      detach?.()
      st.current = null
      live.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, size, seed, spread, JSON.stringify(shapes), colors.join('|'), preview])

  // A new step: fly from where the dots are now to the new shape.
  useLayoutEffect(() => {
    const s = st.current
    const l = live.current
    if (!s || !l || l.key === current) return
    s.tween?.kill()
    // Bake where every dot is right now (it may be mid-flight) so that the next move starts there.
    const m = s.mix
    const baked = m >= 1 ? s.to : bake(s, l.rand, spread, m)
    const target = l.targets.get(current) ?? sampleShape(shapes[current]!, l.w, l.h, count, `${seed}`)
    l.targets.set(current, target)
    l.key = current
    s.from = baked
    s.to = target
    s.mix = 0
    const state = { v: 0 }
    const reduced = prefersReducedMotion()
    s.tween = gsap.to(state, {
      v: 1,
      duration: reduced ? 0.15 : duration,
      delay: 0,
      ease: 'power1.inOut',
      onUpdate: () => (s.mix = state.v),
      onComplete: () => (s.mix = 1),
    })
  }, [current])

  if (preview) return <div className={className} style={{ ...FILL, ...style }} />
  return <canvas ref={ref} className={className} style={{ ...FILL, ...style }} aria-hidden="true" />
}

/** Where every dot is at progress `m`, computed as the vertex shader does, so that an interrupted flight continues without a jump. */
function bake(s: State, rand: Float32Array, spread: number, m: number): Float32Array {
  const out = new Float32Array(s.from.length)
  for (let i = 0; i < out.length / 2; i++) {
    const r = rand.subarray(i * 4, i * 4 + 4)
    const t = Math.min(1, Math.max(0, m * 1.5 - r[0]! * 0.5))
    const e = t * t * (3 - 2 * t)
    const dx = s.to[i * 2]! - s.from[i * 2]!
    const dy = s.to[i * 2 + 1]! - s.from[i * 2 + 1]!
    const len = Math.hypot(dx, dy)
    const nx = -dy / (len + 1e-4)
    const ny = dx / (len + 1e-4)
    const bow = Math.sin(Math.PI * e) * (r[1]! - 0.5) * Math.min(len, 700) * 0.6 * spread
    out[i * 2] = s.from[i * 2]! + dx * e + nx * bow
    out[i * 2 + 1] = s.from[i * 2 + 1]! + dy * e + ny * bow
  }
  return out
}
