import type { Box, ElementInfo, Issue, ProbeElement, SlideProbe } from '../src/core/types.ts'

// The inspect rules. Pure functions of what the page and the pixels reported.

const STAGE = { w: 1920, h: 1080 }
const SAFE = 64
const MIN_FONT = 24
type Flag = (rule: string, level: Issue['level'], e: ProbeElement, message: string, fix?: string, others?: string[]) => void
const textual = (e: ProbeElement) => e.kind === 'text' || e.kind === 'link'

export interface RuleInput {
  probe: SlideProbe
  console: { type: string; text: string }[]
  failedRequests: string[]
  blockedOutside: string[]
  nonDeterministic?: { worstTile: number; differing: number }
  unchanged?: { previous: string }
  realTime?: { worstTile: number; differing: number }
}

export function evaluate(input: RuleInput): Issue[] {
  const { elements } = input.probe
  const issues: Issue[] = []
  const optOuts = new Map<string, string[]>()

  // An element can opt out of a rule; we still list the opt-out so it is not silent.
  const flag: Flag = (rule, level, e, message, fix, others = []) => {
    if (e.allow.includes(rule)) {
      optOuts.set(rule, [...(optOuts.get(rule) ?? []), e.ref])
      return
    }
    issues.push({ level, rule, message, refs: [e.ref, ...others], fix })
  }
  const at = (e: ProbeElement) => `${label(e)} at ${e.src || 'unknown source'}`

  for (const e of elements) {
    const b = e.box
    const offBy = Math.max(-b.x, -b.y, b.x + b.w - STAGE.w, b.y + b.h - STAGE.h)
    const off = e.kind !== 'shape' && offBy > 2
    if (off) flag('off-stage', 'error', e, `${at(e)} extends ${Math.round(offBy)}px past the stage edge`, 'Move or resize it inside 1920x1080.')

    if (!off && e.kind !== 'shape' && !bleedsOrInside(b, textual(e) || e.kind === 'math')) {
      flag('outside-safe-area', 'warn', e, `${at(e)} is inside the ${SAFE}px margin`, `Keep content ${SAFE}px from the edges (unless it deliberately bleeds off).`)
    }
    if (e.clipped) flag('text-clipped', 'error', e, `${at(e)} is cut off by ${e.clipped}px by a container with overflow`, 'Give the container room, shorten the text, or lower the font size.')
    if ((textual(e) || e.kind === 'math') && e.font && e.font.size < MIN_FONT) {
      flag('font-too-small', 'error', e, `${at(e)} is ${e.font.size}px (minimum ${MIN_FONT}px)`, 'Use a larger text token.')
    }
    // Text with no ink under another element: that is the finding. Its contrast against whatever it is under means nothing.
    const by = textual(e) && e.hidden && e.hidden.lines > 0 ? coveredBy(elements, e) : undefined
    if (textual(e) && !by && e.contrast !== undefined && e.contrast < 4.5) {
      const bad = e.contrast < 3
      flag('contrast', bad ? 'error' : 'warn', e, `${at(e)} has contrast ${e.contrast.toFixed(1)}:1 against what is behind it (needs ${bad ? 3 : 4.5})`, 'Change the text colour or the background behind it.')
    }
    if (e.distorted) {
      const bad = e.distorted >= 0.1
      flag('image-distorted', bad ? 'error' : 'warn', e, `${at(e)} is stretched: shown ${Math.round(e.distorted * 100)}% off its own aspect ratio`, 'Give it the right width and height, or use object-fit: cover or contain.')
    }
    if (e.hidden && e.hidden.lines > 0 && (by || !(e.contrast !== undefined && e.contrast < 3))) {
      flag('text-covered', 'error', e, `${at(e)}: ${e.hidden.lines === e.hidden.of ? 'all' : `${e.hidden.lines} of ${e.hidden.of}`} line(s) show no ink at all${by ? `, covered by ${label(by)} at ${by.src || 'unknown source'}` : ''}`, 'Move it out from under the other element, or raise its z-index.')
    }
    if (e.missingAlt) flag('missing-alt', 'error', e, `Image ${at(e)} has no alt attribute`, 'Add alt="description", or alt="" if it is decoration.')
    if (e.gradientText) issues.push({ level: 'info', rule: 'contrast', message: `${label(e)} is gradient text: contrast not measured`, refs: [e.ref] })
  }

  overlaps(elements, flag)
  spills(elements, flag)
  fonts(elements, flag, issues)

  const failed = new Set<string>()
  for (const f of input.probe.failedAssets) failed.add(`${f.name}${f.error ? ` (${f.error})` : ''}`)
  for (const u of [...input.failedRequests, ...input.blockedOutside]) failed.add(u.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/, ''))
  for (const f of failed) {
    issues.push({ level: 'error', rule: 'asset-failed', message: `Could not load ${f}`, refs: [], fix: 'Check the path. Assets must be local files: nothing is fetched from the internet.' })
  }
  for (const m of input.console) {
    issues.push({ level: m.type === 'error' ? 'error' : 'warn', rule: 'console-error', message: `console ${m.type}: ${m.text.split('\n')[0]!.slice(0, 200)}`, refs: [] })
  }
  if (input.unchanged) {
    issues.push({ level: 'error', rule: 'step-no-change', message: `Looks the same as step "${input.unchanged.previous}"`, refs: [], fix: 'Make this step change something visible, or remove the step.' })
  }
  if (input.nonDeterministic) {
    const n = input.nonDeterministic
    issues.push({
      level: 'error',
      rule: 'not-deterministic',
      message: `Rendering it again gave a different picture (worst 24px tile off by ${n.worstTile}, ${n.differing} pixels)`,
      refs: [],
      fix: 'Time and randomness must come from the lab clock: no Date.now(), Math.random(), setTimeout, requestAnimationFrame. Use useClock() and random(seed).',
    })
  }
  if (input.realTime) {
    issues.push({
      level: 'error',
      rule: 'not-deterministic',
      message: `The slide changed by itself 600 ms after it was ready, with the lab clock standing still (worst 24px tile off by ${input.realTime.worstTile}, ${input.realTime.differing} pixels): it follows real time`,
      refs: [],
      fix: 'Something runs on the real clock: setInterval, setTimeout, Date.now(), a CSS animation the lab cannot seek, a video. Use useClock() or useStepValue.',
    })
  }
  for (const [rule, refs] of optOuts) {
    issues.push({ level: 'info', rule, message: `opted out with data-lab-allow on ${refs.join(', ')}`, refs })
  }
  return issues
}

