import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Browser } from 'playwright'
import { stillName, stillOwner } from '../src/core/stills.ts'
import type { DeckListing } from '../src/core/types.ts'
import { openSession } from './driver.ts'
import { LabError } from './errors.ts'
import { isPrivateSlide } from './vite-plugin.ts'

// `lab stills <deck>`: the picture of every 3D scene at every step, for people whose browser cannot draw it (docs/three.md).
// Only the canvas is taken (transparent where there is no model), from the same manual-clock page as inspect and export,
// so a step looks the same here as in the PDF.

export interface StillsOptions {
  baseUrl: string
  browser: Browser
  decks: DeckListing[]
  deck: string
  /** Where the deck lives (decks may be outside this folder); the pictures go to `<deckDir>/stills`. */
  deckDir: string
  /** Only these slides (ids). */
  slides?: string[]
  /** WebP quality, 1 to 100. */
  quality?: number
  log?: (line: string) => void
}

export interface StillsReport {
  dir: string
  written: { file: string; slide: string; step: string; bytes: number; width: number; height: number }[]
  /** Slides that have no 3D scene. */
  withoutScene: string[]
  /** Slides left out because they read a private file. */
  skippedPrivate: string[]
  /** Pictures of these slides were removed because their step or slide is gone. */
  removed: string[]
  warnings: string[]
}

export const STILL_QUALITY = 82

interface Taken { scenes: number; width: number; height: number; data: string; opaque: number } // opaque: how many pixels of a small copy hold anything

export async function makeStills(o: StillsOptions): Promise<StillsReport> {
  const deck = o.decks.find((d) => d.id === o.deck)
  if (!deck) throw new LabError(`No deck "${o.deck}". Decks: ${o.decks.map((d) => d.id).join(', ') || '(none)'}`)
  const bad = [...(deck.error ? [`deck.ts: ${deck.error}`] : []), ...deck.slides.filter((s) => s.error).map((s) => `${s.file}: ${s.error}`)]
  if (bad.length > 0) throw new LabError(`Not making stills for "${o.deck}": ${bad.length === 1 ? 'a file does not load' : `${bad.length} files do not load`}.\n  ${bad.join('\n  ')}`)
  const wanted = o.slides ?? deck.slides.map((s) => s.id)
  const unknown = wanted.filter((id) => !deck.slides.some((s) => s.id === id))
  if (unknown.length > 0) throw new LabError(`No slide ${unknown.join(', ')} in "${o.deck}". Slides: ${deck.slides.map((s) => s.id).join(', ')}`)
  const quality = (o.quality ?? STILL_QUALITY) / 100
  const log = o.log ?? (() => undefined)
  const dir = resolve(o.deckDir, 'stills')
  const report: StillsReport = { dir, written: [], withoutScene: [], skippedPrivate: [], removed: [], warnings: [] }
  const pictures = new Map<string, Buffer>() // collected first and written when the browser is closed: a dev server that watches the folder is not disturbed mid-run
  const session = await openSession(o.browser, o.baseUrl)
  try {
    for (const id of wanted) {
      const slide = deck.slides.find((s) => s.id === id)!
      if (isPrivateSlide(slide.absFile)) {
        report.skippedPrivate.push(id)
        log(`${id}: reads a private file, no pictures are made of it`)
        continue
      }
      let any = false
      for (const step of slide.steps) {
        await session.goto(deck.id, slide.id, step)
        const taken = await session.page.evaluate(capture, quality)
        if (!taken) continue
        if (!taken.data.startsWith('data:image/webp')) throw new LabError('This browser cannot make WebP pictures (canvas.toDataURL gave something else).')
        if (!any && taken.scenes > 1) report.warnings.push(`${id}: ${taken.scenes} 3D scenes; only the first gets pictures`)
        if (taken.opaque === 0) report.warnings.push(`${id}@${step}: the 3D canvas is empty (nothing was drawn); check the picture with npx lab inspect ${id}@${step}`)
        any = true
        const buf = Buffer.from(taken.data.slice(taken.data.indexOf(',') + 1), 'base64')
        const file = `${stillName(slide.id, step)}.webp`
        pictures.set(file, buf)
        report.written.push({ file, slide: slide.id, step, bytes: buf.length, width: taken.width, height: taken.height })
      }
      if (!any) report.withoutScene.push(id)
      else log(`${id}: ${slide.steps.length} step${slide.steps.length === 1 ? '' : 's'}`)
    }
  } finally {
    await session.close()
  }
  mkdirSync(dir, { recursive: true })
  for (const [file, buf] of pictures) {
    const tmp = resolve(dir, `.${file}.tmp`)
    writeFileSync(tmp, buf)
    renameSync(tmp, resolve(dir, file)) // whole or not at all
  }
  report.removed = stale(dir, deck, wanted, new Set(pictures.keys()), o.slides === undefined)
  for (const f of report.removed) rmSync(resolve(dir, f))
  if (existsSync(dir) && readdirSync(dir).length === 0) rmSync(dir, { recursive: true })
  return report
}

/**
 * Pictures that no longer belong to anything: of a step that is gone, of a slide that now has no scene, and (when every slide was done)
 * of a slide that is gone. A slide that was left out of this run, or skipped as private, keeps what it has.
 */
export function stale(dir: string, deck: DeckListing, done: string[], made: Set<string>, all: boolean): string[] {
  if (!existsSync(dir)) return []
  const ids = deck.slides.map((s) => s.id)
  const out: string[] = []
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.webp') || made.has(f)) continue
    const owner = stillOwner(f, ids)
    if (owner === null) { if (all) out.push(f); continue }
    const slide = deck.slides.find((s) => s.id === owner)!
    if (done.includes(owner) && !isPrivateSlide(slide.absFile)) out.push(f)
  }
  return out
}

/** In the page: the first 3D canvas of the slide as a WebP picture, with how much of it holds anything. */
function capture(quality: number): Taken | null {
  const scenes = [...document.querySelectorAll('[data-lab-slide] [data-lab3d-scene]')]
  const canvas = scenes[0]?.querySelector('canvas')
  if (!scenes[0] || !canvas) return null
  const small = document.createElement('canvas')
  small.width = 96
  small.height = 54
  const g = small.getContext('2d', { willReadFrequently: true })!
  g.drawImage(canvas, 0, 0, small.width, small.height)
  const px = g.getImageData(0, 0, small.width, small.height).data
  let any = 0
  for (let i = 3; i < px.length; i += 4) if (px[i]! > 0) any++
  return { scenes: scenes.length, width: canvas.width, height: canvas.height, data: canvas.toDataURL('image/webp', quality), opaque: any }
}
