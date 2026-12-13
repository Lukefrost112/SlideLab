import type { CSSProperties, ReactElement } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { clock } from '../../core/clock.ts'
import { trackAsset } from '../../core/assets.ts'
import { usePreview } from '../../core/preview.ts'
import { random } from '../../core/random.ts'
import { useStep, useStepValue } from '../../core/steps.ts'
import type { MotionRef } from '../../core/steps.ts'
import { FULLSCREEN_VS, attachSurface, compile, cssColor, isSoftwareGL, loc } from '../gl.ts'
import type { Painter, PaintInfo } from '../gl.ts'
import { prefersReducedMotion } from '../layerContext.ts'
import { FALL, puddle, releaseAt, releasedShare } from './meltMath.ts'
import { PointerTrail, TRAIL } from './pointer.ts'
import { inkPixels, sampleInk } from './sample.ts'
import { layoutText } from './shapes.ts'
import type { TextLayout, TextShape } from './shapes.ts'

// Text goes from solid to liquid and back, by a step value. The top lets go first, in ragged streaks; what lets go becomes
// round drops that stretch, break off and fall into a puddle that rises and settles. Nothing is simulated: every pixel is a
// function of the melt amount m (0 solid, 1 a settled puddle) and the lab clock, so it seeks, reverses and can be interrupted.
//
// How it is drawn, in three passes into one float texture: (1) the solid part of the word and the puddle as a density field,
// (2) a few thousand soft blobs added to it (the pieces that have let go), (3) the surface where the field crosses a threshold,
// lit like a liquid. Where blobs come close the field joins them: that is the surface tension.

export interface MeltProps {
  /** The text to melt. Several lines with \n. */
  text: string
  /** Melt amount by step id: 0 is solid, 1 a settled puddle, in between it is running. A step you leave out keeps the one before. */
  values: Record<string, number>
  /** Font size in px at 1920 wide. Default 420. */
  size?: number
  weight?: number
  family?: string
  lineHeight?: number
  /** Centre of the text, as shares of the surface. Default [0.5, 0.36]. */
  at?: [number, number]
  /** Where the puddle sits, as a share of the surface height. Default 0.88. */
  floor?: number
  /** Seconds a full melt takes. Default 4.5. */
  duration?: number
  /** Number of blobs: more is smoother. Default 6000, about 1500 without a GPU. */
  blobs?: number
  /** Size of the drops in px at 1920 wide. Default 12. */
  drop?: number
  /** CSS colours: the solid, the liquid and the heat that runs along the front. */
  colors?: { solid?: string; liquid?: string; heat?: string }
  /** Let the pointer disturb the puddle while presenting. Default true. */
  play?: boolean
  seed?: number
  className?: string
  style?: CSSProperties
}

const NPTR = TRAIL
const MASK_SCALE = 1.5

const NOISE = `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm4(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
uniform float uTop, uBot, uSeed, uM, uFloor, uPoolCx, uPoolHW, uPoolH;
const float FALL = ${FALL.toFixed(3)};
float rOf(vec2 p) {
  float ty = clamp((p.y - uTop) / max(1., uBot - uTop), 0., 1.);
  float n = fbm4(vec2(p.x * .021 + uSeed * 7.3, p.y * .006));
  return clamp((ty * .55 + n * .55 - .05) / .9, 0., 1.);
}
float domeAt(float x) { float u = (x - uPoolCx) / max(uPoolHW, 1.); return uPoolH * pow(max(1. - u * u, 0.), .6); }
`