function label(e: ElementInfo): string {
  return `${e.ref} ${e.kind}${e.text ? ` "${e.text.slice(0, 40)}"` : ''}`
}

/** Inside the safe area, or reaching the stage edge on purpose (a bleed). Text never counts as a bleed. */
function bleedsOrInside(b: Box, strict: boolean): boolean {
  const sides = [
    [b.x, SAFE],
    [b.y, SAFE],
    [STAGE.w - (b.x + b.w), SAFE],
    [STAGE.h - (b.y + b.h), SAFE],
  ] as const
  return sides.every(([gap, safe]) => gap >= safe - 1 || (!strict && gap <= 2))
}

function overlaps(elements: ProbeElement[], flag: Flag): void {
  const words = elements.filter((e) => textual(e) || e.kind === 'math')
  const lines = (e: ProbeElement) => (e.kind === 'math' ? [e.box] : (e.ink ?? e.rects))
  const related = (a: ProbeElement, b: ProbeElement) => chain(elements, a).includes(b.ref) || chain(elements, b).includes(a.ref)
  // One issue per element: "e14 overlaps e15, e18, e19", not three.
  const hits = new Map<string, { a: ProbeElement; others: ProbeElement[] }>()
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j < words.length; j++) {
      const a = words[i]!
      const b = words[j]!
      if (related(a, b)) continue
      const hit = lines(a).some((p) => lines(b).some((q) => Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) > 2 && Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) > 2))
      if (hit) hits.set(a.ref, { a, others: [...(hits.get(a.ref)?.others ?? []), b] })
    }
  }
  let reported = 0
  for (const { a, others } of hits.values()) {
    if (reported++ >= 10) break
    const ok = others.filter((b) => !b.allow.includes('text-overlap'))
    const owner = a.allow.includes('text-overlap') ? a : null // either side can opt out
    if (owner) {
      flag('text-overlap', 'error', owner, '')
      continue
    }
    if (ok.length === 0) {
      flag('text-overlap', 'error', others[0]!, '')
      continue
    }
    // Slanted text only has a bounding box here, which is bigger than the text: look at the picture before believing it.
    const slanted = a.rotated || ok.some((b) => b.rotated)
    flag('text-overlap', slanted ? 'warn' : 'error', a, `${label(a)} ${slanted ? 'may overlap (rotated text, bounding boxes touch)' : 'overlaps'} ${ok.map(label).join(', ')} (${a.src})`, 'Move one of them or give them separate space.', ok.map((b) => b.ref))
  }
}

