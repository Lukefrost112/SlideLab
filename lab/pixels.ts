import { PNG } from 'pngjs'
import type { Box } from '../src/core/types.ts'

export interface Image { w: number; h: number; data: Uint8Array } // RGBA

export function decodePng(buf: Buffer): Image {
  const png = PNG.sync.read(buf)
  return { w: png.width, h: png.height, data: png.data }
}

export function decodePpm(buf: Buffer): Image {
  // P6\n<w> <h>\n255\n then raw RGB; pdftoppm writes exactly this.
  const head = buf.subarray(0, 40).toString('latin1').match(/^P6\s+(\d+)\s+(\d+)\s+255\s/)
  if (!head) throw new Error('not a binary PPM')
  const w = Number(head[1])
  const h = Number(head[2])
  const raw = buf.subarray(buf.length - w * h * 3)
  const data = new Uint8Array(w * h * 4)
  for (let i = 0, j = 0; i < w * h; i++, j += 3) {
    data[i * 4] = raw[j]!
    data[i * 4 + 1] = raw[j + 1]!
    data[i * 4 + 2] = raw[j + 2]!
    data[i * 4 + 3] = 255
  }
  return { w, h, data }
}

/** Worst "tile": mean absolute difference per colour channel over square tiles, and how many pixels differ visibly. */
export function compare(a: Image, b: Image, tile = 24): { worstTile: number; worstAt: { x: number; y: number }; differing: number } {
  if (a.w !== b.w || a.h !== b.h) throw new Error(`images differ in size: ${a.w}x${a.h} vs ${b.w}x${b.h}`)
  let worstTile = 0
  let worstAt = { x: 0, y: 0 }
  let differing = 0
  for (let ty = 0; ty < a.h; ty += tile) {
    for (let tx = 0; tx < a.w; tx += tile) {
      let sum = 0
      let n = 0
      for (let y = ty; y < Math.min(ty + tile, a.h); y++) {
        for (let x = tx; x < Math.min(tx + tile, a.w); x++) {
          const i = (y * a.w + x) * 4
          const d = Math.abs(a.data[i]! - b.data[i]!) + Math.abs(a.data[i + 1]! - b.data[i + 1]!) + Math.abs(a.data[i + 2]! - b.data[i + 2]!)
          sum += d / 3
          n++
          if (d > 48) differing++
        }
      }
      const mean = sum / n
      if (mean > worstTile) {
        worstTile = mean
        worstAt = { x: tx, y: ty }
      }
    }
  }
  return { worstTile: Math.round(worstTile * 10) / 10, worstAt, differing }
}

/**
 * How wrong the *text* is. `compare` averages whole tiles, and the glyph edges alone (two rasterisers, two ideas of
 * anti-aliasing and gamma) already give it a noise of 10-25, which hides a text line in the wrong colour (a translucent
 * overlay tints text in the screenshot, but the PDF draws the text untinted on top of it).
 * So look only where the text's ink is solid: `back` is the screenshot with the text hidden, `ref` the one with it.
 * A pixel is solid ink when the text changes it by at least `MIN_INK` and by nearly as much as anything within 3 px.
 * Edges (anti-aliasing) never qualify; stroke interiors do, and there both rasterisers must give the same colour.
 * Returns the worst tile's mean difference over its solid-ink pixels (tiles with fewer than 8 of them are skipped).
 */
export const MIN_INK = 40

