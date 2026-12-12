import { random } from '../../core/random.ts'
import { cssColor } from '../gl.ts'
import { NO_SPIN, fitModel, formulaPoints, inkPixels, samplePicture, sampleInk } from './sample.ts'
import type { Cloud, PulseData, Spin } from './sample.ts'

// Turns a shape description into a Cloud of dots. DOM only for the 2D canvas used to draw text, paths, pictures and charts.

export interface TextShape {
  text: string
  /** Font size in px at 1920 wide. Shrinks to fit. Default 300. */
  size?: number
  weight?: number
  /** CSS font family. Default: the theme's display font. */
  family?: string
  /** Line height as a multiple of the size. Default 1. */
  lineHeight?: number
  /** Centre of the text block, as shares of the surface (0..1). Default [0.5, 0.5]. */
  at?: [number, number]
  align?: 'center' | 'left'
  /** One CSS colour for every dot of this shape (default: the palette). */
  color?: string
  /** At the end of the move the dots hand over to the real, sharp text. Default false. */
  sharp?: boolean
}
export interface PathShape {
  /** What it shows, in words, for screen readers. */
  label?: string
  path: string
  viewBox?: [number, number, number, number]
  stroke?: boolean
  color?: string
  /** Height of the drawing as a share of the surface. Default 0.8. */
  height?: number
}
export interface PictureShape {
  /** What it shows, in words, for screen readers. */
  label?: string
  /** URL of an image, or a canvas that has been drawn on. */
  image: string | HTMLCanvasElement
  /** Width in px at 1920 wide; the height follows the picture. Default: as large as fits. */
  width?: number
  /** Share of the picture's own colours shown, 0..1. Default 1. */
  gamma?: number
  invert?: boolean
  at?: [number, number]
}
export interface ModelShape {
  /** What it shows, in words, for screen readers. */
  label?: string
  /** x y z per point (use sampleObject3D). */
  points: Float32Array
  normals?: Float32Array
  /** Per point r g b, 0..1. With `colors: 'model'` the dots take them. */
  colors?: Float32Array
  /** What colours the dots wear. Default `theme`. */
  paint?: 'theme' | 'model'
  /** Height on the surface in px at 1080 high. Default 640. */
  height?: number
  /** Tips the top towards the viewer (rad); 0.4 shows the top of a pack. Default 0. */
  pitch?: number
  /** Widest the model may be, in px at 1920 wide. Default 1100. */
  width?: number
  /** Start angle (rad) about the vertical axis. Default 0.5. */
  yaw?: number
  /** Gentle sway (rad) around that angle. Default 0.35. */
  sway?: number
  /** Continuous turn in rad/s; replaces the sway when set. */
  turn?: number
  at?: [number, number]
  color?: string
  /** A light that runs along the model: through its cells, along its length, or outwards from the middle. */
  pulse?: {
    /** `x` and `y` run along the picture, `z` towards the viewer, `radial` outwards from the middle. Default `x`. */
    axis?: 'x' | 'y' | 'z' | 'radial'
    /** Sweeps per second. Default 0.3. */
    speed?: number
    /** Width of the bright front as a share of the model. Default 0.1. */
    width?: number
    /** 0 to 1. Default 1. */
    strength?: number
    /** CSS colour. Default the theme accent. */
    color?: string
  }
}
export interface ChartShape {
  /** What it shows, in words, for screen readers. */
  label?: string
  chart: 'bars' | 'line'
  values: number[]
  /** Labels under the bars, drawn in dots too. */
  labels?: string[]
  /** Width and height as shares of the surface. Default [0.62, 0.56]. */
  size?: [number, number]
  at?: [number, number]
}
export type ParticleShape = 'scatter' | 'grid' | 'ring' | 'wave' | 'sphere' | TextShape | PathShape | PictureShape | ModelShape | ChartShape

export const FORMULAS = ['scatter', 'grid', 'ring', 'wave', 'sphere'] as const

export interface TextLayout {
  lines: string[]
  font: string
  size: number
  /** Distance between baselines. */
  step: number
  ascent: number
  descent: number
  /** Baseline of the first line, centre x, both in layout px from the top left of the surface. */
  baseline: number
  cx: number
  align: 'center' | 'left'
  left: number
}

export interface BuildEnv {
  w: number
  h: number
  count: number
  seed: number
  palette: [number, number, number][]
  family: string
  /** Style carrier for resolving CSS colours. */
  el: HTMLElement
  images: Map<string, HTMLImageElement | HTMLCanvasElement>
}

export interface Built { cloud: Cloud; text?: TextLayout; label?: string }

