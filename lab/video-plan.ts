import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LabError } from './errors.ts'

// What goes into a video, decided before any frame is drawn: which steps, how long each holds, which sound plays where.
// Pure functions and file reading only, so they can be tested without a browser.

export interface PlanSlide { id: string; steps: string[] }

export interface Timings {
  hold?: number
  /** seconds per step: `slide: 4` for every step of the slide, or `slide: { step: 4 }` */
  steps: Record<string, number | Record<string, number>>
}

export interface Sound { file: string; seconds: number }

export interface PlanStep {
  slide: string
  step: string
  /** Seconds the step is held after its motion has ended (no sound). */
  hold: number
  /** The step lasts at least this long: the length of its sound (or its share of the slide's sound). */
  atLeast: number | null
  /** A sound that starts with this step. */
  sound: Sound | null
}

const AUDIO = /\.(m4a|mp3|wav|aac|ogg|opus|flac)$/i

export function parseTimings(text: string, file = 'video.json'): Timings {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (e) {
    throw new LabError(`${file} is not valid JSON: ${(e as Error).message}`)
  }
  const bad = (what: string): never => {
    throw new LabError(`${file}: ${what}. Example: { "hold": 2.5, "steps": { "intro": 4, "numbers": { "first": 3, "second": 6 } } }`)
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return bad('the file must be an object')
  const o = raw as Record<string, unknown>
  const seconds = (v: unknown, where: string): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : bad(`${where} must be a number of seconds, 0 or more`))
  const out: Timings = { steps: {} }
  for (const k of Object.keys(o)) if (k !== 'hold' && k !== 'steps') bad(`unknown key "${k}" (known: hold, steps)`)
  if (o.hold !== undefined) out.hold = seconds(o.hold, '"hold"')
  const steps = o.steps ?? {}
  if (typeof steps !== 'object' || steps === null || Array.isArray(steps)) return bad('"steps" must be an object')
  for (const [slide, v] of Object.entries(steps)) {
    if (typeof v === 'number') out.steps[slide] = seconds(v, `"steps.${slide}"`)
    else if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      out.steps[slide] = Object.fromEntries(Object.entries(v).map(([step, n]) => [step, seconds(n, `"steps.${slide}.${step}"`)]))
    } else bad(`"steps.${slide}" must be a number or an object of steps`)
  }
  return out
}

export function readTimings(deckDir: string): Timings | null {
  const file = join(deckDir, 'video.json')
  return existsSync(file) ? parseTimings(readFileSync(file, 'utf8'), 'video.json') : null
}

/** `audio/<slide>.mp3` and `audio/<slide>.<step>.wav`: which file belongs to which slide or step. */
export function findSounds(deckDir: string, slides: PlanSlide[]): { slide: Map<string, string>; step: Map<string, string> } {
  const dir = join(deckDir, 'audio')
  const out = { slide: new Map<string, string>(), step: new Map<string, string>() }
  if (!existsSync(dir)) return out
  const files = readdirSync(dir).filter((f) => AUDIO.test(f)).sort()
  const known = new Set(slides.map((s) => s.id))
  for (const f of files) {
    const base = f.replace(AUDIO, '')
    const dot = base.indexOf('.')
    const slide = dot < 0 ? base : base.slice(0, dot)
    const step = dot < 0 ? null : base.slice(dot + 1)
    const s = slides.find((x) => x.id === slide)
    if (!known.has(slide)) throw new LabError(`audio/${f}: there is no slide "${slide}" in this deck (slides: ${slides.map((x) => x.id).join(', ')})`)
    if (step !== null && !s!.steps.includes(step)) throw new LabError(`audio/${f}: slide "${slide}" has no step "${step}" (steps: ${s!.steps.join(', ')})`)
    const map = step === null ? out.slide : out.step
    const key = step === null ? slide : `${slide}.${step}`
    if (map.has(key)) throw new LabError(`Two sound files for ${step === null ? `slide "${slide}"` : `${slide}.${step}`}: ${map.get(key)} and audio/${f}. Keep one.`)
    map.set(key, join(dir, f))
  }
  return out
}

function stepSeconds(t: Timings | null, slide: string, step: string): number | null {
  const v = t?.steps[slide]
  if (v === undefined) return null
  if (typeof v === 'number') return v
  return v[step] ?? null
}

/**
 * One entry per step, in deck order. Sound decides how long a step lasts; without it the step plays its motion and holds.
 * A slide with one sound file: the file starts with the slide and its length is split over the steps, by the numbers in
 * the timing file if it has them for every step, else evenly. A slide with sound per step: each step lasts as long as its sound.
 */
