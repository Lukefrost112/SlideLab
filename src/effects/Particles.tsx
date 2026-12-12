import type { CSSProperties, ReactElement } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { clock } from '../core/clock.ts'
import { trackAsset } from '../core/assets.ts'
import { usePreview } from '../core/preview.ts'
import { random } from '../core/random.ts'
import { useStep } from '../core/steps.ts'
import { attachSurface, compile, cssColor, isSoftwareGL, loc } from './gl.ts'
import type { Painter, PaintInfo } from './gl.ts'
import { prefersReducedMotion } from './layerContext.ts'
import { PointerTrail, TRAIL } from './show/pointer.ts'
import { SWIRL, bakeFlight, yawAt } from './show/sample.ts'
import type { Cloud, PulseData } from './show/sample.ts'
import { buildCloud, isPicture, isText, shapeKey, validateShape } from './show/shapes.ts'
import type { BuildEnv, ParticleShape, TextLayout } from './show/shapes.ts'

// Up to 100 000 dots on the GPU, with depth, size and light. They gather into text (several lines), a drawn shape, a picture
// (the dots take its colours), a 3D model (points from sampleObject3D) or a chart, and fly to the next shape on the step.
// A dot's place is a function of its seeded start, its seeded target and one progress number, so the picture is the same every time
// and a step can be reached by jumping. The pointer pushes dots aside (live only; see show/pointer.ts), they come back by themselves.

export type { ParticleShape, TextShape, PathShape, PictureShape, ModelShape, ChartShape } from './show/shapes.ts'

export interface ParticlesProps {
  /** Shape by step id, listed in step order. A step without an entry keeps the one before. */
  shapes: Record<string, ParticleShape>
  /** Number of dots, up to 100 000. Default 24 000. Without a GPU about 5 000 are drawn. */
  count?: number
  /** Dot size in px at 1920 wide. Default 3.6. */
  size?: number
  /** CSS colours the dots are picked from: mostly the first. Default: the theme's text, accent and accent 2. */
  colors?: string[]
  /** Seconds to move between shapes. Default 2. */
  duration?: number
  /** How far dots bow away from a straight line while travelling, 0 to 2. Default 1. */
  spread?: number
  /** Strength of the perspective, 0 (flat) to 2. Default 1. */
  depth?: number
  /** Let the pointer push dots aside while presenting. Default true. */
  play?: boolean
  /**
   * Draw only the dots in front of (`front`) or behind (`behind`) a plane at depth `plane`. Two copies, one of each with text between,
   * make a model that turns in front of and behind a line of text (see `ModelStage`).
   */
  slice?: 'front' | 'behind'
  /** Depth of that plane in px, 0 is the middle of the model. Default 0. */
  plane?: number
  seed?: number
  className?: string
  style?: CSSProperties
}

const MAX = 100000
const NPTR = TRAIL