export function compareInk(a: Image, ref: Image, back: Image, tile = 24): { worstInk: number; worstAt: { x: number; y: number }; inkPixels: number } {
  if (a.w !== ref.w || a.h !== ref.h || back.w !== ref.w || back.h !== ref.h) throw new Error('images differ in size')
  const { w, h } = ref
  const ink = new Float32Array(w * h) // how much the text changes each pixel
  for (let i = 0; i < w * h; i++) {
    const j = i * 4
    ink[i] = (Math.abs(ref.data[j]! - back.data[j]!) + Math.abs(ref.data[j + 1]! - back.data[j + 1]!) + Math.abs(ref.data[j + 2]! - back.data[j + 2]!)) / 3
  }
  const near = localMax(ink, w, h, 3)
  const solid = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) solid[i] = ink[i]! >= MIN_INK && ink[i]! >= 0.9 * near[i]! ? 1 : 0
  const tilesX = Math.ceil(w / tile)
  const sum = new Float64Array(tilesX * Math.ceil(h / tile))
  const count = new Uint32Array(sum.length)
  let inkPixels = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      if (!solid[i] || !solid[i - 1] || !solid[i + 1] || !solid[i - w] || !solid[i + w]) continue // one pixel in from the edge of the solid area
      const j = i * 4
      const t = Math.floor(y / tile) * tilesX + Math.floor(x / tile)
      sum[t]! += (Math.abs(a.data[j]! - ref.data[j]!) + Math.abs(a.data[j + 1]! - ref.data[j + 1]!) + Math.abs(a.data[j + 2]! - ref.data[j + 2]!)) / 3
      count[t]!++
      inkPixels++
    }
  }
  let worstInk = 0
  let worstAt = { x: 0, y: 0 }
  for (let t = 0; t < sum.length; t++) {
    if (count[t]! < 8) continue
    const mean = sum[t]! / count[t]!
    if (mean > worstInk) {
      worstInk = mean
      worstAt = { x: (t % tilesX) * tile, y: Math.floor(t / tilesX) * tile }
    }
  }
  return { worstInk: Math.round(worstInk * 10) / 10, worstAt, inkPixels }
}

/**
 * The soft difference around text: halos, glows, shadows, a highlighter behind the words. They are faint and spread
 * over a wide area, so a 24px tile average drowns them in glyph anti-aliasing, and the ink measure only looks at solid
 * strokes. So look in the band 2 to 10 px away from the glyphs (the line rects the page reported): there the PDF and
 * the screenshot must agree, because nothing but the picture layer paints there. (The rects, not the pixels: a glow
 * lost from both layers would otherwise be mistaken for part of the glyphs.) Only smooth parts of the picture count: poppler places a picture half a pixel off, which turns every
 * hard edge in it (a photo, a diagram, a card border) into a difference that says nothing about the text. A glow is smooth.
 * Blocks of 2x2 px, tiles of 16x16 px, tiles with fewer than 12 band blocks are skipped.
 * Returns the worst tile's mean difference over its band blocks (0-255).
 */
export const HALO_REACH = 5 // blocks (10 px)
export const HALO_GAP = 1 // blocks (2 px) kept clear around the glyphs, where anti-aliasing differs