export const isText = (s: ParticleShape): s is TextShape => typeof s === 'object' && 'text' in s
export const isPath = (s: ParticleShape): s is PathShape => typeof s === 'object' && 'path' in s
export const isPicture = (s: ParticleShape): s is PictureShape => typeof s === 'object' && 'image' in s
export const isModel = (s: ParticleShape): s is ModelShape => typeof s === 'object' && 'points' in s
export const isChart = (s: ParticleShape): s is ChartShape => typeof s === 'object' && 'chart' in s

/** A string that changes when a shape's description does, without reading whole point arrays. */
export function shapeKey(s: ParticleShape): string {
  return JSON.stringify(s, (_k, v) => {
    if (v instanceof Float32Array) return `f32:${v.length}:${v[0] ?? 0}:${v[v.length >> 1] ?? 0}:${v[v.length - 1] ?? 0}`
    if (typeof HTMLCanvasElement !== 'undefined' && v instanceof HTMLCanvasElement) return `canvas:${v.width}x${v.height}`
    return v
  })
}

export function validateShape(s: ParticleShape): void {
  if (typeof s === 'string') {
    if (!(FORMULAS as readonly string[]).includes(s)) throw new Error(`<Particles> shape "${s}" is not one of ${FORMULAS.join(', ')} (or an object with text, path, image, points or chart)`)
    return
  }
  if (!s || typeof s !== 'object' || !(isText(s) || isPath(s) || isPicture(s) || isModel(s) || isChart(s))) {
    throw new Error('<Particles> a shape is one of: ' + FORMULAS.join(', ') + ', { text }, { path }, { image }, { points }, { chart }')
  }
  if (isChart(s) && s.chart !== 'bars' && s.chart !== 'line') throw new Error(`<Particles> chart "${String(s.chart)}" is not one of bars, line`)
  if (isChart(s) && (!Array.isArray(s.values) || s.values.length < 2)) throw new Error('<Particles> chart needs values: [..] with at least two numbers')
  if (isModel(s) && (!(s.points instanceof Float32Array) || s.points.length < 9)) throw new Error('<Particles> { points } needs a Float32Array of x y z per point (see sampleObject3D)')
}

const pick = (q: number, pal: [number, number, number][]) => pal[(q < 0.8 ? 0 : q < 0.93 ? 1 : 2) % pal.length]!

function pulseOf(cloud: Cloud, o: NonNullable<ModelShape['pulse']>, env: BuildEnv): PulseData {
  const axis = o.axis ?? 'x'
  const n = cloud.pos.length / 3
  const dir: [number, number, number] = axis === 'y' ? [0, 1, 0] : axis === 'z' ? [0, 0, 1] : [1, 0, 0]
  const lo3 = [Infinity, Infinity, Infinity]
  const hi3 = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const v = cloud.pos[i * 3 + k]!
    if (v < lo3[k]!) lo3[k] = v
    if (v > hi3[k]!) hi3[k] = v
  }
  const centre: [number, number, number] = [(lo3[0]! + hi3[0]!) / 2, (lo3[1]! + hi3[1]!) / 2, (lo3[2]! + hi3[2]!) / 2]
  const k = axis === 'y' ? 1 : axis === 'z' ? 2 : 0
  const radial = axis === 'radial'
  const half = Math.hypot(hi3[0]! - lo3[0]!, hi3[1]! - lo3[1]!, hi3[2]! - lo3[2]!) / 2
  const rgb = cssColor(o.color ?? 'var(--color-accent)', env.el)
  return {
    axis: dir,
    radial,
    lo: radial ? 0 : lo3[k]!,
    hi: radial ? half : hi3[k]!,
    centre,
    speed: o.speed ?? 0.3,
    width: o.width ?? 0.1,
    strength: Math.max(0, Math.min(1, o.strength ?? 1)),
    rgb,
  }
}

function newCloud(n: number, spin: Spin = NO_SPIN): Cloud {
  const nrm = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) nrm[i * 3 + 2] = 1
  return { pos: new Float32Array(n * 3), nrm, col: new Uint8Array(n * 4), spin }
}

function paintPalette(c: Cloud, n: number, rng: () => number, pal: [number, number, number][], one?: [number, number, number]) {
  for (let i = 0; i < n; i++) {
    const rgb = one ?? pick(rng(), pal)
    c.col[i * 4] = Math.round(rgb[0] * 255)
    c.col[i * 4 + 1] = Math.round(rgb[1] * 255)
    c.col[i * 4 + 2] = Math.round(rgb[2] * 255)
    c.col[i * 4 + 3] = Math.round(128 * (0.8 + 0.4 * rng()))
  }
}

function canvasOf(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(8, Math.round(w))
  c.height = Math.max(8, Math.round(h))
  const g = c.getContext('2d', { willReadFrequently: true })!
  return { c, g }
}

