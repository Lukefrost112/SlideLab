import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { PDFDocument } from 'pdf-lib'
import type { Browser, CDPSession } from 'playwright'
import type { DeckListing } from '../src/core/types.ts'
import { hideText, openSession, showText } from './driver.ts'
import { Encoder } from './encoder.ts'
import { LabError } from './errors.ts'
import { analysePage, printText } from './export-page.ts'
import type { PageInfo } from './export-page.ts'
import { assemblePage } from './pdfpage.ts'
import { PixelPool } from './pixel-pool.ts'
import { repoRoot } from './roots.ts'

const run = promisify(execFile)

// Per page, two layers: a picture of the slide without its text, and the text itself from Chromium's PDF printer.
// Then every page is rasterised and compared with the screenshot; a page that differs falls back to a plain picture.

/**
 * Worst 24px tile (mean abs difference, 0-255) a page may have. Anti-aliasing alone gives good layered pages 11-25,
 * so this catches what is big: gradient text layered 143, one missing line of text 87+. Fallback pages score 5-13.
 */
export const MAX_TILE_DIFF = 30

/**
 * Worst 24px tile of the text's solid ink (see compareInk), mean abs difference 0-255. This one sees what the
 * tile limit cannot: text in the wrong colour, e.g. under a translucent overlay (the PDF draws the text untinted on
 * top of it). Measured on stage1 and the overlay slide: correct text 0.2-5, text under a light overlay 16-50
 * (an overlay too faint to see scores like correct text), fallback pages 1-3.
 */
export const MAX_INK_DIFF = 10

/**
 * Worst 16px tile in the band 2-10 px around the glyphs (see compareHalo): glows, shadows and highlights that the
 * tile and ink measures miss. Only measured at the first, best picture quality (later JPEG noise would fail good pages).
 */
export const MAX_HALO_DIFF = 6

/**
 * What the picture costs, best first. JPEG quality goes down to 50 at full (2x) resolution; only after that does the
 * picture itself get smaller. `REL` is roughly how big a rung is compared with the first, to guess before encoding.
 */
export const LADDER = [
  { scale: 2, quality: 90 },
  { scale: 2, quality: 80 },
  { scale: 2, quality: 70 },
  { scale: 2, quality: 60 },
  { scale: 2, quality: 50 },
  { scale: 1.5, quality: 60 },
  { scale: 1.5, quality: 50 },
  { scale: 1.25, quality: 55 },
  { scale: 1.25, quality: 50 },
  { scale: 1, quality: 60 },
  { scale: 1, quality: 50 },
] as const
const REL = [1, 0.68, 0.5, 0.41, 0.35, 0.26, 0.21, 0.16, 0.14, 0.11, 0.09]
/** Pages that carry their text inside the picture are kept at 1.5x or better until nothing else can give. */
const FALLBACK_FLOOR = 6
const LANES = 3 // slides rendered at once, each in its own browser context

export interface ExportOptions {
  baseUrl: string
  browser: Browser
  renderer: string
  decks: DeckListing[]
  deck: string
  slides?: string[]
  maxMB?: number
}

interface Scores { worstTile: number; worstInk: number; worstHalo: number }

export interface PageReport extends Scores {
  page: number
  slide: string
  step: string
  mode: 'layered' | 'fallback'
  worstAt: { x: number; y: number }
  /** Why the page is a plain picture without trying layers (filter, blend mode, ...). Empty when it was measured. */
  reasons: string[]
  /** What the layered attempt scored, even if the page fell back. Absent when the page could not be layered at all. */
  layered?: Scores
  picture: { scale: number; quality: number }
  jpegBytes: number
  bytes: number // the whole page: picture, text, fonts
}

export interface ExportReport {
  deck: string
  slides?: string[]
  passed: boolean
  problems: string[]
  file: string
  bytes: number
  maxMB: number
  /** The lowest picture settings any page ended up with. */
  quality: number
  scale: number
  renderer: string
  ms: number
  pages: PageReport[]
}

interface Check extends Scores { worstAt: { x: number; y: number } }

interface Prepared {
  id: number
  slide: string
  step: string
  info: PageInfo
  textPdf: Uint8Array
  mode: 'layered' | 'fallback'
  master: Buffer // lossless 2x picture for the current mode
  rung: number // index into LADDER
  jpeg: Buffer
  pdf: Uint8Array
  layered?: Scores
  check: Check
  checkedRung: number
}

