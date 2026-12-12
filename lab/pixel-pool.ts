import { Worker } from 'node:worker_threads'
import type { Rect } from './export-page.ts'
import type { Request, Scores } from './pixel-worker.ts'

type Body = Request extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never

/** Worker threads for pixel work. A page is pinned to one worker, which holds its reference images. */
export class PixelPool {
  private workers: Worker[]
  private pending = new Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void }>()
  private owner = new Map<number, number>()
  private next = 0
  private serial = 0

  constructor(size: number) {
    this.workers = Array.from({ length: size }, () => {
      const w = new Worker(new URL('./pixel-worker.ts', import.meta.url))
      w.on('message', (m: { id: number; ok: boolean; result?: unknown; error?: string }) => {
        const p = this.pending.get(m.id)
        this.pending.delete(m.id)
        if (m.ok) p?.ok(m.result)
        else p?.fail(new Error(m.error))
      })
      w.on('error', (e: Error) => {
        for (const p of this.pending.values()) p.fail(e)
        this.pending.clear()
      })
      return w
    })
  }

  private send<T>(worker: number, req: Body): Promise<T> {
    return new Promise<T>((ok, fail) => {
      const id = ++this.serial
      this.pending.set(id, { ok: ok as (v: unknown) => void, fail })
      this.workers[worker]!.postMessage({ ...req, id })
    })
  }

  /** Hand over the screenshot (and the one without text, if different) of a page. */
  async init(page: number, ref: Buffer, back: Buffer | null): Promise<void> {
    const w = this.next++ % this.workers.length
    this.owner.set(page, w)
    await this.send(w, { op: 'init', page, ref: new Uint8Array(ref), back: back ? new Uint8Array(back) : null })
  }

  check(page: number, ppm: string, text: Rect[], halo: boolean): Promise<Scores> {
    return this.send<Scores>(this.owner.get(page)!, { op: 'check', page, ppm, text, halo })
  }

  async close(): Promise<void> {
    await Promise.all(this.workers.map((w) => w.terminate()))
  }
}