export function compareHalo(a: Image, ref: Image, back: Image, text: (Box & { grow?: number })[]): { worstHalo: number; worstAt: { x: number; y: number }; bandBlocks: number } {
  if (a.w !== ref.w || a.h !== ref.h || back.w !== ref.w || back.h !== ref.h) throw new Error('images differ in size')
  const { w, h } = ref
  const B = 2
  const bw = Math.ceil(w / B)
  const bh = Math.ceil(h / B)
  const glyph = new Float32Array(bw * bh)
  const diff = new Float32Array(bw * bh)
  const cnt = new Float32Array(bw * bh)
  const edge = new Float32Array(bw * bh)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = (y * w + x) * 4
      const b = ((y / B) | 0) * bw + ((x / B) | 0)
      // A hard edge in the picture: a big step to the pixel on the right or below. Both sides of it count.
      const luma = (back.data[j]! + back.data[j + 1]! + back.data[j + 2]!) / 3
      for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
        if (x + dx >= w || y + dy >= h) continue
        const k = ((y + dy) * w + x + dx) * 4
        if (Math.abs(luma - (back.data[k]! + back.data[k + 1]! + back.data[k + 2]!) / 3) >= 24) {
          edge[b] = 1
          edge[((((y + dy) / B) | 0) * bw) + (((x + dx) / B) | 0)] = 1
        }
      }
      diff[b]! += (Math.abs(a.data[j]! - ref.data[j]!) + Math.abs(a.data[j + 1]! - ref.data[j + 1]!) + Math.abs(a.data[j + 2]! - ref.data[j + 2]!)) / 3
      cnt[b]!++
    }
  }
  // Glyph pixels: inside each text rect, what the text changed by at least half as much as it changed anything there.
  // Relative, so that faint text is found too, and a shadow weaker than the letters is not taken for letters.
  const outlined = new Map<number, Float32Array>() // glyph masks of outlined text, by how far the outline reaches (in blocks)
  const inkAt = (i: number) => (Math.abs(ref.data[i]! - back.data[i]!) + Math.abs(ref.data[i + 1]! - back.data[i + 1]!) + Math.abs(ref.data[i + 2]! - back.data[i + 2]!)) / 3
  for (const t of text) {
    // A line's rect is where the browser says its advances end; big type with tight tracking runs past that by a letter's
    // overhang or more, and the shell's own text and clipped lines have none. Look a little wider: the only things that
    // differ between the screenshot and the picture-without-text are the glyphs, so a wider window cannot catch anything else.
    const padX = Math.max(6, t.h * 0.3)
    const x0 = Math.max(0, Math.floor(t.x - padX))
    const x1 = Math.min(w, Math.ceil(t.x + t.w + padX))
    const y0 = Math.max(0, Math.floor(t.y - 4))
    const y1 = Math.min(h, Math.ceil(t.y + t.h + 4))
    let peak = 0
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) peak = Math.max(peak, inkAt((y * w + x) * 4))
    const thr = Math.max(16, peak * 0.5)
    let mine: Float32Array = glyph
    if (t.grow) {
      const r = Math.ceil(t.grow / B)
      mine = outlined.get(r) ?? new Float32Array(bw * bh)
      outlined.set(r, mine)
    }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (inkAt((y * w + x) * 4) >= thr) mine[((y / B) | 0) * bw + ((x / B) | 0)] = 1
  }
  for (const [r, mask] of outlined) {
    const grown = localMax(mask, bw, bh, r)
    for (let i = 0; i < grown.length; i++) if (grown[i]) glyph[i] = 1
  }
  const edgy = localMax(edge, bw, bh, 1)
  const near = localMax(glyph, bw, bh, HALO_GAP)
  const far = localMax(glyph, bw, bh, HALO_REACH)
  const T = 8 // blocks per tile side
  const tx = Math.ceil(bw / T)
  const sum = new Float64Array(tx * Math.ceil(bh / T))
  const n = new Uint32Array(sum.length)
  let bandBlocks = 0
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const b = by * bw + bx
      if (!far[b] || near[b] || edgy[b]) continue
      const t = ((by / T) | 0) * tx + ((bx / T) | 0)
      sum[t]! += diff[b]! / cnt[b]!
      n[t]!++
      bandBlocks++
    }
  }
  let worstHalo = 0
  let worstAt = { x: 0, y: 0 }
  for (let t = 0; t < sum.length; t++) {
    if (n[t]! < 12) continue
    const mean = sum[t]! / n[t]!
    if (mean > worstHalo) {
      worstHalo = mean
      worstAt = { x: (t % tx) * T * B, y: Math.floor(t / tx) * T * B }
    }
  }
  return { worstHalo: Math.round(worstHalo * 10) / 10, worstAt, bandBlocks }
}

/** Largest value within `r` pixels (a square window), as two 1-D passes. */
function localMax(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0
      for (let dx = Math.max(0, x - r); dx <= Math.min(w - 1, x + r); dx++) m = Math.max(m, v[y * w + dx]!)
      tmp[y * w + x] = m
    }
  }
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0
      for (let dy = Math.max(0, y - r); dy <= Math.min(h - 1, y + r); dy++) m = Math.max(m, tmp[dy * w + x]!)
      out[y * w + x] = m
    }
  }
  return out
}

// ---- contrast ----