function chain(all: ProbeElement[], e: ProbeElement): string[] {
  const out: string[] = []
  for (let p = e.parent; p; p = all.find((x) => x.ref === p)?.parent ?? null) out.push(p)
  return out
}

/** The element painted after (above) `e` that sits over its first hidden line, if one can be named. */
function coveredBy(all: ProbeElement[], e: ProbeElement): ProbeElement | undefined {
  const at = e.rects[0]
  if (!at) return undefined
  const cx = at.x + at.w / 2
  const cy = at.y + at.h / 2
  const mine = new Set([e.ref, ...chain(all, e)])
  for (const o of all.slice(all.indexOf(e) + 1).reverse()) {
    if (mine.has(o.ref) || chain(all, o).includes(e.ref)) continue
    if (o.kind === 'text' || o.kind === 'link' || o.kind === 'math') continue
    if (cx >= o.box.x && cx <= o.box.x + o.box.w && cy >= o.box.y && cy <= o.box.y + o.box.h) return o
  }
  return undefined
}

/**
 * Text that leaves the card it sits in. The card is the nearest element, the text's own or an ancestor, that paints a
 * background or border and contains the start of the text (so a badge hung on purpose over an edge is not one),
 * and is not the page itself. Spilling means a line's glyphs go 6 px or more beyond it. Clipped text is text-clipped instead.
 */
function spills(all: ProbeElement[], flag: Flag): void {
  for (const e of all) {
    if (!textual(e) || e.clipped || e.rotated) continue
    const lines = e.ink ?? e.rects
    const first = lines[0]
    if (!first) continue
    const card = [e, ...chain(all, e).flatMap((r) => all.find((x) => x.ref === r) ?? [])].find((c) => {
      const f = c.frame
      return f && f.w * f.h < 0.85 * STAGE.w * STAGE.h && first.x >= f.x - 2 && first.y >= f.y - 2 && first.x + 1 <= f.x + f.w && first.y + 1 <= f.y + f.h
    })
    const f = card?.frame
    if (!card || !f) continue
    const over = Math.max(...lines.map((l) => Math.max(f.x - l.x, l.x + l.w - (f.x + f.w), f.y - l.y, l.y + l.h - (f.y + f.h))))
    if (over >= 6) {
      flag('text-spills', 'error', e, `${label(e)} at ${e.src || 'unknown source'} runs ${Math.round(over)}px outside ${card === e ? 'its own box' : `${label(card)}`} that it sits in`, 'Make the card bigger, shorten the text, or lower the font size.', card === e ? [] : [card.ref])
    }
  }
}

const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|-apple-system|blinkmacsystemfont|emoji|math|fangsong|inherit|initial|arial|helvetica|times new roman|courier new)$/i
const same = (a: string, b: string) => {
  const x = a.toLowerCase().replace(/[^a-z0-9]/g, '')
  const y = b.toLowerCase().replace(/[^a-z0-9]/g, '')
  return x.length > 0 && y.length > 0 && (x.includes(y) || y.includes(x))
}

/** Asked for a font that is not there: the page shows (and the PDF embeds) whatever the system picked. */
function fonts(all: ProbeElement[], flag: Flag, issues: Issue[]): void {
  const partial = new Map<string, string[]>()
  for (const e of all) {
    if (!(textual(e)) || !e.stack || !e.fonts || e.fonts.length === 0) continue
    const named = e.stack.filter((f) => f && !GENERIC.test(f))
    if (named.length === 0) continue
    const used = e.fonts.filter((f) => f.glyphs > 0)
    const matches = (f: { family: string; custom: boolean }) => f.custom || named.some((n) => same(n, f.family))
    if (used.length > 0 && !used.some(matches)) {
      flag('font-fallback', 'error', e, `${label(e)} at ${e.src || 'unknown source'} asks for ${named.map((n) => `"${n}"`).join(', ')}, which is not available: it is drawn in ${used.map((f) => f.family).join(', ')}`, 'Load the font (@font-face, or a fontsource import) or name one that exists. The PDF embeds what was drawn, not what was asked for.')
    } else {
      if (e.leaf) for (const f of used.filter((u) => !matches(u))) partial.set(f.family, [...(partial.get(f.family) ?? []), e.ref])
    }
  }
  for (const [family, refs] of partial) {
    issues.push({ level: 'info', rule: 'font-fallback', message: `some characters in ${refs.join(', ')} are drawn in ${family}, because the requested font has no glyph for them`, refs })
  }
}
