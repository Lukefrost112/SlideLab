import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { PDFArray, PDFDocument } from 'pdf-lib'
import type { Browser, Page } from 'playwright'
import type { DeckListing } from '../src/core/types.ts'
import { hideText, openSession, showText } from './driver.ts'
import { LabError } from './errors.ts'
import { compare, compareInk, decodePpm, decodePng, downscale } from './pixels.ts'
import type { Image } from './pixels.ts'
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

const QUALITIES = [90, 80, 70, 60, 50, 40]

export interface ExportOptions {
  baseUrl: string
  browser: Browser
  renderer: string
  decks: DeckListing[]
  deck: string
  slides?: string[]
  maxMB?: number
}

export interface PageReport {
  page: number
  slide: string
  step: string
  mode: 'layered' | 'fallback'
  worstTile: number
  worstAt: { x: number; y: number }
  worstInk: number // see MAX_INK_DIFF
  layered: { worstTile: number; worstInk: number } // what the layered attempt scored, even if the page fell back
  jpegBytes: number
}

export interface ExportReport {
  deck: string
  passed: boolean
  file: string
  bytes: number
  maxMB: number
  quality: number
  renderer: string
  ms: number
  pages: PageReport[]
}

interface Prepared {
  slide: string
  step: string
  ref: Image // the screenshot every layout is judged against
  back: Image // the same with the text hidden: where it differs from ref is where the text's ink is
  textPdf: Uint8Array
  mode: 'layered' | 'fallback'
  pdf: Uint8Array
  jpegBytes: number
  layered: { worstTile: number; worstInk: number }
}

export async function exportDeck(o: ExportOptions): Promise<{ passed: boolean; text: string; report: ExportReport }> {
  const t0 = Date.now()
  const deck = o.decks.find((d) => d.id === o.deck)
  if (!deck) throw new LabError(`No deck "${o.deck}". Decks: ${o.decks.map((d) => d.id).join(', ')}`)
  const maxMB = o.maxMB ?? deck.pdf?.maxMB ?? 10
  const name = (deck.pdf?.fileName ?? deck.id).replace(/\.pdf$/, '')
  const jobs = pagesOf(deck, o.slides)
  if (jobs.length === 0) throw new LabError(`Deck ${deck.id} has nothing to export (all slides have pdf: false, or --slides matched none)`)
  await requirePoppler()

  const flat = await openSession(o.browser, o.baseUrl, 1) // prints the text layer
  const sharp = await openSession(o.browser, o.baseUrl, 2) // the picture: twice the resolution
  const tmp = makeTmp() // this run's own folder: two exports must not share file names
  const pages: Prepared[] = []
  try {
    for (const j of jobs) {
      await flat.goto(deck.id, j.slide, j.step)
      const textPdf = await printText(flat.page)
      // The reference is the 2x render itself, averaged down: the picture in the PDF is that same render.
      await sharp.goto(deck.id, j.slide, j.step)
      const ref = downscale(decodePng(await sharp.png()), 2)
      await hideText(sharp.page)
      const back = downscale(decodePng(await sharp.png()), 2)
      await showText(sharp.page)
      const p: Prepared = { slide: j.slide, step: j.step, ref, back, textPdf, mode: 'layered', pdf: new Uint8Array(), jpegBytes: 0, layered: { worstTile: 0, worstInk: 0 } }
      await decide(sharp, deck.id, p, QUALITIES[0]!, tmp)
      pages.push(p)
    }
    let q = 0
    let total = size(pages)
    while (total > maxMB * 1e6 && q < QUALITIES.length - 1) {
      q++
      for (const p of pages) await render(sharp, deck.id, p, QUALITIES[q]!)
      total = size(pages)
    }
    const doc = await PDFDocument.create()
    for (const p of pages) {
      const [copied] = await doc.copyPages(await PDFDocument.load(p.pdf), [0])
      doc.addPage(copied!)
    }
    const bytes = await doc.save()
    mkdirSync(resolve(repoRoot, 'exports'), { recursive: true })
    const file = resolve(repoRoot, `exports/${name}.pdf`)
    rmSync(file, { force: true }) // a stale PDF must never look like a good one
    const checked = await verify(bytes, pages, tmp)
    const passed = checked.every(withinLimits) && bytes.length <= maxMB * 1e6
    if (passed) writeFileSync(file, bytes)
    const report: ExportReport = {
      deck: deck.id,
      passed,
      file: passed ? `exports/${name}.pdf` : '(not written)',
      bytes: bytes.length,
      maxMB,
      quality: QUALITIES[q]!,
      renderer: o.renderer,
      ms: Date.now() - t0,
      pages: pages.map((p, i) => ({ page: i + 1, slide: p.slide, step: p.step, mode: p.mode, jpegBytes: p.jpegBytes, layered: p.layered, ...checked[i]! })),
    }
    writeFileSync(resolve(repoRoot, `exports/${name}.report.json`), JSON.stringify(report, null, 2))
    return { passed, report, text: describe(report) }
  } finally {
    await flat.close()
    await sharp.close()
    rmSync(tmp, { recursive: true, force: true })
  }
}

