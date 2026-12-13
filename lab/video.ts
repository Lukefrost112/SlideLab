import { spawn } from 'node:child_process'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { Browser, Page } from 'playwright'
import type { DeckListing } from '../src/core/types.ts'
import { problemLine } from '../src/core/problems.ts'
import { LabError } from './errors.ts'
import { audioSeconds, pathFor } from './ffmpeg.ts'
import type { Ffmpeg } from './ffmpeg.ts'
import { audioFilter, cut, findSounds, motionEnd, parseSize, planSteps, readTimings } from './video-plan.ts'
import type { PlanStep } from './video-plan.ts'

// lab video: a deck as an MP4. Frames come from the manual clock, one seek per frame, so the motion is exact whatever
// the speed of the machine. A step plays its motion to the end and then holds. While a still holds, the picture is
// not taken again (the same bytes are written again), which is what makes a long talk feasible.

export interface VideoOptions {
  baseUrl: string
  browser: Browser
  decks: DeckListing[]
  deck: string
  /** The deck's folder: video.json and audio/ are looked for here. */
  deckDir: string
  slides?: string[]
  fps?: number
  size?: string
  hold?: number
  from?: string
  to?: string
  out: string
  ffmpeg: Ffmpeg
  log?: (line: string) => void
}

export interface VideoReport {
  file: string
  seconds: number
  frames: number
  /** Pictures taken from the browser; the rest repeat a still. */
  captured: number
  width: number
  height: number
  fps: number
  steps: number
  /** Where each step starts, in frames, and the sound that starts there. */
  starts: { slide: string; step: string; frame: number; sound?: string }[]
  warnings: string[]
}

const QUALITY = 97

interface Encoder {
  proc: ChildProcessWithoutNullStreams
  done: Promise<void>
  write(b: Buffer): Promise<void>
  end(): Promise<void>
}

function startEncoder(ff: Ffmpeg, args: string[]): Encoder {
  const proc = spawn(ff.path, args, { stdio: ['pipe', 'pipe', 'pipe'] })
  let tail = ''
  proc.stderr.on('data', (d: Buffer) => (tail = (tail + d.toString()).slice(-2000)))
  proc.stdout.resume()
  let failed: Error | null = null
  const done = new Promise<void>((ok, fail) => {
    proc.on('error', (e) => fail(new LabError(`Cannot run ffmpeg (${ff.path}): ${e.message}`)))
    proc.on('close', (code) => (code === 0 ? ok() : fail(new LabError(`ffmpeg stopped with code ${code}:\n${tail.trim().split('\n').slice(-8).join('\n')}`))))
  })
  done.catch((e: Error) => (failed = e))
  proc.stdin.on('error', () => undefined) // the real reason comes from `done`
  return {
    proc,
    done,
    async write(b) {
      if (failed) throw failed
      if (!proc.stdin.write(b)) {
        await new Promise<void>((ok) => {
          const stop = () => {
            proc.stdin.off('drain', stop)
            proc.off('close', stop)
            ok()
          }
          proc.stdin.once('drain', stop)
          proc.once('close', stop)
        })
      }
      if (failed) throw failed
    },
    async end() {
      proc.stdin.end()
      await done
    },
  }
}

