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
    if (textual(e) && e.font && e.font.size < MIN_FONT) {
      flag('font-too-small', 'error', e, `${at(e)} is ${e.font.size}px (minimum ${MIN_FONT}px)`, 'Use a larger text token.')
    }
    if (textual(e) && e.contrast !== undefined && e.contrast < 4.5) {
      const bad = e.contrast < 3
      flag('contrast', bad ? 'error' : 'warn', e, `${at(e)} has contrast ${e.contrast.toFixed(1)}:1 against what is behind it (needs ${bad ? 3 : 4.5})`, 'Change the text colour or the background behind it.')
    }
    if (e.missingAlt) flag('missing-alt', 'error', e, `Image ${at(e)} has no alt attribute`, 'Add alt="description", or alt="" if it is decoration.')
    if (e.gradientText) issues.push({ level: 'info', rule: 'contrast', message: `${label(e)} is gradient text: contrast not measured`, refs: [e.ref] })
  }

  overlaps(elements, flag)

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
  const lines = (e: ProbeElement) => (e.kind === 'math' ? [e.box] : e.rects)
  const related = (a: ProbeElement, b: ProbeElement) => chain(elements, a).includes(b.ref) || chain(elements, b).includes(a.ref)
  let reported = 0
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j < words.length; j++) {
      const a = words[i]!
      const b = words[j]!
      if (reported >= 10 || related(a, b)) continue
      const hit = lines(a).some((p) => lines(b).some((q) => Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) > 2 && Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) > 2))
      if (hit) {
        reported++
        const owner = b.allow.includes('text-overlap') ? b : a // either side can opt out
        flag('text-overlap', 'error', owner, `${label(a)} overlaps ${label(b)} (${a.src})`, 'Move one of them or give them separate space.', [owner === a ? b.ref : a.ref])
      }
    }
  }
}

function chain(all: ProbeElement[], e: ProbeElement): string[] {
  const out: string[] = []
  for (let p = e.parent; p; p = all.find((x) => x.ref === p)?.parent ?? null) out.push(p)
  return out
}
