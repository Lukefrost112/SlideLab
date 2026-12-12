import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { PNG } from 'pngjs'
import type { Browser } from 'playwright'
import type { CommentBox, DesignComment } from '../src/shell/comment-types.ts'
import { launchBrowser } from './browser.ts'
import { commentsDirOf, setScreenshot, writeAtomic } from './comments.ts'
import { openSession } from './driver.ts'
import type { DeckEntry } from './roots.ts'

// The picture that goes with a comment: the slide as inspect sees it (still mode, no comment UI), cut around the element
// and with a frame drawn on the element itself. Made after the comment is saved; if it fails the comment stands as it is.

const STAGE = { w: 1920, h: 1080 }
const MIN_CROP = { w: 640, h: 360 }
const FRAME = [255, 45, 149] as const // a pink that sits on no slide colour
const HALO = [255, 255, 255] as const

/** The part of the slide to show: the element with room around it, never smaller than a postcard, kept inside the stage, 16:9 when it can be. */
export function cropFor(box: CommentBox): CommentBox {
  const pad = Math.max(60, Math.round(Math.max(box.w, box.h) * 0.15))
  let w = Math.max(MIN_CROP.w, box.w + pad * 2)
  let h = Math.max(MIN_CROP.h, box.h + pad * 2)
  const ratio = STAGE.w / STAGE.h
  if (w / h < ratio) w = h * ratio
  else h = w / ratio
  if (w >= STAGE.w * 0.8) return { x: 0, y: 0, w: STAGE.w, h: STAGE.h }
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const x = Math.min(Math.max(0, cx - w / 2), STAGE.w - w)
  const y = Math.min(Math.max(0, cy - h / 2), STAGE.h - h)
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
}

/** Cut `crop` out of a full-stage picture and draw a frame (two pixels of white, three of pink) just outside `target`. */
export function cropAndFrame(full: PNG, crop: CommentBox, target: CommentBox): PNG {
  const out = new PNG({ width: crop.w, height: crop.h })
  PNG.bitblt(full, out, crop.x, crop.y, crop.w, crop.h, 0, 0)
  const rect = (grow: number, thick: number, c: readonly number[]) => {
    const x0 = Math.round(target.x - crop.x) - grow
    const y0 = Math.round(target.y - crop.y) - grow
    const x1 = Math.round(target.x + target.w - crop.x) + grow
    const y1 = Math.round(target.y + target.h - crop.y) + grow
    const put = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= crop.w || y >= crop.h) return
      const i = (y * crop.w + x) * 4
      out.data[i] = c[0]!
      out.data[i + 1] = c[1]!
      out.data[i + 2] = c[2]!
      out.data[i + 3] = 255
    }
    for (let t = 0; t < thick; t++) {
      for (let x = x0 - t; x <= x1 + t; x++) {
        put(x, y0 - t)
        put(x, y1 + t)
      }
      for (let y = y0 - t; y <= y1 + t; y++) {
        put(x0 - t, y)
        put(x1 + t, y)
      }
    }
  }
  rect(5, 2, HALO)
  rect(3, 3, FRAME)
  return out
}

let browserP: Promise<Browser> | null = null
let idle: NodeJS.Timeout | null = null
let queue: Promise<void> = Promise.resolve()
const IDLE_CLOSE_MS = 20_000

async function browser(): Promise<Browser> {
  browserP ??= launchBrowser().then((l) => l.browser)
  return browserP
}

/** Close the browser a while after the last picture, so a dev server left running does not keep Chromium (and the laptop) busy. */
function scheduleClose(): void {
  if (idle) clearTimeout(idle)
  idle = setTimeout(() => {
    const b = browserP
    browserP = null
    void b?.then((x) => x.close()).catch(() => undefined)
  }, IDLE_CLOSE_MS)
  idle.unref()
}

export async function closeShots(): Promise<void> {
  if (idle) clearTimeout(idle)
  const b = browserP
  browserP = null
  await queue.catch(() => undefined)
  await (await b)?.close().catch(() => undefined)
}

/** One picture at a time. Resolves when the picture is written (or its failure recorded); never rejects. */
export function queueShot(origin: string, deck: DeckEntry, comment: DesignComment, onDone?: () => void): Promise<void> {
  const job = queue.then(async () => {
    try {
      const b = await browser()
      const session = await openSession(b, origin)
      try {
        await session.goto(deck.id, comment.slide, comment.step)
        const full = PNG.sync.read(await session.png())
        const crop = cropFor(comment.target.box)
        const png = cropAndFrame(full, crop, comment.target.box)
        mkdirSync(commentsDirOf(deck), { recursive: true })
        const name = `${comment.id}.png`
        writeAtomic(resolve(commentsDirOf(deck), name), PNG.sync.write(png))
        await setScreenshot(deck, comment.id, { file: name })
      } finally {
        await session.close()
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message.split('\n')[0]! : String(e)
      await setScreenshot(deck, comment.id, { error: msg }).catch(() => undefined)
    } finally {
      scheduleClose()
      onDone?.()
    }
  })
  queue = job.catch(() => undefined)
  return job
}
