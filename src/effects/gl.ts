import { clock } from '../core/clock.ts'

// The one WebGL helper behind every surface (ShaderFill, MeshGradient, Particles, ...).
//
// All surfaces share ONE WebGL context, drawn on a hidden canvas and copied into each surface's own 2D canvas.
// That keeps the page far below any browser's context limit however many surfaces slides use, frees the context when
// the last surface goes, and means that a slide leaving during a transition costs no extra context.
// Surfaces are drawn on the lab clock (clock.addRenderer), at the real on-screen resolution: layout size times the
// stage's CSS scale times the device pixel ratio, never read from the canvas's own (transformed) rectangle.

export const MAX_SURFACES = 16 // one shared context serves them all; this only warns about draw cost (slides in a transition count together)

export interface ThemeColors {
  bg: [number, number, number]
  surface: [number, number, number]
  fg: [number, number, number]
  muted: [number, number, number]
  accent: [number, number, number]
  accent2: [number, number, number]
}

export interface PaintInfo {
  w: number // pixels
  h: number
  /** Seconds since this surface appeared, on the lab clock. */
  time: number
  colors: ThemeColors
  seed: number
}

/** What a surface draws. The context is the shared one; leave its state as you found it (or set what you need each time). */
export interface Painter {
  init(gl: WebGL2RenderingContext): void
  paint(gl: WebGL2RenderingContext, info: PaintInfo): void
  dispose(gl: WebGL2RenderingContext): void
}

interface Surface {
  canvas: HTMLCanvasElement
  ctx2d: CanvasRenderingContext2D
  painter: Painter
  t0: number
  seed: number
  scale: number
  w: number
  h: number
  colors: ThemeColors
  ready: boolean
}

const surfaces = new Set<Surface>()
let shared: { canvas: HTMLCanvasElement; gl: WebGL2RenderingContext } | null = null
let off: (() => void) | null = null
let created = 0
let lost = false

export function glStats(): { surfaces: number; contexts: number; created: number } {
  return { surfaces: surfaces.size, contexts: shared ? 1 : 0, created }
}
declare global {
  interface Window { __labGL?: typeof glStats }
}
if (typeof window !== 'undefined') window.__labGL = glStats

function ensureContext(): WebGL2RenderingContext | null {
  if (shared && !lost) return shared.gl
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  if (!gl) return null
  created++
  lost = false
  // The events arrive late, also for a context we already let go of: only the current one counts.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    if (shared?.canvas === canvas) lost = true
  })
  canvas.addEventListener('webglcontextrestored', () => {
    if (shared?.canvas !== canvas) return
    lost = false
    for (const s of surfaces) {
      s.painter.init(gl)
      s.ready = true
    }
    drawAll(clock.ms)
  })
  shared = { canvas, gl }
  return gl
}

let software: boolean | null = null
/** True when WebGL runs in software (no GPU): heavy effects should draw fewer things. Cached; asks the shared context. */
export function isSoftwareGL(): boolean {
  if (software !== null) return software
  const gl = ensureContext()
  if (!gl) return false
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  software = /swiftshader|llvmpipe|software|softpipe/i.test(name)
  return software
}

function releaseContextIfIdle(): void {
  if (surfaces.size > 0 || !shared) return
  shared.gl.getExtension('WEBGL_lose_context')?.loseContext()
  shared.canvas.width = shared.canvas.height = 0
  shared = null
  off?.()
  off = null
}

// ---- sizing ----

function stageScale(el: Element): number {
  const stage = el.closest<HTMLElement>('.stage')
  if (!stage || stage.offsetWidth === 0) return 1
  return stage.getBoundingClientRect().width / stage.offsetWidth
}

function pixelSize(s: Surface): { w: number; h: number } {
  const k = stageScale(s.canvas) * (window.devicePixelRatio || 1) * s.scale
  const cap = 4096
  return { w: Math.max(1, Math.min(cap, Math.round(s.canvas.offsetWidth * k))), h: Math.max(1, Math.min(cap, Math.round(s.canvas.offsetHeight * k))) }
}

const parse = (v: string): [number, number, number] => {
  const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(v)
  if (m) return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255]
  const c = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(v) // how Chromium writes a computed color-mix()
  return c ? [Number(c[1]), Number(c[2]), Number(c[3])] : [0, 0, 0]
}

/** Any CSS colour (hex, rgb, a var(), a name) as 0..1 sRGB. `el` supplies the custom properties. */
export function cssColor(value: string, el: HTMLElement): [number, number, number] {
  const probe = document.createElement('span')
  probe.style.color = value
  el.append(probe)
  const c = getComputedStyle(probe).color
  probe.remove()
  return parse(c)
}

function themeOf(el: HTMLElement): ThemeColors {
  const c = (name: string, fallback: string) => cssColor(`var(--color-${name}, ${fallback})`, el)
  return { bg: c('bg', '#111'), surface: c('surface', '#222'), fg: c('fg', '#eee'), muted: c('muted', '#999'), accent: c('accent', '#f60'), accent2: c('accent-2', '#fc6') }
}

// ---- the draw loop ----

