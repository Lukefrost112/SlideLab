import type { CSSProperties, ReactElement } from 'react'
import { ShaderFill } from './ShaderFill.tsx'
import type { Uniforms } from './ShaderFill.tsx'

// Ready-made surfaces: each is a ShaderFill with a shader worth looking at and a few props. They fill their parent;
// put them first in a positioned container and the slide's content after them.

interface Common {
  /** Seed for the pattern. Default 1. */
  seed?: number
  /** Share of real resolution to draw at (0.25 to 1). Lower it for heavy surfaces. Default 1. */
  scale?: number
  className?: string
  style?: CSSProperties
}

const mix = (a: string, b: string, pct: number) => `color-mix(in srgb, var(--color-${a}) ${100 - pct}%, var(--color-${b}))`

// ---- MeshGradient ----

export interface MeshGradientProps extends Common {
  /** Up to 5 CSS colours. Default: the theme, kept dark so text on it stays readable. */
  colors?: string[]
  /** How fast it drifts. Default 0.06. */
  speed?: number
  /** How much the blobs are bent by noise, 0 to 1. Default 0.5. */
  warp?: number
  /** Film grain laid over it, 0 to 0.2. Default 0.05. */
  grain?: number
}

const MESH = `
vec4 shade(vec2 uv, vec2 px) {
  float aspect = uRes.x / uRes.y;
  vec2 p = (uv - .5) * vec2(aspect, 1.);
  float t = uTime * uSpeed;
  vec2 w = vec2(fbm(p * 1.7 + vec2(t, 0.) + uSeed * 3.1), fbm(p * 1.7 + vec2(5.2, 1.3) - vec2(0., t) + uSeed * 3.1));
  p += (w - .5) * uWarp * 1.4;
  vec3 cs[5] = vec3[5](uC0, uC1, uC2, uC3, uC4);
  vec3 acc = vec3(0.); float sum = 0.;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 c = vec2(cos(t * (.7 + .23 * fi) + fi * 2.1 + uSeed), sin(t * (.6 + .19 * fi) + fi * 1.3 + uSeed * 1.7)) * vec2(.55 * aspect, .38);
    float d = length(p - c);
    float wgt = 1. / (d * d * d + .035);
    acc += toLinear(cs[i]) * wgt; sum += wgt;
  }
  vec3 col = toSrgb(acc / sum);
  float g = (hash12(px + floor(uTime * 8.) * 17.) - .5) * uGrain;
  col += g;
  float vig = smoothstep(1.25, .3, length((uv - .5) * vec2(1., .85)));
  col *= mix(.72, 1., vig);
  return vec4(col, 1.);
}`

export function MeshGradient(props: MeshGradientProps): ReactElement {
  const { colors, speed = 0.06, warp = 0.5, grain = 0.05, seed, scale, className, style } = props
  if (colors && (colors.length < 2 || colors.length > 5)) throw new Error('<MeshGradient colors> takes 2 to 5 colours')
  const base = colors ?? [mix('bg', 'accent', 2), mix('bg', 'accent', 38), mix('bg', 'accent-2', 16), mix('bg', 'surface', 100), mix('bg', 'accent', 14)]
  const u: Uniforms = { uSpeed: speed, uWarp: warp, uGrain: grain }
  for (let i = 0; i < 5; i++) u[`uC${i}`] = base[i % base.length]!
  return <ShaderFill shader={MESH} uniforms={u} seed={seed} scale={scale} className={className} style={style} />
}

// ---- Grain ----

export interface GrainProps extends Common {
  /** Strength, 0 to 0.4. Default 0.1. */
  amount?: number
  /** Grain size in pixels at the stage's 1920 width. Default 1.6. */
  size?: number
  /** Re-seed the grain 12 times a second, like film. Default true. */
  animated?: boolean
}

const GRAIN = `
vec4 shade(vec2 uv, vec2 px) {
  float f = uAnimated > .5 ? floor(uTime * 12.) : 0.;
  vec2 q = floor(px / (uSize * uRes.x / 1920.)) + f * 31.7 + uSeed * 7.;
  float n = hash12(q) + hash12(q + 17.3) - 1.;
  float a = abs(n) * uAmount * 2.;
  return vec4(vec3(n > 0. ? 1. : 0.), a);
}`

export function Grain(props: GrainProps): ReactElement {
  const { amount = 0.1, size = 1.6, animated = true, seed, scale, className, style } = props
  return (
    <ShaderFill
      shader={GRAIN}
      uniforms={{ uAmount: amount, uSize: size, uAnimated: animated ? 1 : 0 }}
      seed={seed}
      scale={scale}
      className={className}
      style={{ pointerEvents: 'none', ...style }}
    />
  )
}

// ---- Contours ----