/** A name for the output that cannot clash with the full deck's: `deck.pdf`, but `deck.intro+results.pdf` for --slides. */
export function outputName(base: string, slides?: string[]): string {
  if (!slides || slides.length === 0) return base
  const tag = slides.length <= 3 ? slides.join('+') : `${slides.slice(0, 2).join('+')}+${slides.length - 2}-more`
  return `${base}.${tag}`.replace(/[^\w.+-]/g, '_')
}

export async function exportDeck(o: ExportOptions): Promise<{ passed: boolean; text: string; report: ExportReport }> {
  const t0 = Date.now()
  const deck = o.decks.find((d) => d.id === o.deck)
  if (!deck) throw new LabError(`No deck "${o.deck}". Decks: ${o.decks.map((d) => d.id).join(', ')}`)
  const maxMB = o.maxMB ?? deck.pdf?.maxMB ?? 10
  const name = outputName((deck.pdf?.fileName ?? deck.id).replace(/\.pdf$/, ''), o.slides)
  const jobs = pagesOf(deck, o.slides)
  if (jobs.length === 0) throw new LabError(`Deck ${deck.id} has nothing to export (all slides have pdf: false, or --slides matched none)`)
  await requirePoppler()

  const lanes = Math.min(LANES, jobs.length)
  const sessions = await Promise.all(Array.from({ length: lanes }, () => openSession(o.browser, o.baseUrl, 2)))
  const encoders = await Promise.all(Array.from({ length: lanes }, () => Encoder.create(o.browser)))
  const cdps = await Promise.all(sessions.map((s) => s.page.context().newCDPSession(s.page)))
  const tmp = makeTmp() // this run's own folder: two exports must not share file names
  const pixels = new PixelPool(Math.min(4, lanes + 1))
  const pages: Prepared[] = new Array(jobs.length)
  const raster = new Pool(6) // pdftoppm processes at once
  const inflight = new Pool(lanes + 2) // pages being checked while the browser moves on; bounds the memory
  const work: Promise<void>[] = []
  let next = 0
  let files = 0

  // Rendered at the picture's own resolution so poppler does not resample it; a worker averages it down to stage pixels and compares.
  const check = async (pdf: Uint8Array, p: Prepared, pageNo: number, withHalo: boolean, file?: string): Promise<Check> => {
    const f = file ?? join(tmp, `c${files++}.pdf`)
    if (!file) writeFileSync(f, pdf)
    const base = join(tmp, `r${files++}`)
    await raster.run(() => run('pdftoppm', ['-f', String(pageNo), '-l', String(pageNo), '-singlefile', '-scale-to-x', '3840', '-scale-to-y', '2160', f, base]))
    return pixels.check(p.id, `${base}.ppm`, p.info.textRects, withHalo)
  }

  try {
    const lane = async (i: number) => {
      const s = sessions[i]!
      const cdp = cdps[i]!
      const enc = encoders[i]!
      for (let n = next++; n < jobs.length; n = next++) {
        const j = jobs[n]!
        const release = await inflight.acquire() // waiting here is what slows the lane down when the checks fall behind
        await s.goto(deck.id, j.slide, j.step)
        const info = await analysePage(s.page)
        const refPng = await screenshot(cdp)
        const textPdf = await printText(s.page)
        const layerable = info.reasons.length === 0
        let master = refPng
        if (layerable) {
          await hideText(s.page, { keepPicture: true, keepMaths: true })
          master = await screenshot(cdp)
          await showText(s.page)
        }
        work.push(
          (async () => {
            try {
              await pixels.init(n, refPng, layerable ? master : null)
              const p: Prepared = {
                id: n, slide: j.slide, step: j.step, info, textPdf, mode: layerable ? 'layered' : 'fallback', master,
                rung: 0, jpeg: Buffer.alloc(0), pdf: new Uint8Array(), check: { worstTile: 0, worstInk: 0, worstHalo: 0, worstAt: { x: 0, y: 0 } }, checkedRung: 0,
              }
              p.jpeg = await enc.encode(p.master, LADDER[0].scale, LADDER[0].quality)
              p.pdf = await assemblePage(textPdf, p.jpeg, p.mode, p.info.maths)
              if (layerable) {
                p.check = await check(p.pdf, p, 1, true)
                p.layered = scores(p.check)
                if (!withinLimits(p.check, true)) {
                  p.mode = 'fallback'
                  p.master = refPng
                  p.jpeg = await enc.encode(p.master, LADDER[0].scale, LADDER[0].quality)
                  p.pdf = await assemblePage(textPdf, p.jpeg, 'fallback', p.info.maths)
                  p.check = await check(p.pdf, p, 1, false)
                }
              } else p.check = await check(p.pdf, p, 1, false)
              pages[n] = p
            } finally {
              release()
            }
          })(),
        )
      }
    }
    await Promise.all(Array.from({ length: lanes }, (_, i) => lane(i)))
    await Promise.all(work)

    const limit = maxMB * 1e6
    const merge = async () => {
      const doc = await PDFDocument.create()
      for (const p of pages) {
        const [copied] = await doc.copyPages(await PDFDocument.load(p.pdf), [0])
        doc.addPage(copied!)
      }
      return doc.save()
    }
    let bytes = await merge()
    bytes = await fit(pages, encoders, bytes, limit, merge)

    // Pages whose picture changed after their check are measured again, in the finished document.
    const stale = pages.map((p, i) => ({ p, i })).filter(({ p }) => p.rung !== p.checkedRung)
    if (stale.length > 0) {
      const file = join(tmp, 'final.pdf')
      writeFileSync(file, bytes)
      await Promise.all(
        stale.map(async ({ p, i }) => {
          p.check = await check(bytes, p, i + 1, false, file)
          p.checkedRung = p.rung
        }),
      )
    }

    const problems: string[] = []
    pages.forEach((p, i) => {
      if (!withinLimits(p.check, false)) {
        problems.push(
          `page ${i + 1} (${p.slide}@${p.step}) differs from its screenshot: worst tile ${p.check.worstTile} (limit ${MAX_TILE_DIFF}), ink ${p.check.worstInk} (limit ${MAX_INK_DIFF})${p.rung > 0 ? ` after its picture was lowered to ${pictureName(p.rung)}` : ''}`,
        )
      }
    })
    if (bytes.length > limit) {
      const heavy = [...pages.entries()].sort((a, b) => b[1].pdf.length - a[1].pdf.length).slice(0, 5)
      problems.push(
        `the file is ${(bytes.length / 1e6).toFixed(1)} MB, over the limit of ${maxMB} MB, even with the pictures as small as allowed (${pictureName(LADDER.length - 1)}). ` +
          `Heaviest pages: ${heavy.map(([i, p]) => `${i + 1} ${p.slide}@${p.step} ${(p.pdf.length / 1e6).toFixed(2)} MB (picture ${(p.jpeg.length / 1e6).toFixed(2)} MB${p.mode === 'fallback' ? ', text baked in' : ''})`).join(', ')}. ` +
          'Use smaller or fewer photos, or raise pdf.maxMB / --max-mb.',
      )
    }
    const passed = problems.length === 0
    mkdirSync(resolve(repoRoot, 'exports'), { recursive: true })
    const file = resolve(repoRoot, `exports/${name}.pdf`)
    rmSync(file, { force: true }) // a stale PDF must never look like a good one
    if (passed) writeFileSync(file, bytes)
    const lowest = Math.max(...pages.map((p) => p.rung))
    const report: ExportReport = {
      deck: deck.id,
      slides: o.slides,
      passed,
      problems,
      file: passed ? `exports/${name}.pdf` : '(not written)',
      bytes: bytes.length,
      maxMB,
      quality: LADDER[lowest]!.quality,
      scale: LADDER[lowest]!.scale,
      renderer: o.renderer,
      ms: Date.now() - t0,
      pages: pages.map((p, i) => ({
        page: i + 1,
        slide: p.slide,
        step: p.step,
        mode: p.mode,
        reasons: p.info.reasons,
        layered: p.layered,
        picture: { ...LADDER[p.rung]! },
        jpegBytes: p.jpeg.length,
        bytes: p.pdf.length,
        ...p.check,
      })),
    }
    writeFileSync(resolve(repoRoot, `exports/${name}.report.json`), JSON.stringify(report, null, 2))
    return { passed, report, text: describe(report, name) }
  } finally {
    await Promise.all(sessions.map((s) => s.close()))
    await Promise.all(encoders.map((e) => e.close()))
    await pixels.close()
    rmSync(tmp, { recursive: true, force: true })
  }
}

