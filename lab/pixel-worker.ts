import { readFileSync, rmSync } from 'node:fs'
import { parentPort } from 'node:worker_threads'
import { compare, compareHalo, compareInk, decodePng, decodePpm, downscale } from './pixels.ts'
import type { Image } from './pixels.ts'
import type { Rect } from './export-page.ts'

// A worker thread for the export's pixel work (decoding 3840x2160 pictures and comparing them takes a few hundred ms each,
// and would otherwise run one after the other on the main thread). A worker keeps the reference images of the pages it was given.

export type Request =
  | { id: number; op: 'init'; page: number; ref: Uint8Array; back: Uint8Array | null }
  | { id: number; op: 'check'; page: number; ppm: string; text: Rect[]; halo: boolean }
  | { id: number; op: 'drop'; page: number }

export interface Scores { worstTile: number; worstInk: number; worstHalo: number; worstAt: { x: number; y: number } }

const pages = new Map<number, { ref: Image; back: Image }>()

parentPort!.on('message', (m: Request) => {
  try {
    if (m.op === 'init') {
      const ref = downscale(decodePng(Buffer.from(m.ref)), 2)
      pages.set(m.page, { ref, back: m.back ? downscale(decodePng(Buffer.from(m.back)), 2) : ref })
      parentPort!.postMessage({ id: m.id, ok: true })
    } else if (m.op === 'check') {
      const p = pages.get(m.page)!
      const r = downscale(decodePpm(readFileSync(m.ppm)), 2)
      rmSync(m.ppm, { force: true })
      const d = compare(r, p.ref)
      const out: Scores = {
        worstTile: d.worstTile,
        worstAt: d.worstAt,
        worstInk: compareInk(r, p.ref, p.back).worstInk,
        worstHalo: m.halo ? compareHalo(r, p.ref, p.back, m.text).worstHalo : 0,
      }
      parentPort!.postMessage({ id: m.id, ok: true, result: out })
    } else {
      pages.delete(m.page)
      parentPort!.postMessage({ id: m.id, ok: true })
    }
  } catch (e) {
    parentPort!.postMessage({ id: m.id, ok: false, error: e instanceof Error ? (e.stack ?? e.message) : String(e) })
  }
})