export function planSteps(slides: PlanSlide[], o: { hold: number; timings: Timings | null; sounds: { slide: Map<string, string>; step: Map<string, string> }; seconds: (file: string) => number }): PlanStep[] {
  const plan: PlanStep[] = []
  for (const s of slides) {
    const whole = o.sounds.slide.get(s.id)
    const own = s.steps.filter((st) => o.sounds.step.has(`${s.id}.${st}`))
    if (whole && own.length > 0) {
      throw new LabError(`Slide "${s.id}" has a sound for the whole slide (${whole}) and for steps (${own.join(', ')}). Use one or the other.`)
    }
    const wholeSeconds = whole ? o.seconds(whole) : 0
    const given = s.steps.map((st) => stepSeconds(o.timings, s.id, st))
    const weights = given.every((g) => g !== null && g > 0) ? (given as number[]) : s.steps.map(() => 1)
    const total = weights.reduce((a, b) => a + b, 0)
    s.steps.forEach((st, i) => {
      const file = o.sounds.step.get(`${s.id}.${st}`)
      if (file) plan.push({ slide: s.id, step: st, hold: 0, atLeast: o.seconds(file), sound: { file, seconds: o.seconds(file) } })
      else if (whole) {
        plan.push({ slide: s.id, step: st, hold: 0, atLeast: (wholeSeconds * weights[i]!) / total, sound: i === 0 ? { file: whole, seconds: wholeSeconds } : null })
      } else plan.push({ slide: s.id, step: st, hold: given[i] ?? o.timings?.hold ?? o.hold, atLeast: null, sound: null })
    })
  }
  return plan
}

/** Keep the steps from `from` to `to` (both inclusive), each `slide` or `slide@step`. */
export function cut(plan: PlanStep[], from?: string, to?: string): PlanStep[] {
  const find = (spec: string, last: boolean): number => {
    const [slide = '', step] = spec.split('@')
    const hits = plan.map((p, i) => ({ p, i })).filter(({ p }) => p.slide === slide && (step === undefined || p.step === step))
    if (hits.length === 0) throw new LabError(`No step "${spec}" in the video. Slides: ${[...new Set(plan.map((p) => p.slide))].join(', ')}`)
    return (last ? hits[hits.length - 1]! : hits[0]!).i
  }
  const a = from ? find(from, false) : 0
  const b = to ? find(to, true) : plan.length - 1
  if (b < a) throw new LabError(`--to ${to} comes before --from ${from}.`)
  return plan.slice(a, b + 1)
}

export const framesFor = (seconds: number, fps: number): number => Math.max(1, Math.ceil(seconds * fps - 1e-9))

export const SIZES: Record<string, number> = { '480p': 480, '720p': 720, '1080p': 1080, '1440p': 1440, '2160p': 2160, '4k': 2160 }

/** `720p` and friends: the factor the 1920x1080 stage is scaled by, and the size of the picture. Even numbers, as H.264 needs. */
export function parseSize(text: string | undefined): { scale: number; width: number; height: number } {
  const h = text === undefined ? 1080 : SIZES[text.toLowerCase()]
  if (!h) throw new LabError(`--size must be one of ${Object.keys(SIZES).join(', ')}, got "${text}"`)
  const scale = h / 1080
  return { scale, width: Math.round((1920 * scale) / 2) * 2, height: h }
}

/** The filter that places each sound at the frame its step starts on and mixes them (inputs 1.. of the second pass). */
export function audioFilter(starts: { file: string; frame: number }[], fps: number): string {
  const parts = starts.map((s, i) => {
    const ms = Math.round((s.frame / fps) * 1000)
    return `[${i + 1}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,adelay=${ms}|${ms}[a${i}]`
  })
  const labels = starts.map((_, i) => `[a${i}]`).join('')
  return `${parts.join(';')};${labels}amix=inputs=${starts.length}:normalize=0:duration=longest[mix]`
}

/**
 * When a step's own motion ends (ms), remembered from frame to frame. The clock's `quiet()` never answers a time before now: once
 * everything has finished it says "now". Only a time still ahead is news; taking "now" for an end would move the end along with the
 * frames, and a slide whose picture never rests (flowing particles) would be filmed for ever.
 */
export function motionEnd(known: number, quietAt: number, now: number): number {
  return quietAt > now + 1e-6 ? quietAt : Math.min(known, now)
}