// ---- spending the bytes ----

const pictureName = (rung: number) => `${LADDER[rung]!.scale}x, JPEG q${LADDER[rung]!.quality}`

/**
 * Make the file fit, and no tighter than needed. Every page can show its picture at any rung of the ladder; what a rung
 * would cost is guessed from sizes already measured (`REL` says how the rungs compare). Find the size T per picture
 * that makes the guessed total just fit: each page then takes the best rung at or under T, so only the heavy pictures
 * (bigger than T at the best rung) are lowered, and a light page keeps its full quality. Encode the pages that changed,
 * measure the real total, and correct the aim until it lands under the limit (and not far under it).
 */
async function fit(pages: Prepared[], encoders: Encoder[], first: Uint8Array, limit: number, merge: () => Promise<Uint8Array>): Promise<Uint8Array> {
  let bytes = first
  const measured = pages.map((p) => new Map<number, number>([[p.rung, p.jpeg.length]]))
  const guess = (i: number, r: number): number => {
    const known = measured[i]!.get(r)
    if (known !== undefined) return known
    const [near, size] = [...measured[i]!.entries()].sort((x, y) => Math.abs(x[0] - r) - Math.abs(y[0] - r))[0]!
    return (size * REL[r]!) / REL[near]!
  }
  let unlocked = false
  const floorOf = (p: Prepared) => (p.mode === 'fallback' && !unlocked ? FALLBACK_FLOOR : LADDER.length - 1)
  const best: { bytes: Uint8Array; rungs: number[] } = { bytes: first, rungs: pages.map((p) => p.rung) }
  let aim = 0.97
  for (let round = 0; round < 6; round++) {
    const over = bytes.length > limit
    if (!over && (bytes.length >= limit * 0.9 || round === 0)) break // fits, and not wastefully
    const fixed = bytes.length - pages.reduce((n, p, i) => n + guess(i, p.rung), 0) // text, fonts, structure
    const budget = limit * aim - fixed
    const pick = (T: number) => pages.map((p, i) => {
      for (let r = 0; r <= floorOf(p); r++) if (guess(i, r) <= T) return r
      return floorOf(p)
    })
    const cost = (rungs: number[]) => rungs.reduce((n, r, i) => n + guess(i, r), 0)
    let lo = 0
    let hi = Math.max(...pages.map((_, i) => guess(i, 0)))
    if (cost(pick(0)) > budget && !unlocked && pages.some((p) => p.mode === 'fallback')) {
      unlocked = true // text baked into pictures may go below 1.5x only when nothing else is left
    }
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2
      if (cost(pick(mid)) <= budget) lo = mid
      else hi = mid
    }
    const rungs = pick(lo)
    const todo = pages.map((p, i) => ({ p, i, r: rungs[i]! })).filter(({ p, r }) => r !== p.rung)
    if (todo.length === 0) break
    await Promise.all(
      todo.map(async ({ p, i, r }, k) => {
        p.jpeg = await encoders[k % encoders.length]!.encode(p.master, LADDER[r]!.scale, LADDER[r]!.quality)
        p.rung = r
        measured[i]!.set(r, p.jpeg.length)
        p.pdf = await assemblePage(p.textPdf, p.jpeg, p.mode, p.info.maths)
      }),
    )
    bytes = await merge()
    if (bytes.length <= limit && (best.bytes.length > limit || bytes.length > best.bytes.length)) {
      best.bytes = bytes
      best.rungs = pages.map((p) => p.rung)
    }
    aim = Math.min(0.99, aim * (limit * 0.97) / bytes.length) // corrects for what the guess got wrong
  }
  if (bytes.length > limit && best.bytes.length <= limit) {
    // The last attempt was worse than an earlier one that fitted: go back to it.
    for (const [i, p] of pages.entries()) {
      if (p.rung === best.rungs[i]) continue
      const r = best.rungs[i]!
      p.jpeg = await encoders[i % encoders.length]!.encode(p.master, LADDER[r]!.scale, LADDER[r]!.quality)
      p.rung = r
      p.pdf = await assemblePage(p.textPdf, p.jpeg, p.mode, p.info.maths)
    }
    bytes = await merge()
  }
  return bytes
}