// pass 1: the solid and the puddle, into the field
const FS_BASE = `#version 300 es
precision highp float;
uniform vec2 uRes, uLayout; uniform sampler2D uMask; uniform float uTime, uWave; uniform int uPtrN; uniform vec4 uPtr[${NPTR}];
out vec4 o;
${NOISE}
void main() {
  vec2 lp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes * uLayout;
  float S = texture(uMask, lp / uLayout).a;
  float k = uM * (1. + FALL) - rOf(lp);
  float solid = S * (1. - smoothstep(-.012, .012, k));
  // the heat is a thin glowing rim along the front, strongest inside the letter and fading out towards its outline, so it never ends in a hard cut
  float rr = max(6., (uBot - uTop) * .05);
  float Sa = S;
  for (int i = 0; i < 8; i++) { float a = float(i) * .7854; Sa += texture(uMask, (lp + vec2(cos(a), sin(a)) * rr) / uLayout).a; }
  Sa /= 9.;
  float heat = smoothstep(-.13, 0., k) * smoothstep(.5, .98, Sa) * (.7 + .6 * vnoise(lp * .03 + uSeed));
  float y0 = uFloor - domeAt(lp.x);
  float wob = sin(lp.x * .021 + uTime * 1.7) * .55 + sin(lp.x * .047 - uTime * 2.3) * .3;
  float rip = 0.;
  for (int i = 0; i < ${NPTR}; i++) {
    if (i >= uPtrN) break;
    vec4 s = uPtr[i];
    float d = abs(lp.x - s.x);
    rip += s.w * 9. * exp(-s.z * 1.5) * sin(d * .05 - s.z * 9.) * exp(-d * .007) * (1. - exp(-s.z * 20.)) * smoothstep(260., 60., abs(s.y - y0));
  }
  float ys = y0 - wob * uWave - rip;
  float pool = (1. - exp(-max(lp.y - ys, 0.) / 10.)) * 1.7 * (1. - smoothstep(0., 4., lp.y - uFloor)) * smoothstep(0., 4., uPoolH);
  o = vec4(solid + pool, solid * heat + pool * .08, pool, 1.);
}`

// pass 2: the pieces that have let go, as soft blobs
const VS_BLOB = `#version 300 es
in vec2 aP; in vec4 aR;
uniform vec2 uRes, uLayout; uniform float uR;
out float vW; out float vHeat; out float vLiq; out float vStr;
${NOISE}
void main() {
  float rel = rOf(aP);
  float k = (uM * (1. + FALL) - rel) / FALL;
  if (k <= 0.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vW = 0.; vHeat = 0.; vLiq = 0.; vStr = 1.; return; }
  float f = clamp(k, 0., 1.);
  float fall = pow(f, 2.2);
  float landX = uPoolCx + (aP.x - uPoolCx) * (.55 + .4 * aR.x) + (aR.y - .5) * 30.;
  float landY = uFloor - domeAt(landX) * .85;
  vec2 p = vec2(mix(aP.x, landX, fall * .85 + .15 * f), mix(aP.y, landY, fall));
  p.x += sin(f * 6.2831 * (1. + aR.z) + aR.w * 6.) * 3. * sin(3.14159 * f);
  float str = 1. + 3.2 * sin(3.14159 * pow(f, .7)) * (.5 + .5 * aR.y);
  vStr = str;
  p.y += uR * (str - 1.) * .8; // stretches downwards: the top stays where it let go
  float r = uR * (.75 + .5 * aR.w) * (1. - .45 * smoothstep(.85, 1., f)) * (1. + .5 * sin(3.14159 * f) * aR.y);
  vW = smoothstep(0., .1, k) * (1. - smoothstep(.9, 1., f));
  vHeat = exp(-k * 4.);
  vLiq = 1.;
  vec2 c = (p / uLayout) * 2. - 1.;
  gl_Position = vec4(c.x, -c.y, 0., 1.);
  gl_PointSize = 2.2 * r * max(1., str) * (uRes.x / uLayout.x);
}`
const FS_BLOB = `#version 300 es
precision highp float;
in float vW; in float vHeat; in float vLiq; in float vStr;
out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  q.x *= max(1., vStr);
  float d2 = dot(q, q);
  if (d2 >= 1.) discard;
  float w = (1. - d2); w *= w * vW;
  o = vec4(w, w * vHeat, w * vLiq, 0.);
}`