const VS = `#version 300 es
in vec3 aA; in vec3 aB; in vec3 nA; in vec3 nB; in vec4 cA; in vec4 cB; in vec4 aR;
uniform vec2 uRes; uniform vec2 uLayout;
uniform float uMix, uTime, uSize, uSpread, uYawA, uYawB, uDir, uSizeK, uAlpha, uDepth;
uniform int uPtrN;
uniform vec4 uPtr[${NPTR}];
uniform float uSlice, uPlane;
uniform vec4 uPu[8];
out vec3 vPul;
out vec3 vCol; out float vAlpha; out float vLight; out float vShade; out float vHeat;
vec4 pulseOf(vec3 q, int o) {
  vec4 s = uPu[o + 2];
  if (s.x <= 0.) return vec4(0.);
  vec4 ax = uPu[o]; vec4 r = uPu[o + 1];
  float v = ax.w > .5 ? length(q - uPu[o + 3].xyz) : dot(q, ax.xyz);
  float u = (v - r.x) / max(r.y - r.x, 1e-3);
  float f = uTime * r.z;
  float c = -.35 + 1.7 * (f - floor(f));
  float d = u - c;
  float k = d / (r.w * (d < 0. ? 3.2 : .55));
  return vec4(s.yzw, s.x * exp(-k * k));
}
vec3 yaw(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
void main() {
  vec3 A = yaw(aA, uYawA), B = yaw(aB, uYawB);
  vec3 NA = yaw(nA, uYawA), NB = yaw(nB, uYawB);
  float order = .7 * clamp((aB.x + uLayout.x * .5) / uLayout.x, 0., 1.) + .3 * aR.x;
  order = uDir > 0. ? order : 1. - order;
  float t = clamp(uMix * 1.7 - order * .7, 0., 1.);
  float e = .5 * (t * t * (3. - 2. * t)) + .5 * (1. - pow(1. - t, 3.));
  vec2 d = B.xy - A.xy;
  float len = length(d);
  vec2 n2 = vec2(-d.y, d.x) / (len + 1e-4);
  float arc = sin(3.14159 * e);
  vec3 p = mix(A, B, e);
  p.xy += n2 * arc * (aR.y - .5) * min(len, 700.) * .6 * uSpread;
  float ang = ${SWIRL.toFixed(3)} * arc * (.6 + .4 * aR.y) * uSpread * uDir;
  p.xy = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * p.xy;
  p.z += arc * (aR.z - .3) * 300.;
  vec3 nrm = normalize(mix(NA, NB, e) + vec3(0., 0., 1e-4));
  float ph = aR.z * 6.2831;
  p.xy += vec2(sin(uTime * (.5 + aR.w * .7) + ph), cos(uTime * (.42 + aR.y * .6) + ph * 1.3)) * (.5 + 1.6 * aR.w);
  vec2 P0 = p.xy + uLayout * .5;
  vec3 push = vec3(0.);
  float heat = 0.;
  for (int i = 0; i < ${NPTR}; i++) {
    if (i >= uPtrN) break;
    vec4 s = uPtr[i];
    vec2 dd = P0 - s.xy;
    float dist = length(dd);
    if (dist < 190.) {
      float f = (1. - dist / 190.); f *= f;
      float amp = s.w * exp(-s.z * 2.4) * (1. - exp(-s.z * 30.));
      push.xy += dd / (dist + 1e-3) * f * amp * 110.;
      push.z += f * amp * 176.;
      heat += f * amp;
    }
  }
  p += push;
  if (uSlice != 0. && (uSlice > 0. ? p.z < uPlane : p.z >= uPlane)) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
  vec4 pa = pulseOf(aA, 0); vec4 pb = pulseOf(aB, 4);
  vPul = pa.rgb * pa.a * (1. - e) + pb.rgb * pb.a * e;
  float pk = max(vPul.r, max(vPul.g, vPul.b));
  float persp = 2400. / (2400. - p.z * uDepth);
  vec2 xy = p.xy * persp;
  gl_Position = vec4(xy.x / (uLayout.x * .5), -xy.y / (uLayout.y * .5), 0., 1.);
  float mul = mix(cA.a, cB.a, e) * 2.;
  gl_PointSize = max(1.5, uSize * (.6 + .8 * aR.w) * mul * persp * uSizeK * (1. + heat * .8 + pk * .9) * (uRes.x / uLayout.x));
  vCol = mix(cA.rgb, cB.rgb, e);
  vec3 L = normalize(vec3(-.45, -.55, .7));
  vLight = .3 + 1.05 * pow(max(dot(nrm, L), 0.), .8) + .35 * pow(1. - abs(nrm.z), 2.);
  vShade = smoothstep(-.02, .18, nrm.z) * mix(.7, 1.1, clamp(p.z / 500. + .5, 0., 1.));
  vHeat = min(1., heat);
  vAlpha = (.88 + .12 * aR.x) * uAlpha;
}`

const FS = `#version 300 es
precision highp float;
in vec3 vCol; in float vAlpha; in float vLight; in float vShade; in float vHeat; in vec3 vPul;
out vec4 outColor;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float r2 = dot(q, q);
  if (r2 > 1.) discard;
  vec3 n = vec3(q.x, -q.y, sqrt(1. - r2));
  vec3 L = normalize(vec3(-.45, -.55, .7));
  float diff = max(dot(n, L), 0.);
  float spec = pow(max(dot(reflect(-L, n), vec3(0., 0., 1.)), 0.), 22.);
  vec3 c = vCol * (.62 + .45 * diff) * vLight * vShade + vec3(spec) * .3 * vShade;
  c = mix(c, vec3(1., .93, .78), vHeat * .45);
  c += vPul * (.55 + .9 * diff) * smoothstep(0., .3, vShade);
  float a = (1. - smoothstep(.7, 1., sqrt(r2))) * vAlpha;
  outColor = vec4(c * a, a);
}`

