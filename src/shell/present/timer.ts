// The presenter's clock and pace. Pure, so the arithmetic can be tested.

const two = (n: number) => String(n).padStart(2, '0')

/** 3725000 -> "1:02:05"; 65000 -> "01:05". */
export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  return h > 0 ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`
}

export interface Pace {
  /** Time the talk should have taken by the end of this slide. */
  due: number
  /** Positive: running over. Negative: ahead. */
  over: number
  /** What to show a person: "2:10 behind", "on time", "0:40 ahead". */
  label: string
  state: 'ahead' | 'on-time' | 'behind' | 'none'
}

/**
 * Each slide gets an equal share of the talk's length. By the end of slide `index` (from 0) of `count`, `due` is that many shares.
 * Within ten seconds counts as on time.
 */
export function pace(elapsedMs: number, targetMs: number, index: number, count: number): Pace {
  if (!(targetMs > 0) || count <= 0) return { due: 0, over: 0, label: '', state: 'none' }
  const due = (targetMs * (index + 1)) / count
  const over = elapsedMs - due
  if (Math.abs(over) < 10_000) return { due, over, label: 'on time', state: 'on-time' }
  return over > 0 ? { due, over, label: `${formatElapsed(over)} behind`, state: 'behind' } : { due, over, label: `${formatElapsed(-over)} ahead`, state: 'ahead' }
}

export interface TimerState {
  running: boolean
  /** Time on the clock, counted only while the presenter window was ticking. */
  carried: number
  /** When the last tick happened (wall clock, ms). */
  beat: number
  /** Time spent on each slide, by slide id. */
  slideMs: Record<string, number>
}

export const freshTimer = (): TimerState => ({ running: false, carried: 0, beat: 0, slideMs: {} })

/** Longest gap between two ticks that counts as time spent. A longer one is a sleeping laptop or a crash: it is not time on the talk. */
export const MAX_GAP = 20_000

/** Move the clock to `now`. While running, the time since the last tick goes to the total and to the slide on show. */
export function tick(t: TimerState, now: number, slide: string | null): TimerState {
  if (!t.running) return { ...t, beat: now }
  const gap = t.beat > 0 ? now - t.beat : 0
  const add = gap > 0 && gap <= MAX_GAP ? gap : 0
  const slideMs = slide && add ? { ...t.slideMs, [slide]: (t.slideMs[slide] ?? 0) + add } : t.slideMs
  return { ...t, carried: t.carried + add, beat: now, slideMs }
}

export const startTimer = (t: TimerState, now: number): TimerState => ({ ...t, running: true, beat: now })
export const pauseTimer = (t: TimerState, now: number, slide: string | null): TimerState => ({ ...tick(t, now, slide), running: false })

/** Which slides a jump box finds: a number is a position (1-based), words are matched against titles and ids. Best matches first. */
export function findSlides(slides: { id: string; title: string }[], query: string): number[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  if (/^\d+$/.test(q)) {
    const n = Number(q) - 1
    return n >= 0 && n < slides.length ? [n] : []
  }
  const score = (s: { id: string; title: string }) => {
    const t = s.title.toLowerCase()
    const id = s.id.toLowerCase()
    return t.startsWith(q) || id.startsWith(q) ? 0 : t.includes(q) || id.includes(q) ? 1 : -1
  }
  return slides.map((s, i) => ({ i, k: score(s) })).filter((x) => x.k >= 0).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.i)
}