// pass 3: the surface, lit
const FS_SHADE = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform sampler2D uField; uniform vec3 uSolid, uLiquid, uHeatC, uFg; uniform float uFade, uScale; uniform vec4 uPool;
out vec4 outColor;
float hg(float F) { return 1. - exp(-F * 1.7); }
float at(ivec2 p) { return hg(texelFetch(uField, clamp(p, ivec2(0), ivec2(uRes) - 1), 0).r * uScale); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 f = texelFetch(uField, p, 0);
  float F = f.r * uScale;
  float w = fwidth(F) * .75 + .015;
  float a = smoothstep(.5 - w, .5 + w, F);
  if (a <= 0.) { outColor = vec4(0.); return; }
  float s = 3.;
  float hx = at(p + ivec2(2, 0)) - at(p - ivec2(2, 0));
  float hy = at(p + ivec2(0, 2)) - at(p - ivec2(0, 2));
  vec3 n = normalize(vec3(-hx * 7., -hy * 7., 1.));
  vec3 L = normalize(vec3(-.5, .6, .65));
  float liq = clamp(f.b / max(f.r, 1e-3), 0., 1.);
  float heat = clamp(f.g / max(f.r, 1e-3), 0., 1.);
  float edge = pow(1. - n.z, 1.6);
  vec3 solid = uSolid * (.86 + .14 * dot(n, L)) + uFg * edge * .35;
  float rf = max(dot(reflect(-L, n), vec3(0., 0., 1.)), 0.);
  float spec = pow(rf, 70.) + .35 * pow(rf, 14.);
  float fres = pow(1. - n.z, 2.);
  // water in the same light: deep body, the bright sky mirrored where the surface tips away, a soft glint where the light hits
  vec3 deep = uLiquid * .28;
  vec3 sky = uLiquid * .9 + uFg * .35;
  float depth = clamp((F - .5) * .5, 0., 1.);
  vec3 liquid = mix(deep, uLiquid * 1.05, smoothstep(-.7, .9, n.y) * (1. - .45 * depth)) + sky * fres * .55 + vec3(spec) * .9;
  // the puddle is water: deeper towards the floor, brighter at the top, with a soft mirrored glint of the light
  float py = uRes.y - gl_FragCoord.y;
  float inPool = step(uPool.x - uPool.y * 1.15 - 4., py) * step(abs(gl_FragCoord.x - uPool.w), uPool.z * 1.06 + 4.) * step(.5, liq);
  float tt = clamp((uPool.x - py) / max(uPool.y, 1.), 0., 1.);
  float gx = (gl_FragCoord.x - (uPool.w - uPool.z * .3)) / max(uPool.z * .26, 1.);
  float gy = (tt - .66) / .18;
  liquid *= mix(1., mix(.62, 1.12, tt), inPool);
  liquid += vec3(.9, .97, 1.) * exp(-gx * gx - gy * gy) * .32 * inPool;
  vec3 c = mix(solid, liquid, liq);
  c = mix(c, uHeatC, heat * (1. - liq * .55) * .9);
  c += uHeatC * heat * .18;
  float al = a * uFade;
  outColor = vec4(c * al, al);
}`

interface Frame {
  m: MotionRef<number>
  fade: { v: number }
  trail: PointerTrail
}

class MeltPainter implements Painter {
  private pBase: WebGLProgram | null = null
  private pBlob: WebGLProgram | null = null
  private pShade: WebGLProgram | null = null
  private vaoFull: WebGLVertexArrayObject | null = null
  private vaoBlob: WebGLVertexArrayObject | null = null
  private bufs: WebGLBuffer[] = []
  private mask: WebGLTexture | null = null
  private field: WebGLTexture | null = null
  private fbo: WebGLFramebuffer | null = null
  private fw = 0
  private fh = 0
  private scale = 1
  private canvas: HTMLCanvasElement
  private maskCanvas: HTMLCanvasElement
  private fr: Frame
  private n: number
  private blobs: Float32Array
  private rand: Float32Array
  private sorted: Float32Array
  private geom: { top: number; bottom: number; area: number; width: number; cx: number }
  private floorShare: number
  private drop: number
  private seed: number
  private cols: { solid: [number, number, number]; liquid: [number, number, number]; heat: [number, number, number]; fg: [number, number, number] }
  constructor(canvas: HTMLCanvasElement, fr: Frame, maskCanvas: HTMLCanvasElement, blobs: Float32Array, rand: Float32Array, sorted: Float32Array, geom: { top: number; bottom: number; area: number; width: number; cx: number }, floor: number, drop: number, seed: number, cols: MeltPainter['cols']) {
    this.canvas = canvas
    this.fr = fr
    this.maskCanvas = maskCanvas
    this.blobs = blobs
    this.rand = rand
    this.sorted = sorted
    this.n = blobs.length / 2
    this.geom = geom
    this.floorShare = floor
    this.drop = drop
    this.seed = seed
    this.cols = cols
  }
  init(gl: WebGL2RenderingContext): void {
    this.pBase = compile(gl, FULLSCREEN_VS, FS_BASE)
    this.pBlob = compile(gl, VS_BLOB, FS_BLOB)
    this.pShade = compile(gl, FULLSCREEN_VS, FS_SHADE)
    this.vaoFull = gl.createVertexArray()
    this.vaoBlob = gl.createVertexArray()
    gl.bindVertexArray(this.vaoBlob)
    const attr = (name: string, size: number, data: Float32Array) => {
      const b = gl.createBuffer()!
      this.bufs.push(b)
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
      const l = gl.getAttribLocation(this.pBlob!, name)
      gl.enableVertexAttribArray(l)
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0)
    }
    attr('aP', 2, this.blobs)
    attr('aR', 4, this.rand)
    gl.bindVertexArray(null)
    this.mask = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.mask)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.maskCanvas)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.fw = this.fh = 0
  }
  private ensureField(gl: WebGL2RenderingContext, w: number, h: number): void {
    if (this.fbo && this.fw === w && this.fh === h) return
    if (this.field) gl.deleteTexture(this.field)
    if (this.fbo) gl.deleteFramebuffer(this.fbo)
    this.field = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.field)
    const half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float')
    if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    this.scale = half ? 1 : 0.5 // without float targets the field is stored at half strength so that overlaps do not clip
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    this.fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.field, 0)
    this.fw = w
    this.fh = h
  }
  paint(gl: WebGL2RenderingContext, info: PaintInfo): void {
    if (!this.pBase || !this.pBlob || !this.pShade) return
    const lw = this.canvas.offsetWidth, lh = this.canvas.offsetHeight
    this.ensureField(gl, info.w, info.h)
    const m = this.fr.m.current
    const share = releasedShare(this.sorted, m * (1 + FALL) - FALL) // only what has landed is in the puddle
    const floor = this.floorShare * lh
    const pd = puddle(share, this.geom.area, this.geom.width)
    // calmer as the last drops land: waves are strongest while pieces are still falling
    const wave = 1 + 5 * Math.sin(Math.PI * Math.min(1, Math.max(0, share))) ** 2 * (share < 0.999 ? 1 : 0)
    const tr = this.fr.trail.samples(clock.ms)
    const common = (p: WebGLProgram) => {
      const u = (n: string) => loc(gl, p, n)
      gl.uniform2f(u('uRes'), info.w, info.h)
      gl.uniform2f(u('uLayout'), lw, lh)
      gl.uniform1f(u('uTop'), this.geom.top)
      gl.uniform1f(u('uBot'), this.geom.bottom)
      gl.uniform1f(u('uSeed'), this.seed)
      gl.uniform1f(u('uM'), m)
      gl.uniform1f(u('uFloor'), floor)
      gl.uniform1f(u('uPoolCx'), this.geom.cx)
      gl.uniform1f(u('uPoolHW'), pd.halfWidth)
      gl.uniform1f(u('uPoolH'), pd.height)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.viewport(0, 0, info.w, info.h)
    gl.disable(gl.BLEND)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    // 1. solid and puddle
    gl.useProgram(this.pBase)
    common(this.pBase)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.mask)
    gl.uniform1i(loc(gl, this.pBase, 'uMask'), 0)
    gl.uniform1f(loc(gl, this.pBase, 'uTime'), info.time)
    gl.uniform1f(loc(gl, this.pBase, 'uWave'), wave * this.scale)
    gl.uniform1i(loc(gl, this.pBase, 'uPtrN'), tr.count)
    if (tr.count > 0) gl.uniform4fv(loc(gl, this.pBase, 'uPtr[0]'), tr.data.subarray(0, tr.count * 4))
    gl.bindVertexArray(this.vaoFull)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    // 2. the blobs, added
    gl.useProgram(this.pBlob)
    common(this.pBlob)
    gl.uniform1f(loc(gl, this.pBlob, 'uR'), this.drop)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.bindVertexArray(this.vaoBlob)
    gl.drawArrays(gl.POINTS, 0, this.n)
    gl.disable(gl.BLEND)
    // 3. the surface, lit, onto the shared canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, info.w, info.h)
    gl.useProgram(this.pShade)
    gl.bindTexture(gl.TEXTURE_2D, this.field)
    const u = (n: string) => loc(gl, this.pShade!, n)
    gl.uniform1i(u('uField'), 0)
    gl.uniform2f(u('uRes'), info.w, info.h)
    gl.uniform1f(u('uFade'), this.fr.fade.v)
    gl.uniform1f(u('uScale'), 1 / this.scale)
    const c = this.cols
    gl.uniform3f(u('uSolid'), ...c.solid)
    gl.uniform3f(u('uLiquid'), ...c.liquid)
    gl.uniform3f(u('uHeatC'), ...c.heat)
    gl.uniform3f(u('uFg'), ...c.fg)
    const dk = info.h / lh
    gl.uniform4f(u('uPool'), floor * dk, pd.height * dk, pd.halfWidth * dk, this.geom.cx * dk)
    gl.bindVertexArray(this.vaoFull)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
  }
  dispose(gl: WebGL2RenderingContext): void {
    for (const b of this.bufs) gl.deleteBuffer(b)
    this.bufs = []
    for (const p of [this.pBase, this.pBlob, this.pShade]) if (p) gl.deleteProgram(p)
    for (const t of [this.mask, this.field]) if (t) gl.deleteTexture(t)
    if (this.fbo) gl.deleteFramebuffer(this.fbo)
    if (this.vaoFull) gl.deleteVertexArray(this.vaoFull)
    if (this.vaoBlob) gl.deleteVertexArray(this.vaoBlob)
    this.pBase = this.pBlob = this.pShade = null
    this.mask = this.field = this.fbo = null
  }
}

const FILL: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }

export function Melt(props: MeltProps): ReactElement {
  const preview = usePreview()
  const { text, values, size = 420, weight = 800, family, lineHeight = 1, at = [0.5, 0.36], floor = 0.88, duration = 4.5, drop = 12, play = true, seed = 1, className, style } = props
  if (typeof text !== 'string' || text.length === 0) throw new Error('<Melt text> needs a non-empty string')
  if (!values || Object.keys(values).length === 0) throw new Error('<Melt values> needs a melt amount by step, for example { solid: 0, melting: 0.5, liquid: 1 }')
  for (const [k, v] of Object.entries(values)) if (typeof v !== 'number' || v < 0 || v > 1) throw new Error(`<Melt values> step "${k}" must be a number from 0 (solid) to 1 (puddle), got ${String(v)}`)
  const reduced = prefersReducedMotion()
  const m = useStepValue(values, { duration: reduced ? 0.0001 : duration, ease: 'power1.out' })
  const ref = useRef<HTMLCanvasElement>(null)
  const frame = useRef<Frame | null>(null)
  const [layout, setLayout] = useState<TextLayout | null>(null)
  const shape: TextShape = { text, size, weight, family, lineHeight, at }
  const blobsN = props.blobs ?? 6000
  const palette = props.colors ?? {}

  // reduced motion: a short fade in place when the step changes (the amount itself jumps)
  const stepIndex = useStep().index
  const firstStep = useRef(true)
  useLayoutEffect(() => {
    if (firstStep.current) { firstStep.current = false; return }
    const fr = frame.current
    if (!fr || !prefersReducedMotion()) return
    fr.fade.v = 0
    gsap.to(fr.fade, { v: 1, duration: 0.15, ease: 'power1.out' })
  }, [stepIndex])

  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let dead = false
    let detach: (() => void) | null = null
    let stop: (() => void) | null = null
    let done: () => void = () => {}
    trackAsset('melt', new Promise<void>((r) => (done = r)))
    const start = async () => {
      const lw = canvas.offsetWidth, lh = canvas.offsetHeight
      const fam = family ?? (getComputedStyle(canvas).getPropertyValue('--font-display').trim() || 'sans-serif')
      await Promise.all([document.fonts?.ready, document.fonts?.load(`${weight} 64px ${fam}`, text)].filter(Boolean))
      if (dead) return
      // the word, drawn once: the mask the shader reads, and the ink the blobs are cut from
      const mc = document.createElement('canvas')
      mc.width = Math.round(lw * MASK_SCALE)
      mc.height = Math.round(lh * MASK_SCALE)
      const g = mc.getContext('2d', { willReadFrequently: true })!
      g.scale(MASK_SCALE, MASK_SCALE)
      const t = layoutText(g, shape, lw, lh, fam)
      g.font = t.font
      g.fillStyle = '#fff'
      g.textAlign = t.align === 'center' ? 'center' : 'left'
      g.textBaseline = 'alphabetic'
      t.lines.forEach((l, i) => g.fillText(l, t.align === 'center' ? t.cx : t.left, t.baseline + i * t.step))
      const px = g.getImageData(0, 0, mc.width, mc.height).data
      const ink = inkPixels(px, mc.width, mc.height)
      let top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity
      for (let i = 0; i < ink.length; i += 2) {
        const x = ink[i]! / MASK_SCALE, y = ink[i + 1]! / MASK_SCALE
        top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x)
      }
      const area = ink.length / 2 / (MASK_SCALE * MASK_SCALE)
      const software = isSoftwareGL()
      const n = software ? Math.min(blobsN, 1500) : blobsN
      const rng = random(`melt:${seed}:${text}`)
      const xy = sampleInk(ink, n, rng)
      const blobs = new Float32Array(n * 2)
      const rs: number[] = []
      for (let i = 0; i < n; i++) {
        blobs[i * 2] = xy[i * 2]! / MASK_SCALE
        blobs[i * 2 + 1] = xy[i * 2 + 1]! / MASK_SCALE
        rs.push(releaseAt(blobs[i * 2]!, blobs[i * 2 + 1]!, top, bottom, seed))
      }
      rs.sort((a, b) => a - b)
      const rand = new Float32Array(n * 4)
      for (let i = 0; i < rand.length; i++) rand[i] = rng()
      // a slightly soft mask: the shader finds the edge where it crosses one half
      const soft = document.createElement('canvas')
      soft.width = mc.width
      soft.height = mc.height
      const sg = soft.getContext('2d')!
      sg.filter = `blur(${1.1 * MASK_SCALE}px)`
      sg.drawImage(mc, 0, 0)
      const fr: Frame = { m, fade: { v: 1 }, trail: new PointerTrail() }
      frame.current = fr
      const css = (c: string | undefined, d: string) => cssColor(c ?? d, canvas)
      const cols = { solid: css(palette.solid, 'var(--color-fg)'), liquid: css(palette.liquid, 'var(--color-accent-2)'), heat: css(palette.heat, 'var(--color-accent)'), fg: css('var(--color-fg)', '#fff') }
      setLayout(t)
      const painter = new MeltPainter(canvas, fr, soft, blobs, rand, Float32Array.from(rs), { top, bottom, area, width: right - left, cx: (left + right) / 2 }, floor, drop, seed, cols)
      detach = attachSurface(canvas, painter, { seed, scale: software ? 0.5 : 1 })
      if (play && detach) stop = fr.trail.attach(canvas)
    }
    void start().finally(done)
    return () => {
      dead = true
      stop?.()
      detach?.()
      frame.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, size, weight, family, lineHeight, at.join(), floor, drop, blobsN, seed, play, preview, JSON.stringify(palette)])

  if (preview) return <div className={className} style={{ ...FILL, ...style }} />
  return (
    <div className={className} style={{ ...FILL, ...style }}>
      <canvas ref={ref} style={FILL} aria-hidden="true" />
      {layout && (
        <div
          data-lab-allow="contrast"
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