function channel(v: number): number {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance(r: number, g: number, b: number): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrastRatio(l1: number, l2: number): number {
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * Contrast of text colour against the real pixels behind it (a screenshot taken with the text hidden).
 * With `shot` (the same slide with its text) only the glyphs' own pixels are sampled: the ones the text changed. So a
 * rotated line is not judged against the corner of its bounding box, nor outline text against the hole in its letters.
 * Without enough such pixels (invisible text changes nothing) the whole line boxes are used.
 * Takes the 10th percentile, so a bad corner counts but one stray pixel does not.
 */
export function measureContrast(backdrop: Image, rects: Box[], rgb: [number, number, number], alpha: number, shot?: Image): number {
  const sample = (onlyInk: boolean): number[] => {
    const ratios: number[] = []
    for (const r of rects) {
      const x0 = Math.max(0, Math.floor(r.x))
      const y0 = Math.max(0, Math.floor(r.y))
      const x1 = Math.min(backdrop.w, Math.ceil(r.x + r.w))
      const y1 = Math.min(backdrop.h, Math.ceil(r.y + r.h))
      const step = onlyInk ? 1 : Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 400)))
      for (let y = y0; y < y1; y += step) {
        for (let x = x0; x < x1; x += step) {
          const i = (y * backdrop.w + x) * 4
          if (onlyInk && !changed(shot!, backdrop, i)) continue
          const [br, bg, bb] = [backdrop.data[i]!, backdrop.data[i + 1]!, backdrop.data[i + 2]!]
          const fg = luminance(rgb[0] * alpha + br * (1 - alpha), rgb[1] * alpha + bg * (1 - alpha), rgb[2] * alpha + bb * (1 - alpha))
          ratios.push(contrastRatio(fg, luminance(br, bg, bb)))
        }
      }
    }
    return ratios
  }
  let ratios = shot ? sample(true) : []
  if (ratios.length < 20) ratios = sample(false)
  if (ratios.length === 0) return Infinity
  ratios.sort((p, q) => p - q)
  return ratios[Math.floor(ratios.length * 0.1)]!
}

const INK_STEP = 3 // a pixel the text changed by at least this much in some channel is ink (JPEG-free, so 0 is the noise floor)

function changed(a: Image, b: Image, i: number): boolean {
  return Math.abs(a.data[i]! - b.data[i]!) >= INK_STEP || Math.abs(a.data[i + 1]! - b.data[i + 1]!) >= INK_STEP || Math.abs(a.data[i + 2]! - b.data[i + 2]!) >= INK_STEP
}

/** How many pixels of `rect` the text changed (screenshot with the text against the one without). */
export function inkPixels(shot: Image, backdrop: Image, rect: Box): number {
  let n = 0
  for (let y = Math.max(0, Math.floor(rect.y)); y < Math.min(shot.h, Math.ceil(rect.y + rect.h)); y++) {
    for (let x = Math.max(0, Math.floor(rect.x)); x < Math.min(shot.w, Math.ceil(rect.x + rect.w)); x++) if (changed(shot, backdrop, (y * shot.w + x) * 4)) n++
  }
  return n
}

/** Average f x f blocks. Comparing blurred images ignores sub-pixel differences between rasterisers. */
export function downscale(img: Image, f: number): Image {
  const w = Math.floor(img.w / f)
  const h = Math.floor(img.h / f)
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0]
      for (let dy = 0; dy < f; dy++) {
        for (let dx = 0; dx < f; dx++) {
          const i = ((y * f + dy) * img.w + x * f + dx) * 4
          sum[0]! += img.data[i]!
          sum[1]! += img.data[i + 1]!
          sum[2]! += img.data[i + 2]!
        }
      }
      const o = (y * w + x) * 4
      data[o] = sum[0]! / (f * f)
      data[o + 1] = sum[1]! / (f * f)
      data[o + 2] = sum[2]! / (f * f)
      data[o + 3] = 255
    }
  }
  return { w, h, data }
}