export function layoutText(g: CanvasRenderingContext2D, s: TextShape, w: number, h: number, family: string): TextLayout {
  const lines = s.text.split('\n')
  const weight = s.weight ?? 800
  const font = (px: number) => `${weight} ${px}px ${s.family ?? family}`
  let size = s.size ?? 300
  g.font = font(size)
  const widest = Math.max(...lines.map((l) => g.measureText(l).width))
  if (widest > w * 0.9) size *= (w * 0.9) / widest
  g.font = font(size)
  const m = g.measureText('H')
  const metrics = g.measureText('Mg')
  const ascent = metrics.fontBoundingBoxAscent ?? size * 0.9
  const descent = metrics.fontBoundingBoxDescent ?? size * 0.25
  const capH = m.actualBoundingBoxAscent || size * 0.7
  const step = size * (s.lineHeight ?? 1)
  const [ax, ay] = s.at ?? [0.5, 0.5]
  const cy = ay * h
  const baseline = cy - ((lines.length - 1) * step) / 2 + capH / 2
  const widestFinal = Math.max(...lines.map((l) => g.measureText(l).width))
  const align = s.align ?? 'center'
  return { lines, font: font(size), size, step, ascent, descent, baseline, cx: ax * w, align, left: ax * w - widestFinal / 2 }
}

export function buildCloud(shape: ParticleShape, env: BuildEnv): Built {
  const { w, h, count: n } = env
  const rng = random(`shape:${env.seed}:${shapeKey(shape)}`)
  const pal = env.palette
  if (typeof shape === 'string') {
    const cloud = newCloud(n)
    cloud.pos.set(formulaPoints(shape, n, w, h, rng))
    paintPalette(cloud, n, rng, pal)
    return { cloud }
  }
  const one = 'color' in shape && shape.color ? cssColor(shape.color, env.el) : undefined
  if (isModel(shape)) {
    const fit = fitModel({ points: shape.points, normals: shape.normals }, (shape.height ?? 640) * (h / 1080), (shape.width ?? 1100) * (w / 1920), shape.pitch ?? 0)
    const m = shape.points.length / 3
    const cloud = newCloud(n, { yaw: shape.yaw ?? 0.5, sway: shape.turn ? 0 : (shape.sway ?? 0.35), swayRate: 0.6, turn: shape.turn ?? 0 })
    const [ax, ay] = shape.at ?? [0.5, 0.5]
    for (let i = 0; i < n; i++) {
      const j = i % m
      cloud.pos[i * 3] = fit.points[j * 3]! + (ax - 0.5) * w
      cloud.pos[i * 3 + 1] = fit.points[j * 3 + 1]! + (ay - 0.5) * h
      cloud.pos[i * 3 + 2] = fit.points[j * 3 + 2]!
      cloud.nrm[i * 3] = fit.normals[j * 3]!
      cloud.nrm[i * 3 + 1] = fit.normals[j * 3 + 1]!
      cloud.nrm[i * 3 + 2] = fit.normals[j * 3 + 2]!
    }
    paintPalette(cloud, n, rng, pal, one)
    if (shape.paint === 'model' && shape.colors) {
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) cloud.col[i * 4 + k] = Math.round(255 * shape.colors[(i % m) * 3 + k]!)
    }
    if (shape.pulse) cloud.pulse = pulseOf(cloud, shape.pulse, env)
    return { cloud }
  }
  const scale = w * h > 2.2e6 ? 0.75 : 1
  const { c, g } = canvasOf(w * scale, h * scale)
  const cw = c.width, ch = c.height
  let text: TextLayout | undefined
  g.fillStyle = g.strokeStyle = '#fff'
  let colourFromPixels = false
  let picture: { xy: Float32Array; rgb: Uint8Array; lum: Float32Array } | null = null
  if (isText(shape)) {
    g.scale(scale, scale)
    text = layoutText(g, shape, w, h, env.family)
    g.font = text.font
    g.textAlign = text.align === 'center' ? 'center' : 'left'
    g.textBaseline = 'alphabetic'
    text.lines.forEach((l, i) => g.fillText(l, text!.align === 'center' ? text!.cx : text!.left, text!.baseline + i * text!.step))
  } else if (isPath(shape)) {
    const [vx, vy, vw, vh] = shape.viewBox ?? [0, 0, 100, 100]
    const k = Math.min((cw * 0.8) / vw, (ch * (shape.height ?? 0.8)) / vh)
    g.translate(cw / 2 - (vx + vw / 2) * k, ch / 2 - (vy + vh / 2) * k)
    g.scale(k, k)
    const p = new Path2D(shape.path)
    if (shape.stroke) { g.lineWidth = (6 * scale) / k; g.stroke(p) } else g.fill(p)
  } else if (isPicture(shape)) {
    const img = typeof shape.image === 'string' ? env.images.get(shape.image) : shape.image
    if (!img) throw new Error('<Particles> picture was not loaded')
    const iw = img instanceof HTMLImageElement ? img.naturalWidth : img.width
    const ih = img instanceof HTMLImageElement ? img.naturalHeight : img.height
    const k = Math.min(((shape.width ?? w * 0.8) * scale) / iw, (ch * 0.9) / ih)
    const dw = iw * k, dh = ih * k
    const [ax, ay] = shape.at ?? [0.5, 0.5]
    const x0 = ax * cw - dw / 2, y0 = ay * ch - dh / 2
    g.drawImage(img, x0, y0, dw, dh)
    const data = g.getImageData(0, 0, cw, ch).data
    picture = samplePicture(data, cw, ch, n, rng, { gamma: shape.gamma ?? 1.4, invert: shape.invert })
    colourFromPixels = true
  } else {
    drawChart(g, shape, cw, ch, env)
    colourFromPixels = true
  }
  const cloud = newCloud(n)
  if (picture) {
    for (let i = 0; i < n; i++) {
      cloud.pos[i * 3] = picture.xy[i * 2]! / scale - w / 2
      cloud.pos[i * 3 + 1] = picture.xy[i * 2 + 1]! / scale - h / 2
      cloud.pos[i * 3 + 2] = (picture.lum[i]! - 0.4) * 90
      for (let k = 0; k < 3; k++) cloud.col[i * 4 + k] = picture.rgb[i * 3 + k]!
      cloud.col[i * 4 + 3] = Math.round(128 * (0.5 + 1.1 * picture.lum[i]!))
    }
    return { cloud }
  }
  const px = g.getImageData(0, 0, cw, ch).data
  const ink = inkPixels(px, cw, ch)
  let xy: Float32Array
  try { xy = sampleInk(ink, n, rng) } catch (e) { throw new Error(`<Particles> ${(e as Error).message}`) }
  for (let i = 0; i < n; i++) {
    cloud.pos[i * 3] = xy[i * 2]! / scale - w / 2
    cloud.pos[i * 3 + 1] = xy[i * 2 + 1]! / scale - h / 2
  }
  paintPalette(cloud, n, rng, pal, one)
  if (colourFromPixels) {
    for (let i = 0; i < n; i++) {
      const o = (Math.min(ch - 1, Math.floor(xy[i * 2 + 1]!)) * cw + Math.min(cw - 1, Math.floor(xy[i * 2]!))) * 4
      cloud.col[i * 4] = px[o]!
      cloud.col[i * 4 + 1] = px[o + 1]!
      cloud.col[i * 4 + 2] = px[o + 2]!
    }
  }
  return { cloud, text }
}