function pagesOf(deck: DeckListing, only?: string[]): { slide: string; step: string }[] {
  const out: { slide: string; step: string }[] = []
  for (const s of deck.slides) {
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

const size = (pages: Prepared[]) => pages.reduce((n, p) => n + p.pdf.length, 0)

// ---- one page ----

/** Pick layered if it matches the screenshot, else the plain-picture fallback. */
async function decide(sharp: Awaited<ReturnType<typeof openSession>>, deck: string, p: Prepared, quality: number, tmp: string): Promise<void> {
  p.mode = 'layered'
  await render(sharp, deck, p, quality)
  const layered = await rasterDiff(p.pdf, p, 1, tmp)
  p.layered = { worstTile: layered.worstTile, worstInk: layered.worstInk }
  if (!withinLimits(layered)) {
    p.mode = 'fallback'
    await render(sharp, deck, p, quality)
  }
}

async function render(sharp: Awaited<ReturnType<typeof openSession>>, deck: string, p: Prepared, quality: number): Promise<void> {
  await sharp.goto(deck, p.slide, p.step)
  if (p.mode === 'layered') await hideText(sharp.page, true)
  const jpeg = await sharp.page.screenshot({ type: 'jpeg', quality })
  if (p.mode === 'layered') await showText(sharp.page)
  p.jpegBytes = jpeg.length
  p.pdf = await assemble(p.textPdf, jpeg, p.mode)
}

/** Chromium's PDF of the slide with everything but text hidden: real fonts, selectable, links kept. */
async function printText(page: Page): Promise<Uint8Array> {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>('.slide *')) {
      if (getComputedStyle(el).getPropertyValue('-webkit-background-clip') === 'text') el.setAttribute('data-lab-cliptext', '')
    }
  })
  const style = await page.addStyleTag({
    content: `*, *::before, *::after { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background: none !important; box-shadow: none !important; border-color: transparent !important; outline: none !important; filter: none !important; text-shadow: none !important; }
      .slide img, .slide canvas, .slide video, .slide svg, .slide [data-pdf="picture"], .slide [data-pdf="picture"] * { visibility: hidden !important; }
      .slide [data-lab-cliptext] { -webkit-text-fill-color: #000 !important; color: #000 !important; }`,
  })
  await page.emulateMedia({ media: 'screen' }) // print as the screen looks: same layout, no print stylesheet surprises
  const pdf = await page.pdf({ width: '1920px', height: '1080px', margin: { top: '0', right: '0', bottom: '0', left: '0' }, printBackground: false })
  await style.evaluate((el) => (el as Element).remove())
  await page.evaluate(() => document.querySelectorAll('[data-lab-cliptext]').forEach((e) => e.removeAttribute('data-lab-cliptext')))
  const count = (await PDFDocument.load(pdf)).getPageCount()
  if (count !== 1) throw new LabError(`Printing a slide made ${count} pages; the slide must fit in 1920x1080.`)
  return pdf
}

