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
 * Takes the 10th percentile over the text's line boxes, so a bad corner counts but one stray pixel does not.
 */
export function measureContrast(backdrop: Image, rects: Box[], rgb: [number, number, number], alpha: number): number {
  const ratios: number[] = []
  for (const r of rects) {
    const x0 = Math.max(0, Math.floor(r.x))
    const y0 = Math.max(0, Math.floor(r.y))
    const x1 = Math.min(backdrop.w, Math.ceil(r.x + r.w))
    const y1 = Math.min(backdrop.h, Math.ceil(r.y + r.h))
    const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 400)))
    for (let y = y0; y < y1; y += step) {
      for (let x = x0; x < x1; x += step) {
        const i = (y * backdrop.w + x) * 4
        const [br, bg, bb] = [backdrop.data[i]!, backdrop.data[i + 1]!, backdrop.data[i + 2]!]
        const fg = luminance(
          rgb[0] * alpha + br * (1 - alpha),
          rgb[1] * alpha + bg * (1 - alpha),
          rgb[2] * alpha + bb * (1 - alpha),
        )
        ratios.push(contrastRatio(fg, luminance(br, bg, bb)))
      }
    }
  }
  if (ratios.length === 0) return Infinity
  ratios.sort((p, q) => p - q)
  return ratios[Math.floor(ratios.length * 0.1)]!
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