export interface ContoursProps extends Common {
  /** Number of contour levels. Default 22. */
  lines?: number
  /** Feature size: bigger is more, smaller hills. Default 1.4. */
  zoom?: number
  /** Colour of the lines. Default: the muted text colour. */
  color?: string
  /** Colour of every fifth (index) line. Default: the accent. */
  majorColor?: string
  /** Drift speed. Default 0.02. */
  speed?: number
  /** Background it is drawn on. Default transparent, so it sits on the slide. */
  background?: string
}

const CONTOURS = `
vec4 shade(vec2 uv, vec2 px) {
  float aspect = uRes.x / uRes.y;
  vec2 p = (uv - .5) * vec2(aspect, 1.) * uZoom;
  float t = uTime * uSpeed;
  float h = fbm(p + vec2(t, t * .6) + uSeed * 5.) * .75 + .25 * fbm(p * 2.3 - vec2(t * .5, 0.) + 9.);
  float v = h * uLines;
  float px1 = max(uRes.x / 1920., .5);
  float wd = fwidth(v);
  float line = 1. - smoothstep(.0, 1., abs(fract(v - .5) - .5) / (wd * 1.15 * px1));
  float idx = floor(v + .5);
  float major = step(abs(mod(idx, 5.)), .5);
  float wd2 = 1. - smoothstep(.0, 1., abs(fract(v - .5) - .5) / (wd * 2.2 * px1));
  float a = mix(line * .55, wd2, major);
  vec3 col = mix(uLine, uMajor, major);
  float fade = smoothstep(.0, .25, uv.y) * smoothstep(1.02, .75, uv.y);
  vec3 base = uBackground;
  float hasBg = uHasBg;
  vec3 outc = mix(base, col, a);
  return vec4(hasBg > .5 ? outc : col, hasBg > .5 ? 1. : a * (.55 + .45 * fade));
}`

export function Contours(props: ContoursProps): ReactElement {
  const { lines = 22, zoom = 1.4, color = 'var(--color-muted)', majorColor = 'var(--color-accent)', speed = 0.02, background, seed, scale, className, style } = props
  return (
    <ShaderFill
      shader={CONTOURS}
      uniforms={{ uLines: lines, uZoom: zoom, uLine: color, uMajor: majorColor, uSpeed: speed, uBackground: background ?? 'var(--color-bg)', uHasBg: background ? 1 : 0 }}
      seed={seed}
      scale={scale}
      className={className}
      style={style}
    />
  )
}

// ---- HeatHaze ----

export interface HeatHazeProps extends Common {
  /** The glow colour. Default: the accent. */
  color?: string
  /** Strength of the glow and the shimmer, 0 to 1. Default 0.7. */
  intensity?: number
  /** Where the heat comes from. Default `bottom`. */
  from?: 'bottom' | 'top' | 'left' | 'right'
  speed?: number
}

const HAZE = `
vec4 shade(vec2 uv, vec2 px) {
  float aspect = uRes.x / uRes.y;
  vec2 q = uFrom < .5 ? uv : uFrom < 1.5 ? vec2(uv.x, 1. - uv.y) : uFrom < 2.5 ? uv.yx : vec2(uv.y, 1. - uv.x);
  q.x *= (uFrom < 1.5 ? aspect : 1.) * (uFrom > 1.5 ? 1. / aspect : 1.) ;
  float t = uTime * uSpeed;
  // The air above the heat source is pushed sideways by rising turbulence.
  float n = fbm(vec2(q.x * 3.2, q.y * 1.4 - t * 2.2) + uSeed * 4.);
  float n2 = fbm(vec2(q.x * 7., q.y * 3. - t * 3.4) + 11.);
  float y = q.y + (n - .5) * .22 * (.4 + q.y) + (n2 - .5) * .035;
  float glow = pow(clamp(1. - y * 1.05, 0., 1.), 2.1);
  float core = pow(clamp(1. - y * 2.1, 0., 1.), 2.4);
  float band = .5 + .5 * sin(y * 150. + n * 14. - t * 5.);
  float shimmer = band * smoothstep(.0, .5, y) * (1. - smoothstep(.5, .95, y)) * .05;
  vec3 hot = mixLin(uColor, uFg, .55);
  vec3 col = mixLin(uBg, uColor, glow * uIntensity) ;
  col = mixLin(col, hot, core * uIntensity * .7);
  col += shimmer * uColor * uIntensity;
  return vec4(col, 1.);
}`

export function HeatHaze(props: HeatHazeProps): ReactElement {
  const { color = 'var(--color-accent)', intensity = 0.7, from = 'bottom', speed = 0.25, seed, scale, className, style } = props
  const dir = { bottom: 0, top: 1, left: 2, right: 3 }[from]
  if (dir === undefined) throw new Error('<HeatHaze from> is one of bottom, top, left, right')
  return <ShaderFill shader={HAZE} uniforms={{ uColor: color, uIntensity: intensity, uFrom: dir, uSpeed: speed }} seed={seed} scale={scale} className={className} style={style} />
}