/** Layered: picture under the text. Fallback: text first, the opaque picture over it (still selectable). */
async function assemble(textPdf: Uint8Array, jpeg: Buffer, mode: 'layered' | 'fallback'): Promise<Uint8Array> {
  const doc = await PDFDocument.load(textPdf)
  const page = doc.getPage(0)
  const { width, height } = page.getSize()
  const image = await doc.embedJpg(jpeg)
  const key = page.node.newXObject('SlideImage', image.ref)
  const stream = (ops: string) => doc.context.register(doc.context.stream(ops))
  page.node.normalize()
  const contents = page.node.Contents() as PDFArray
  contents.insert(0, stream('q')) // wrap what Chromium wrote so its transforms cannot leak into ours
  contents.push(stream('Q'))
  const picture = stream(`q ${width} 0 0 ${height} 0 0 cm /${key} Do Q`)
  if (mode === 'layered') contents.insert(0, picture)
  else contents.push(picture)
  return doc.save()
}

// ---- the self-check ----

async function rasterise(pdf: Uint8Array, pageNo: number, tmp: string): Promise<Image> {
  const file = join(tmp, 'check.pdf')
  writeFileSync(file, pdf)
  await run('pdftoppm', ['-f', String(pageNo), '-l', String(pageNo), '-singlefile', '-scale-to-x', '3840', '-scale-to-y', '2160', file, join(tmp, 'check')])
  // Rendered at the picture's own resolution so poppler does not resample it, then averaged down to stage pixels.
  return downscale(decodePpm(readFileSync(join(tmp, 'check.ppm'))), 2)
}

interface Check { worstTile: number; worstAt: { x: number; y: number }; worstInk: number }

const withinLimits = (c: Check) => c.worstTile <= MAX_TILE_DIFF && c.worstInk <= MAX_INK_DIFF

async function rasterDiff(pdf: Uint8Array, p: Prepared, pageNo: number, tmp: string): Promise<Check> {
  const r = await rasterise(pdf, pageNo, tmp)
  const d = compare(r, p.ref)
  return { worstTile: d.worstTile, worstAt: d.worstAt, worstInk: compareInk(r, p.ref, p.back).worstInk }
}

async function verify(pdf: Uint8Array, pages: Prepared[], tmp: string): Promise<Check[]> {
  const out: Check[] = []
  for (let i = 0; i < pages.length; i++) out.push(await rasterDiff(pdf, pages[i]!, i + 1, tmp))
  return out
}

async function requirePoppler(): Promise<void> {
  try {
    await run('pdftoppm', ['-v'])
  } catch {
    throw new LabError('pdftoppm is missing (needed for the export self-check).\n  Arch: sudo pacman -S poppler\n  Debian/Ubuntu: sudo apt install poppler-utils')
  }
}

function describe(r: ExportReport): string {
  const lines = [`export ${r.deck}: ${r.pages.length} pages, ${(r.bytes / 1e6).toFixed(2)} MB (limit ${r.maxMB}), JPEG q${r.quality}, ${(r.ms / 1000).toFixed(1)} s, ${r.renderer}`]
  for (const p of r.pages) {
    const failed = p.worstTile > MAX_TILE_DIFF || p.worstInk > MAX_INK_DIFF
    lines.push(`  ${String(p.page).padStart(2)}  ${`${p.slide}@${p.step}`.padEnd(28)} ${p.mode.padEnd(8)} worst tile ${p.worstTile}, ink ${p.worstInk}${failed ? '  FAILED' : ''}`)
  }
  lines.push(r.passed ? `pdf: ${r.file}` : 'NOT EXPORTED: a page differs from its screenshot, or the file is over the size limit.')
  lines.push(`report: exports/${r.deck}.report.json`)
  return lines.join('\n')
}