// ---- one page ----

async function screenshot(cdp: CDPSession): Promise<Buffer> {
  // Chromium's own PNG at its fastest setting: 70 ms instead of 1.3 s for a 3840x2160 photo slide.
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 2 } })
  return Buffer.from(r.data, 'base64')
}

const scores = (c: Check): Scores => ({ worstTile: c.worstTile, worstInk: c.worstInk, worstHalo: c.worstHalo })

const withinLimits = (c: Scores, halo: boolean) => c.worstTile <= MAX_TILE_DIFF && c.worstInk <= MAX_INK_DIFF && (!halo || c.worstHalo <= MAX_HALO_DIFF)

class Pool {
  private waiting: (() => void)[] = []
  private free: number
  constructor(free: number) {
    this.free = free
  }
  async acquire(): Promise<() => void> {
    if (this.free > 0) this.free--
    else await new Promise<void>((r) => this.waiting.push(r))
    return () => {
      const next = this.waiting.shift()
      if (next) next()
      else this.free++
    }
  }
  async run<T>(fn: () => Promise<T>): Promise<T> {
    const release = await this.acquire()
    try {
      return await fn()
    } finally {
      release()
    }
  }
}

/** The pages of the PDF in order: the talk's order, with the deck's `pdf.first` slides moved to the front. */
export function pagesOf(deck: Pick<DeckListing, 'id' | 'slides' | 'pdf'>, only?: string[]): { slide: string; step: string }[] {
  const out: { slide: string; step: string }[] = []
  const first = deck.pdf?.first ?? []
  const lost = first.filter((id) => !deck.slides.some((s) => s.id === id))
  if (lost.length > 0) throw new LabError(`deck.ts: pdf.first names ${lost.join(', ')}, which deck ${deck.id} does not have. Slides: ${deck.slides.map((s) => s.id).join(', ')}`)
  const slides = [...first.map((id) => deck.slides.find((s) => s.id === id)!), ...deck.slides.filter((s) => !first.includes(s.id))]
  for (const s of slides) {
    if (only && !only.includes(s.id)) continue
    const steps = s.pdf === 'all' ? s.steps : s.pdf === 'last' ? s.steps.slice(-1) : s.pdf === false ? [] : s.pdf
    for (const step of steps) {
      if (!s.steps.includes(step)) throw new LabError(`Slide ${s.id}: pdf names step "${step}", but its steps are ${s.steps.join(', ')}`)
      out.push({ slide: s.id, step })
    }
  }
  if (only) {
    const unknown = only.filter((id) => !deck.slides.some((s) => s.id === id))
    if (unknown.length > 0) throw new LabError(`No slide ${unknown.join(', ')} in deck ${deck.id}`)
  }
  return out
}

