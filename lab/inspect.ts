import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { Browser, Page } from 'playwright'
import type { DeckListing, ProbeElement, SlideReport } from '../src/core/types.ts'
import { hideText, openSession, showText } from './driver.ts'
import type { Session } from './driver.ts'
import { compare, decodePng, inkPixels, measureContrast } from './pixels.ts'
import type { Image } from './pixels.ts'
import { repoRoot } from './roots.ts'
import { evaluate } from './rules.ts'
import { resolveSlide } from './spec.ts'
import type { Spec } from './spec.ts'

// Look at a slide the way an agent needs to: a picture, a list of what is in it, and what is wrong.

export const labDir = resolve(repoRoot, '.lab')

export interface InspectOptions {
  baseUrl: string
  browser: Browser
  decks: DeckListing[]
  spec: Spec // spec.step: a step id, "all", or empty for the last step
}

export async function inspect(o: InspectOptions): Promise<SlideReport[]> {
  const { deck, slide } = resolveSlide(o.decks, o.spec)
  const steps = slide.steps
  const wanted = o.spec.step === 'all' ? steps.map((_, i) => i) : [stepIndex(steps, o.spec.step)]
  const session = await openSession(o.browser, o.baseUrl)
  try {
    // Visit order matters: seeing a step again after other steps is what exposes state that leaks between renders.
    const single = wanted[0]!
    const order = o.spec.step === 'all' ? [...wanted, ...[...wanted].reverse()] : steps.length > 1 ? [single, single === 0 ? 1 : single - 1, single] : [single, single]
    const first = new Map<number, Awaited<ReturnType<typeof visit>>>()
    const again = new Map<number, Image>()
    const history = new Map<number, Image>() // steps seen only to change the page's past
    for (const i of order) {
      if (!wanted.includes(i)) history.set(i, decodePng(await shot(session, deck.id, slide.id, steps[i]!)))
      else if (!first.has(i)) first.set(i, await visit(session, deck.id, slide.id, steps[i]!))
      else again.set(i, decodePng(await shot(session, deck.id, slide.id, steps[i]!)))
    }
    const reports: SlideReport[] = []
    for (const i of wanted) {
      const a = first.get(i)!
      const b = again.get(i)
      const prev = i > 0 ? (first.get(i - 1)?.image ?? history.get(i - 1)) : undefined
      const nonDeterministic = b ? compare(a.image, b) : undefined
      const unchanged = prev ? compare(a.image, prev) : undefined
      const gone = new Set<string>()
      for (const e of a.probe.elements) {
        if (e.kind !== 'text' && e.kind !== 'link') continue
        // Lines that show no ink at all: covered by something, or invisible.
        const lines = e.rects.filter((r) => r.w >= 20 && r.x < 1900 && r.y < 1060 && r.x + r.w > 0 && r.y + r.h > 0)
        const hidden = e.alpha < 0.05 || e.gradientText ? 0 : lines.filter((r) => inkPixels(a.image, a.backdrop, r) === 0).length
        if (hidden > 0) e.hidden = { lines: hidden, of: lines.length }
        if (e.masked && hidden > 0 && hidden === lines.length) gone.add(e.ref) // a mask hides all of it: not on the slide at this step
        if (e.gradientText || !e.color) continue
        const rgb = (e.color.match(/\d+/g) ?? []).map(Number) as [number, number, number]
        e.contrast = Math.round(measureContrast(a.backdrop, e.rects, rgb, e.alpha, a.image) * 10) / 10
      }
      const elements = a.probe.elements.filter((e) => !gone.has(e.ref))
      const issues = evaluate({
        probe: { ...a.probe, elements },
        console: a.console,
        failedRequests: session.failedRequests,
        blockedOutside: session.blockedOutside,
        nonDeterministic: nonDeterministic && nonDeterministic.differing > 50 ? nonDeterministic : undefined,
        realTime: a.later && a.later.differing > 50 ? a.later : undefined,
        unchanged: unchanged && unchanged.differing < 20 ? { previous: steps[i - 1]! } : undefined,
      })
      const rel = `.lab/inspect/${deck.id}/${slide.id}@${steps[i]}`
      const report: SlideReport = {
        deck: deck.id,
        slide: slide.id,
        step: steps[i]!,
        stepIndex: i,
        steps,
        file: slide.file,
        absFile: slide.absFile,
        image: `${rel}.png`,
        notes: slide.notes,
        elements: elements.map(({ parent, rects, ink, frame, stack, stroked, rotated, distorted, order, hidden, fonts, masked, leaf, allow, alpha, gradientText, clipped, missingAlt, ...info }) => ({
          ...info,
          ...(fonts && fonts.some((f) => f.glyphs > 0) ? { rendered: fonts.filter((f) => f.glyphs > 0).map((f) => f.family) } : {}),
        })),
        scenes: a.probe.scenes,
        issues,
        console: a.console,
        timing: { readyMs: a.readyMs },
      }
      write(`${rel}.png`, a.png)
      write(`${rel}.json`, Buffer.from(JSON.stringify(report, null, 2)))
      reports.push(report)
    }
    return reports
  } finally {
    await session.close()
  }
}

function stepIndex(steps: string[], id?: string): number {
  if (!id) return steps.length - 1
  const i = steps.indexOf(id)
  if (i < 0) throw new Error(`No step "${id}". Steps: ${steps.join(', ')}`)
  return i
}

async function shot(s: Session, deck: string, slide: string, step: string): Promise<Buffer> {
  await s.goto(deck, slide, step)
  return s.png()
}

async function visit(s: Session, deck: string, slide: string, step: string) {
  const readyMs = await s.goto(deck, slide, step)
  const messages = s.takeConsole()
  const probe = await s.probe()
  const png = await s.png()
  await hideText(s.page, { noShadows: true })
  const backdrop = decodePng(await s.png())
  await showText(s.page)
  await addFonts(s.page, probe.elements)
  // A slide that follows real time (setInterval, Date.now, an animation outside the lab clock) is not a still:
  // look again after a real pause, with the lab clock standing still.
  await s.page.waitForTimeout(600)
  const image = decodePng(png)
  const later = compare(image, decodePng(await s.png()))
  return { readyMs, console: messages, probe, png, image, backdrop, later }
}

/** Ask Chromium which fonts it really used for each text element (the CSS says what was asked for, not what came out). */
async function addFonts(page: Page, elements: ProbeElement[]): Promise<void> {
  const named = (e: ProbeElement) => (e.kind === 'text' || e.kind === 'link') && !!e.stack?.some((f) => f && !/^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|-apple-system|blinkmacsystemfont|emoji|math|fangsong|inherit|initial|arial|helvetica|times new roman|courier new)$/i.test(f))
  const todo = elements.filter(named)
  if (todo.length === 0) return
  const cdp = await page.context().newCDPSession(page)
  try {
    await cdp.send('DOM.enable')
    await cdp.send('CSS.enable')
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
    for (const e of todo) {
      try {
        const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-lab-ref="${e.ref}"]` })
        if (!nodeId) continue
        const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
        e.fonts = fonts.map((f) => ({ family: f.familyName, custom: f.isCustomFont, glyphs: f.glyphCount }))
      } catch {
        // an element that went away between probe and now: no font information, no verdict
      }
    }
  } finally {
    await cdp.detach().catch(() => undefined)
  }
}

function write(rel: string, data: Buffer): void {
  const file = resolve(repoRoot, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data)
}