function drawChart(g: CanvasRenderingContext2D, s: ChartShape, cw: number, ch: number, env: BuildEnv) {
  const [sw, sh] = s.size ?? [0.62, 0.56]
  const [ax, ay] = s.at ?? [0.5, 0.5]
  const W = cw * sw, H = ch * sh
  const x0 = ax * cw - W / 2, y0 = ay * ch - H / 2
  const max = Math.max(...s.values, 1e-9)
  const hex = (c: [number, number, number]) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`
  const pal = env.palette.map(hex)
  const k = cw / env.w
  g.fillStyle = hex(env.palette[0]!)
  g.fillRect(x0, y0 + H, W, 5 * k) // the axis
  const n = s.values.length
  if (s.chart === 'bars') {
    const slot = W / n
    s.values.forEach((v, i) => {
      g.fillStyle = pal[(i === n - 1 ? 1 : 0) % pal.length]!
      const bh = (v / max) * H
      g.fillRect(x0 + i * slot + slot * 0.14, y0 + H - bh, slot * 0.72, bh)
    })
  } else {
    g.strokeStyle = pal[1 % pal.length]!
    g.lineWidth = 12 * k
    g.lineJoin = 'round'
    g.lineCap = 'round'
    g.beginPath()
    s.values.forEach((v, i) => {
      const x = x0 + (i / (n - 1)) * W, y = y0 + H - (v / max) * H
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    })
    g.stroke()
    g.fillStyle = pal[0]!
    s.values.forEach((v, i) => {
      g.beginPath()
      g.arc(x0 + (i / (n - 1)) * W, y0 + H - (v / max) * H, 14 * k, 0, 7)
      g.fill()
    })
  }
  if (s.labels) {
    g.fillStyle = hex(env.palette[0]!)
    g.font = `700 ${Math.round(46 * k)}px ${env.family}`
    g.textAlign = 'center'
    g.textBaseline = 'top'
    s.labels.forEach((l, i) => g.fillText(l, x0 + ((i + 0.5) / n) * W, y0 + H + 28 * k))
  }
}