function makeTmp(): string {
  const base = resolve(repoRoot, '.lab/tmp')
  mkdirSync(base, { recursive: true })
  return mkdtempSync(join(base, 'export-'))
}

async function requirePoppler(): Promise<void> {
  try {
    await run('pdftoppm', ['-v'])
  } catch {
    throw new LabError('pdftoppm is missing (needed for the export self-check).\n  Arch: sudo pacman -S poppler\n  Debian/Ubuntu: sudo apt install poppler-utils')
  }
}

function describe(r: ExportReport, name: string): string {
  const lowered = r.pages.filter((p) => p.picture.scale !== LADDER[0].scale || p.picture.quality !== LADDER[0].quality)
  const lines = [
    `export ${r.deck}${r.slides ? ` (slides ${r.slides.join(', ')})` : ''}: ${r.pages.length} pages, ${(r.bytes / 1e6).toFixed(2)} MB (limit ${r.maxMB}), ` +
      `${lowered.length === 0 ? `pictures ${pictureName(0)}` : `${lowered.length} heavy page(s) lowered, lowest ${r.scale}x q${r.quality}`}, ${(r.ms / 1000).toFixed(1)} s, ${r.renderer}`,
  ]
  for (const p of r.pages) {
    const failed = p.worstTile > MAX_TILE_DIFF || p.worstInk > MAX_INK_DIFF
    const detail = p.reasons.length > 0 ? `  because: ${p.reasons[0]}${p.reasons.length > 1 ? ` (+${p.reasons.length - 1} more)` : ''}` : ''
    const pic = p.picture.scale === LADDER[0].scale && p.picture.quality === LADDER[0].quality ? '' : `  ${p.picture.scale}x q${p.picture.quality}`
    lines.push(
      `  ${String(p.page).padStart(2)}  ${`${p.slide}@${p.step}`.padEnd(28)} ${p.mode.padEnd(8)} worst tile ${p.worstTile}, ink ${p.worstInk}${p.layered ? `, halo ${p.layered.worstHalo}` : ''}${failed ? '  FAILED' : ''}  ${(p.bytes / 1e3).toFixed(0)} kB${pic}${detail}`,
    )
  }
  if (r.passed) lines.push(`pdf: ${r.file}`)
  else lines.push('NOT EXPORTED:', ...r.problems.map((m) => `  - ${m}`))
  lines.push(`report: exports/${name}.report.json`)
  return lines.join('\n')
}