interface Live {
  from: Cloud
  to: Cloud
  mix: number
  dir: 1 | -1
  alpha: number
  sizeK: number
  /** Seconds on the surface clock at the latest paint, for baking. */
  time: number
  trail: PointerTrail
}

function packPulse(out: Float32Array, o: number, p: PulseData | undefined): void {
  out.fill(0, o, o + 16)
  if (!p) return
  out.set([p.axis[0], p.axis[1], p.axis[2], p.radial ? 1 : 0], o)
  out.set([p.lo, p.hi, p.speed, p.width], o + 4)
  out.set([p.strength, p.rgb[0], p.rgb[1], p.rgb[2]], o + 8)
  out.set([p.centre[0], p.centre[1], p.centre[2], 0], o + 12)
}

class ParticlePainter implements Painter {
  private prog: WebGLProgram | null = null
  private vao: WebGLVertexArrayObject | null = null
  private bufs: WebGLBuffer[] = []
  private up: Cloud[] = []
  private canvas: HTMLCanvasElement
  private st: Live
  private size: number
  private spread: number
  private depth: number
  private rand: Float32Array
  private draw: number
  private slice: number
  private plane: number
  private pu = new Float32Array(32)
  constructor(canvas: HTMLCanvasElement, st: Live, size: number, spread: number, depth: number, rand: Float32Array, draw: number, slice = 0, plane = 0) {
    this.slice = slice
    this.plane = plane
    this.canvas = canvas
    this.st = st
    this.size = size
    this.spread = spread
    this.depth = depth
    this.rand = rand
    this.draw = draw
  }
  init(gl: WebGL2RenderingContext): void {
    this.prog = compile(gl, VS, FS)
    this.vao = gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    const mk = (name: string, size: number, type: number, norm: boolean, data: ArrayBufferView) => {
      const b = gl.createBuffer()!
      this.bufs.push(b)
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
      const l = gl.getAttribLocation(this.prog!, name)
      gl.enableVertexAttribArray(l)
      gl.vertexAttribPointer(l, size, type, norm, 0, 0)
    }
    const { from, to } = this.st
    mk('aA', 3, gl.FLOAT, false, from.pos)
    mk('aB', 3, gl.FLOAT, false, to.pos)
    mk('nA', 3, gl.FLOAT, false, from.nrm)
    mk('nB', 3, gl.FLOAT, false, to.nrm)
    mk('cA', 4, gl.UNSIGNED_BYTE, true, from.col)
    mk('cB', 4, gl.UNSIGNED_BYTE, true, to.col)
    mk('aR', 4, gl.FLOAT, false, this.rand)
    this.up = [from, to]
  }
  private sync(gl: WebGL2RenderingContext, slot: 0 | 1, c: Cloud): void {
    if (this.up[slot] === c) return
    const set = (i: number, data: ArrayBufferView) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs[i]!)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    }
    set(slot === 0 ? 0 : 1, c.pos)
    set(slot === 0 ? 2 : 3, c.nrm)
    set(slot === 0 ? 4 : 5, c.col)
    this.up[slot] = c
  }
  paint(gl: WebGL2RenderingContext, info: PaintInfo): void {
    if (!this.prog) return
    const st = this.st
    st.time = info.time
    gl.useProgram(this.prog)
    gl.bindVertexArray(this.vao)
    this.sync(gl, 0, st.from)
    this.sync(gl, 1, st.to)
    const u = (n: string) => loc(gl, this.prog!, n)
    gl.uniform2f(u('uRes'), info.w, info.h)
    gl.uniform2f(u('uLayout'), this.canvas.offsetWidth, this.canvas.offsetHeight)
    gl.uniform1f(u('uMix'), st.mix)
    gl.uniform1f(u('uTime'), info.time)
    gl.uniform1f(u('uSize'), this.size)
    gl.uniform1f(u('uSpread'), this.spread)
    gl.uniform1f(u('uDepth'), this.depth)
    gl.uniform1f(u('uYawA'), yawAt(st.from.spin, info.time))
    gl.uniform1f(u('uYawB'), yawAt(st.to.spin, info.time))
    gl.uniform1f(u('uDir'), st.dir)
    gl.uniform1f(u('uSizeK'), st.sizeK)
    gl.uniform1f(u('uAlpha'), st.alpha)
    gl.uniform1f(u('uSlice'), this.slice)
    gl.uniform1f(u('uPlane'), this.plane)
    packPulse(this.pu, 0, st.from.pulse)
    packPulse(this.pu, 16, st.to.pulse)
    gl.uniform4fv(u('uPu[0]'), this.pu)
    const tr = st.trail.samples(clock.ms)
    gl.uniform1i(u('uPtrN'), tr.count)
    if (tr.count > 0) gl.uniform4fv(u('uPtr[0]'), tr.data.subarray(0, tr.count * 4))
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArrays(gl.POINTS, 0, this.draw)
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

interface Engine {
  key: string
  built: Map<string, { cloud: Cloud; text?: TextLayout; label?: string }>
  w: number
  h: number
  rand: Float32Array
  live: Live
  tween: gsap.core.Tween | null
  sharpen: { v: number }
  sharpTween: gsap.core.Tween | null
  alphaTween: gsap.core.Tween | null
  spread: number
  /** Direction of the flight in progress, for baking. */
  flightDir: 1 | -1
}

async function loadImages(shapes: Record<string, ParticleShape>): Promise<Map<string, HTMLImageElement>> {
  const out = new Map<string, HTMLImageElement>()
  await Promise.all(
    Object.values(shapes).map(async (s) => {
      if (!isPicture(s) || typeof s.image !== 'string' || out.has(s.image)) return
      const img = new Image()
      img.src = s.image
      await img.decode()
      out.set(s.image, img)
    }),
  )
  return out
}

export function Particles(props: ParticlesProps): ReactElement {
  const preview = usePreview()
  const { shapes, duration = 2, spread = 1, depth = 1, play = true, seed = 1, className, style } = props
  const count = Math.max(100, Math.min(MAX, Math.round(props.count ?? 24000)))
  const size = props.size ?? 3.6
  const colors = props.colors ?? ['var(--color-fg)', 'var(--color-accent)', 'var(--color-accent-2)']
  const keys = Object.keys(shapes)
  if (keys.length === 0) throw new Error('<Particles shapes> needs at least one entry, for example { intro: "scatter", done: { text: "Hi" } }')
  for (const k of keys) validateShape(shapes[k]!)
  const step = useStep()
  let current = keys[0]!
  for (const k of keys) if (step.reached(k)) current = k
  const ref = useRef<HTMLCanvasElement>(null)
  const eng = useRef<Engine | null>(null)
  const layer = useRef<HTMLDivElement>(null)
  const currentRef = useRef(current)
  currentRef.current = current
  const [ready, setReady] = useState(0)

  const sharpOf = (k: string) => {
    const s = shapes[k]!
    return isText(s) && s.sharp === true ? 1 : 0
  }
  const applySharp = (v: number) => {
    const e = eng.current
    if (!e) return
    e.live.alpha = 1 - v
    e.live.sizeK = 1 - 0.35 * v
    if (layer.current) layer.current.style.opacity = String(v)
  }

  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let dead = false
    let detach: (() => void) | null = null
    let stopPointer: (() => void) | null = null
    let ready_: () => void = () => {}
    trackAsset('particles', new Promise<void>((r) => (ready_ = r)))
    const start = async () => {
      const w = canvas.offsetWidth
      const h = canvas.offsetHeight
      const family = getComputedStyle(canvas).getPropertyValue('--font-display').trim() || 'sans-serif'
      const loads: Promise<unknown>[] = [document.fonts?.ready ?? Promise.resolve()]
      for (const s of Object.values(shapes)) if (isText(s)) loads.push(document.fonts?.load(`${s.weight ?? 800} 64px ${s.family ?? family}`, s.text) ?? Promise.resolve())
      await Promise.all(loads)
      const images = await loadImages(shapes)
      if (dead) return
      const software = isSoftwareGL()
      const n = count
      const env: BuildEnv = { w, h, count: n, seed, palette: colors.map((c) => cssColor(c, canvas)), family, el: canvas, images }
      const built = new Map<string, ReturnType<typeof buildCloud>>()
      for (const k of keys) built.set(k, buildCloud(shapes[k]!, env))
      const rng = random(`particles:${seed}`)
      const rand = new Float32Array(n * 4)
      for (let i = 0; i < rand.length; i++) rand[i] = rng()
      const first = built.get(currentRef.current)!.cloud
      const live: Live = { from: first, to: first, mix: 1, dir: 1, alpha: 1, sizeK: 1, time: 0, trail: new PointerTrail() }
      const e: Engine = { key: currentRef.current, built, w, h, rand, live, tween: null, sharpen: { v: sharpOf(currentRef.current) }, sharpTween: null, alphaTween: null, spread, flightDir: 1 }
      eng.current = e
      applySharp(e.sharpen.v)
      setReady((r) => r + 1)
      const draw = software ? Math.min(n, 5000) : n
      detach = attachSurface(canvas, new ParticlePainter(canvas, live, size, spread, depth, rand, draw, props.slice === 'front' ? 1 : props.slice === 'behind' ? -1 : 0, props.plane ?? 0), { seed, scale: software ? 0.5 : 1 })
      if (play && detach) stopPointer = live.trail.attach(canvas)
    }
    void start().finally(ready_)
    return () => {
      dead = true
      const e = eng.current
      e?.tween?.kill()
      e?.sharpTween?.kill()
      e?.alphaTween?.kill()
      stopPointer?.()
      detach?.()
      eng.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, size, seed, spread, depth, play, preview, props.slice, props.plane, keys.map((k) => k + shapeKey(shapes[k]!)).join('|'), colors.join('|')])

  // A new step: fly from where the dots are now to the new shape.
  useLayoutEffect(() => {
    const e = eng.current
    if (!e || e.key === current) return
    const reduced = prefersReducedMotion()
    e.tween?.kill()
    e.sharpTween?.kill()
    e.alphaTween?.kill()
    const l = e.live
    // Where every dot is right now (it may be mid-flight), so that the next move starts there.
    const here = l.mix >= 1 ? l.to : bakeFlight(l.from, l.to, l.mix, e.rand, { w: e.w, h: e.h, time: l.time, dir: e.flightDir, spread: e.spread })
    const target = e.built.get(current)!.cloud
    e.key = current
    e.flightDir = step.direction
    l.dir = step.direction
    const sharp = sharpOf(current)
    if (reduced) {
      // A short fade in place: the new picture appears where it belongs, never the same move played faster.
      l.from = l.to = target
      l.mix = 1
      const a = { v: 0 }
      e.sharpen.v = sharp
      e.alphaTween = gsap.to(a, { v: 1, duration: 0.15, ease: 'power1.out', onUpdate: () => { l.alpha = a.v * (1 - sharp); if (layer.current) layer.current.style.opacity = String(sharp * a.v) }, onComplete: () => applySharp(sharp) })
      return
    }
    l.from = here
    l.to = target
    l.mix = 0
    const m = { v: 0 }
    e.tween = gsap.to(m, { v: 1, duration, ease: 'none', onUpdate: () => (l.mix = m.v), onComplete: () => (l.mix = 1) })
    // The real, sharp text takes over near the end of the move (and lets go at its start).
    e.sharpTween = gsap.to(e.sharpen, {
      v: sharp,
      duration: sharp ? 0.8 : 0.35,
      delay: sharp ? duration * 0.85 : 0,
      ease: 'power1.inOut',
      onUpdate: () => applySharp(e.sharpen.v),
    })
  }, [current])

  if (preview) return <div className={className} style={{ ...FILL, ...style }} />
  const b = eng.current?.built.get(current)
  const t = b?.text
  const s = shapes[current]!
  const label = typeof s === 'object' && !isText(s) ? s.label : undefined
  void ready
  return (
    <div className={className} style={{ ...FILL, ...style }} role={label ? 'img' : undefined} aria-label={label}>
      <canvas ref={ref} style={FILL} aria-hidden="true" />
      {t && isText(s) && (
        <div
          ref={layer}
          style={{
            position: 'absolute',
            left: t.align === 'center' ? 0 : t.left,
            width: t.align === 'center' ? '100%' : undefined,
            top: t.baseline - ((t.step - (t.ascent + t.descent)) / 2 + t.ascent),
            textAlign: t.align === 'center' ? 'center' : 'left',
            font: t.font,
            lineHeight: `${t.step}px`,
            whiteSpace: 'pre',
            color: s.color ?? 'var(--color-fg)',
            opacity: eng.current?.sharpen.v ?? 0,
            pointerEvents: 'none',
          }}
        >
          {t.lines.join('\n')}
        </div>
      )}
    </div>
  )
}