function runFfmpeg(ff: Ffmpeg, args: string[]): Promise<void> {
  const enc = startEncoder(ff, args)
  return enc.end()
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export async function renderVideo(o: VideoOptions): Promise<VideoReport> {
  const log = o.log ?? (() => undefined)
  const fps = o.fps ?? 60
  const size = parseSize(o.size)
  const deck = o.decks.find((d) => d.id === o.deck)
  if (!deck) throw new LabError(`No deck "${o.deck}". Decks: ${o.decks.map((d) => d.id).join(', ') || '(none)'}`)
  const bad = [...(deck.error ? [problemLine(deck.file ?? 'deck.ts', deck.error)] : []), ...deck.slides.filter((s) => s.error).map((s) => problemLine(s.file, s.error!))]
  if (bad.length) throw new LabError(`Not making a video of "${o.deck}": ${bad.length === 1 ? 'a file does not load' : `${bad.length} files do not load`}.\n  ${bad.join('\n  ')}\nFix ${bad.length === 1 ? 'it' : 'them'} first (npx lab list shows what is broken).`)
  const every = deck.slides.filter((s) => !s.hidden || o.slides?.includes(s.id)).map((s) => ({ id: s.id, steps: s.steps }))
  let slides = every
  if (o.slides) {
    for (const id of o.slides) if (!slides.some((s) => s.id === id)) throw new LabError(`No slide "${id}" in ${o.deck}. Slides: ${slides.map((s) => s.id).join(', ')}`)
    slides = slides.filter((s) => o.slides!.includes(s.id))
  }
  if (slides.length === 0) throw new LabError(`${o.deck} has no slides.`)

  const timings = readTimings(o.deckDir)
  const sounds = findSounds(o.deckDir, every) // sound for a slide that is left out is simply not used
  const lengths = new Map<string, number>()
  const seconds = (file: string) => {
    if (!lengths.has(file)) lengths.set(file, audioSeconds(o.ffmpeg, file))
    return lengths.get(file)!
  }
  const plan: PlanStep[] = cut(planSteps(slides, { hold: o.hold ?? 2.5, timings, sounds, seconds }), o.from, o.to)
  const warnings: string[] = []

  const out = resolve(o.out)
  mkdirSync(dirname(out), { recursive: true })
  const tag = `${process.pid}-${Date.now().toString(36)}`
  const partVideo = out.replace(/(\.mp4)?$/, `.${tag}.video.part.mp4`)
  const partFinal = out.replace(/(\.mp4)?$/, `.${tag}.part.mp4`)
  const hasSound = plan.some((p) => p.sound)

  const context = await o.browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: size.scale })
  const page: Page = await context.newPage()
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) problems.push(m.text())
  })
  let enc: Encoder | null = null
  // Ctrl-C or a kill: no half-written file stays behind.
  const tidy = () => {
    enc?.proc.kill('SIGKILL')
    for (const f of [partVideo, partFinal]) rmSync(f, { force: true })
    process.exit(130)
  }
  process.once('SIGINT', tidy)
  process.once('SIGTERM', tidy)
  try {
    await page.goto(`${o.baseUrl}/?mode=still&transitions`)
    await page.waitForFunction(() => typeof window.__lab !== 'undefined', undefined, { timeout: 30000 })

    enc = startEncoder(o.ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
      '-vf', `format=rgb24,scale=${size.width}:${size.height}:out_color_matrix=bt709:out_range=limited,format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'fast', '-crf', '19',
      '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-movflags', '+faststart',
      pathFor(o.ffmpeg, hasSound ? partVideo : partFinal),
    ])

    const dt = 1000 / fps
    const holdFrames = (s: number) => Math.ceil(s * fps - 1e-9)
    const starts: VideoReport['starts'] = []
    let frame = 0
    let captured = 0
    let last: Buffer | null = null
    const t0 = Date.now()
    let lastLog = 0
    const prof = { frame: 0, shot: 0, write: 0 }
    const plannedSeconds = plan.reduce((n, p) => n + (p.atLeast ?? p.hold), 0)
    let donePlanned = 0

    for (let i = 0; i < plan.length; i++) {
      const p = plan[i]!
      const startFrame = frame
      const tStart = startFrame * dt
      starts.push({ slide: p.slide, step: p.step, frame: startFrame, sound: p.sound?.file })
      const id = `${o.deck}/${p.slide}`
      if (i === 0) await page.evaluate(([s, st]) => window.__lab.play(s!, st!, true), [id, p.step])
      else {
        await page.evaluate((ms) => window.__lab.frame(ms), tStart) // the clock is where this step begins, then it moves
        await page.evaluate(([s, st]) => window.__lab.play(s!, st!, false), [id, p.step])
      }
      let q = await page.evaluate((ms) => window.__lab.frame(ms), tStart)
      const soundFrames = p.atLeast === null ? 0 : holdFrames(p.atLeast)
      let endsAt = motionEnd(tStart, q.at, tStart)
      const motion = () => Math.max(0, Math.ceil((endsAt - tStart) / dt - 1e-9))
      const end = () => (p.atLeast === null ? Math.max(1, motion() + holdFrames(p.hold)) : Math.max(1, soundFrames, motion()))
      if (p.atLeast !== null && motion() > soundFrames) warnings.push(`${p.slide}@${p.step}: the motion (${(motion() / fps).toFixed(1)} s) is longer than its sound (${p.atLeast.toFixed(1)} s); the step is as long as the motion.`)

      let same = 0
      for (let k = 0; k < end(); k++) {
        if (enc.proc.exitCode !== null) await enc.done
        if (k > 0) {
          const settled = same >= 2 && !q.ambient && q.at <= tStart + (k - 1) * dt
          if (settled && last) {
            await enc.write(last)
            frame++
            continue
          }
          const a0 = Date.now()
          q = await page.evaluate((ms) => window.__lab.frame(ms), tStart + k * dt)
          endsAt = motionEnd(endsAt, q.at, tStart + k * dt)
          prof.frame += Date.now() - a0
        }
        const b0 = Date.now()
        const shot = await page.screenshot({ type: 'jpeg', quality: QUALITY })
        prof.shot += Date.now() - b0
        captured++
        same = last && shot.equals(last) ? same + 1 : 0
        last = shot
        const c0 = Date.now()
        await enc.write(shot)
        prof.write += Date.now() - c0
        frame++
        const now = Date.now()
        if (now - lastLog > 2000) {
          lastLog = now
          const elapsed = (now - t0) / 1000
          const part = plannedSeconds > 0 ? Math.min(0.99, (donePlanned + Math.min(k / fps, p.atLeast ?? p.hold)) / plannedSeconds) : i / plan.length
          log(`  ${p.slide}@${p.step}  step ${i + 1}/${plan.length}  video ${fmt(frame / fps)}  ${captured} pictures taken, ${((captured / elapsed) | 0)}/s${frame > 0 ? `  about ${fmt(Math.max(0, elapsed / part - elapsed))} left` : ''}`)
        }
      }
      donePlanned += p.atLeast ?? p.hold
    }
    await enc.end()
    enc = null
    if (process.env.LAB_VIDEO_PROFILE) log(`  time in: clock ${prof.frame} ms, screenshots ${prof.shot} ms, encoder pipe ${prof.write} ms, for ${captured} pictures`)

    if (hasSound) {
      const files = starts.filter((s) => s.sound).map((s) => ({ file: s.sound!, frame: s.frame }))
      await runFfmpeg(o.ffmpeg, [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-i', pathFor(o.ffmpeg, partVideo),
        ...files.flatMap((f) => ['-i', pathFor(o.ffmpeg, f.file)]),
        '-filter_complex', audioFilter(files, fps),
        '-map', '0:v', '-map', '[mix]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
        '-movflags', '+faststart',
        pathFor(o.ffmpeg, partFinal),
      ])
    }
    if (problems.length) warnings.push(`the page reported ${problems.length} error${problems.length === 1 ? '' : 's'}: ${[...new Set(problems)].slice(0, 3).join(' | ')}`)
    renameSync(partFinal, out) // only a finished file gets the real name
    return { file: out, seconds: frame / fps, frames: frame, captured, width: size.width, height: size.height, fps, steps: plan.length, starts, warnings }
  } catch (e) {
    enc?.proc.kill('SIGKILL')
    throw e
  } finally {
    process.off('SIGINT', tidy)
    process.off('SIGTERM', tidy)
    await context.close().catch(() => undefined)
    for (const f of [partVideo, partFinal]) if (existsSync(f)) rmSync(f, { force: true })
  }
}