function drawOne(s: Surface, ms: number): void {
  if (!shared || lost) return
  const { gl, canvas } = shared
  const size = pixelSize(s)
  if (size.w !== s.w || size.h !== s.h) {
    s.w = s.canvas.width = size.w
    s.h = s.canvas.height = size.h
  }
  if (canvas.width < s.w || canvas.height < s.h) {
    // Only ever grows while surfaces live, so that surfaces of different sizes do not make it reallocate every frame.
    canvas.width = Math.max(canvas.width, s.w)
    canvas.height = Math.max(canvas.height, s.h)
  }
  if (!s.ready) {
    s.painter.init(gl)
    s.ready = true
  }
  gl.viewport(0, 0, s.w, s.h)
  gl.disable(gl.SCISSOR_TEST)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  s.painter.paint(gl, { w: s.w, h: s.h, time: Math.max(0, (ms - s.t0) / 1000), colors: s.colors, seed: s.seed })
  s.ctx2d.clearRect(0, 0, s.w, s.h)
  // GL rows start at the bottom of the drawing buffer, so the viewport is the bottom-left part of the canvas.
  s.ctx2d.drawImage(canvas, 0, canvas.height - s.h, s.w, s.h, 0, 0, s.w, s.h)
}

function drawAll(ms: number): void {
  for (const s of surfaces) drawOne(s, ms)
}

export interface SurfaceOptions {
  /** Share of the real resolution to draw at. Default 1 (full). */
  scale?: number
  seed?: number
}

/** Draw `painter` into `canvas` on the lab clock until the returned function is called. Returns null without WebGL 2. */
export function attachSurface(canvas: HTMLCanvasElement, painter: Painter, opts: SurfaceOptions = {}): (() => void) | null {
  const gl = ensureContext()
  const ctx2d = canvas.getContext('2d')
  if (!gl || !ctx2d) return null
  const s: Surface = {
    canvas, ctx2d, painter, t0: clock.ms, seed: opts.seed ?? 1, scale: opts.scale ?? 1, w: 0, h: 0,
    colors: themeOf(canvas), ready: false,
  }
  if (surfaces.size >= MAX_SURFACES) console.warn(`More than ${MAX_SURFACES} WebGL surfaces are alive at once; each one costs draw time on every frame.`)
  surfaces.add(s)
  off ??= clock.addRenderer({ draw: drawAll })
  const redraw = () => {
    s.colors = themeOf(canvas)
    drawOne(s, clock.ms)
  }
  const ro = new ResizeObserver(() => drawOne(s, clock.ms))
  ro.observe(canvas)
  addEventListener('resize', redraw)
  drawOne(s, clock.ms)
  return () => {
    ro.disconnect()
    removeEventListener('resize', redraw)
    surfaces.delete(s)
    if (shared && !lost) painter.dispose(shared.gl)
    releaseContextIfIdle()
  }
}

// ---- small WebGL helpers ----

export function compile(gl: WebGL2RenderingContext, vs: string, fs: string, lineOffset = 0): WebGLProgram {
  const make = (type: number, src: string) => {
    const sh = gl.createShader(type)!
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = (gl.getShaderInfoLog(sh) ?? '').replace(/ERROR: 0:(\d+)/g, (_, n: string) => `line ${Number(n) - lineOffset}`)
      gl.deleteShader(sh)
      throw new Error(`Shader did not compile:\n${log}`)
    }
    return sh
  }
  const v = make(gl.VERTEX_SHADER, vs)
  const f = make(gl.FRAGMENT_SHADER, fs)
  const p = gl.createProgram()!
  gl.attachShader(p, v)
  gl.attachShader(p, f)
  gl.linkProgram(p)
  gl.deleteShader(v)
  gl.deleteShader(f)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Shader did not link: ${gl.getProgramInfoLog(p)}`)
  return p
}

export const FULLSCREEN_VS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`

/** Shared GLSL for every fragment shader: noise that does not depend on the GPU's sine, fbm, a little colour maths. */
export const PRELUDE = `#version 300 es
precision highp float;
precision highp int;
uniform float uTime;
uniform vec2 uRes;
uniform float uSeed;
uniform vec3 uBg, uSurface, uFg, uMuted, uAccent, uAccent2;
out vec4 outColor;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toSrgb(vec3 c) { return pow(max(c, 0.), vec3(1. / 2.2)); }
vec3 mixLin(vec3 a, vec3 b, float t) { return toSrgb(mix(toLinear(a), toLinear(b), t)); }
`

/** The tail of every fragment shader: calls the user's shade(), dithers by about one 8-bit step so dark gradients do not band. */
export const MAIN = `
void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  vec4 c = shade(uv, px);
  float d = (hash12(px + 3.7) + hash12(px + 91.3) - 1.) / 255.;
  c.rgb = clamp(c.rgb + d, 0., 1.);
  outColor = vec4(c.rgb * c.a, c.a);
}
`

const locations = new WeakMap<WebGLProgram, Map<string, WebGLUniformLocation | null>>()

/** getUniformLocation with a cache: it is a string lookup and runs for every uniform of every surface on every frame. */
export function loc(gl: WebGL2RenderingContext, prog: WebGLProgram, name: string): WebGLUniformLocation | null {
  let m = locations.get(prog)
  if (!m) locations.set(prog, (m = new Map()))
  if (!m.has(name)) m.set(name, gl.getUniformLocation(prog, name))
  return m.get(name)!
}

export function themeUniforms(gl: WebGL2RenderingContext, prog: WebGLProgram, info: PaintInfo): void {
  const set3 = (n: string, v: number[]) => gl.uniform3f(loc(gl, prog, n), v[0]!, v[1]!, v[2]!)
  gl.uniform1f(loc(gl, prog, 'uTime'), info.time)
  gl.uniform2f(loc(gl, prog, 'uRes'), info.w, info.h)
  gl.uniform1f(loc(gl, prog, 'uSeed'), info.seed)
  set3('uBg', info.colors.bg)
  set3('uSurface', info.colors.surface)
  set3('uFg', info.colors.fg)
  set3('uMuted', info.colors.muted)
  set3('uAccent', info.colors.accent)
  set3('uAccent2', info.colors.accent2)
}
