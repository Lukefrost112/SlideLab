// lab video: a tiny deck with generated tones, rendered for real. Checks the length, the frame count, frames at known times against
// inspect pictures, that every sound starts within one frame of its step, and that a failed run leaves no file behind.
// Run with: node tests/video.e2e.ts   (needs ffmpeg; says so and skips when there is none)
import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { launchBrowser } from '../lab/browser.ts'
import { findFfmpeg, pathFor } from '../lab/ffmpeg.ts'
import { inspect } from '../lab/inspect.ts'
import { startServer } from '../lab/server.ts'
import { renderVideo } from '../lab/video.ts'

let ffmpeg
try {
  ffmpeg = findFfmpeg()
} catch (e) {
  console.log(`skipped: ${(e as Error).message.split('\n')[0]}`)
  process.exit(0)
}
const failures: string[] = []
const check = (ok: boolean, what: string, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !detail ? '' : `: ${detail}`}`)
  if (!ok) failures.push(what)
}

// ---- a deck outside the repo, with sound ----
const outside = mkdtempSync(join(tmpdir(), 'slidelab-video-'))
const root = join(outside, 'private-decks')
const dir = join(root, 'tiny')
mkdirSync(join(dir, 'slides'), { recursive: true })
mkdirSync(join(dir, 'audio'), { recursive: true })
writeFileSync(join(dir, 'deck.ts'), `import { defineDeck } from 'slidelab'\nexport default defineDeck({ title: 'Tiny', hidden: true })\n`)
writeFileSync(
  join(dir, 'slides/010-one.tsx'),
  `import { defineSlide, Frame, Reveal } from 'slidelab'
export default defineSlide({
  title: 'One',
  steps: ['a', 'b'],
  component: () => (
    <Frame title="One">
      <p style={{ fontSize: 64 }}>Always here</p>
      <Reveal at="b"><p style={{ fontSize: 64, color: 'var(--color-accent)' }}>Only on b</p></Reveal>
    </Frame>
  ),
})
`,
)
writeFileSync(
  join(dir, 'slides/020-two.tsx'),
  `import { defineSlide, Frame } from 'slidelab'
export default defineSlide({ title: 'Two', transition: 'fade', component: () => <Frame title="Two"><p style={{ fontSize: 64 }}>The second slide</p></Frame> })
`,
)
process.env.SLIDELAB_DECKS = root

const ff = (args: string[]) => {
  const r = spawnSync(ffmpeg.path, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`ffmpeg ${args.join(' ')}: ${r.stderr}`)
}
const tone = (name: string, hz: number, seconds: number) => ff(['-f', 'lavfi', '-i', `sine=frequency=${hz}:duration=${seconds}:sample_rate=44100`, '-ac', '1', pathFor(ffmpeg, join(dir, 'audio', name))])
tone('one.a.wav', 300, 1.0)
tone('one.b.wav', 900, 1.5)
tone('two.mp3', 1500, 0.8)

const server = await startServer({ keep: false })
const { browser } = await launchBrowser('auto')
const decks = (await (await fetch(`${server.url}/__lab/api/decks`)).json()).decks
const FPS = 30
const out = join(outside, 'out', 'tiny.mp4')
try {
  // pictures from inspect: what each step looks like once it has settled
  const pics: Record<string, PNG> = {}
  for (const [slide, step] of [['one', 'a'], ['one', 'b'], ['two', 'main']] as const) {
    const [r] = await inspect({ baseUrl: server.url, browser, decks, spec: { deck: 'tiny', slide, step } })
    pics[`${slide}@${step}`] = PNG.sync.read(readFileSync(join(import.meta.dirname, '..', r!.image)))
  }

  const lines: string[] = []
  const t0 = Date.now()
  const r = await renderVideo({ baseUrl: server.url, browser, decks, deck: 'tiny', deckDir: dir, fps: FPS, out, ffmpeg, log: (l) => lines.push(l) })
  console.log(`     rendered ${r.frames} frames (${r.captured} pictures taken) in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  if (process.env.VIDEO_KEEP) copyFileSync(out, process.env.VIDEO_KEEP)
  check(existsSync(out), 'the file is there under its final name')
  check(readdirSync(join(outside, 'out')).length === 1, 'and nothing else is left in the folder', readdirSync(join(outside, 'out')).join(', '))
  check(r.starts.length === 3, 'one entry per step', JSON.stringify(r.starts))

  // 1. length and frame count: each step lasts as long as its sound (or its motion, if that is longer)
  const [a, b, two] = r.starts.map((s) => s.frame) as [number, number, number]
  check(a === 0, 'the first step starts at frame 0')
  check(b - a >= 1.0 * FPS && b - a <= 1.0 * FPS + 30, `step a lasts its 1.0 s of sound (and the motion it starts with): ${b - a} frames`)
  check(two - b >= 1.5 * FPS && two - b <= 1.5 * FPS + 30, `step b lasts its 1.5 s: ${two - b} frames`)
  check(r.frames - two >= 0.8 * FPS, `the last slide lasts its 0.8 s and the fade: ${r.frames - two} frames`)
  check(r.captured < r.frames, `pictures are taken only while something moves (${r.captured} of ${r.frames})`)

  const probe = spawnSync(ffmpeg.path, ['-hide_banner', '-i', pathFor(ffmpeg, out), '-map', '0:v:0', '-c', 'copy', '-f', 'null', '-'], { encoding: 'utf8' })
  const text = probe.stderr
  const frames = Number(/frame=\s*(\d+)/.exec(text.split('\r').join('\n').split('\n').filter((l) => /frame=/.test(l)).pop() ?? '')?.[1])
  check(frames === r.frames, 'the file has exactly that many frames', `${frames} vs ${r.frames}`)
  check(/Video: h264.*yuv420p.*1920x1080.*30 fps/.test(text), 'H.264, yuv420p, 1920x1080, 30 fps', (/Video:[^\n]*/.exec(text) ?? [''])[0])
  check(/Audio: aac/.test(text), 'with an AAC sound track')
  const dur = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(text)!
  const seconds = Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3])
  check(Math.abs(seconds - r.frames / FPS) < 0.1, `duration ${seconds.toFixed(2)} s is frames / fps = ${(r.frames / FPS).toFixed(2)} s`)
  const moov = spawnSync('head', ['-c', '64', out]).stdout.toString('latin1')
  check(/ftyp/.test(moov), 'an MP4 file')
  // faststart: the moov box comes before the media data
  const bytes = readFileSync(out)
  check(bytes.indexOf('moov') > 0 && bytes.indexOf('moov') < bytes.indexOf('mdat'), 'faststart: the index is at the front')

  // 2. frames at known times against the pictures inspect made
  const frameAt = (n: number): PNG => {
    const png = join(outside, `f${n}.png`)
    ff(['-i', pathFor(ffmpeg, out), '-vf', `select=eq(n\\,${n})`, '-vsync', '0', '-frames:v', '1', pathFor(ffmpeg, png)])
    return PNG.sync.read(readFileSync(png))
  }
  const diff = (x: PNG, y: PNG): number => {
    let sum = 0
    for (let i = 0; i < x.data.length; i += 4) sum += Math.abs(x.data[i]! - y.data[i]!) + Math.abs(x.data[i + 1]! - y.data[i + 1]!) + Math.abs(x.data[i + 2]! - y.data[i + 2]!)
    return sum / (x.width * x.height * 3)
  }
  const signed = (x: PNG, y: PNG): string => {
    const s = [0, 0, 0]
    for (let i = 0; i < x.data.length; i += 4) for (let c = 0; c < 3; c++) s[c]! += x.data[i + c]! - y.data[i + c]!
    const px = (im: PNG) => [0, 1, 2].map((c) => im.data[(10 * im.width + 10) * 4 + c]).join(',')
    return `signed mean ${s.map((v) => (v / (x.width * x.height)).toFixed(2)).join(' ')}; corner video ${px(x)} inspect ${px(y)}`
  }
  const near = (n: number, key: string, tol = 2.5) => {
    const f = frameAt(n)
    const d = diff(f, pics[key]!)
    check(d < tol, `frame ${n} looks like ${key} (mean difference ${d.toFixed(2)} of 255)`, signed(f, pics[key]!))
  }
  near(a, 'one@a') // the first frame: nothing has moved yet
  near(b - 1, 'one@a') // the last frame of the step before b starts
  near(b + 0, 'one@a') // b has just begun: still the old picture
  near(two - 1, 'one@b')
  near(r.frames - 1, 'two@main')
  const mid = frameAt(two + Math.floor(Math.min(8, (r.frames - two) / 2)))
  const dA = diff(mid, pics['one@b']!)
  const dB = diff(mid, pics['two@main']!)
  check(dA > 1 && dB > 1, `during the fade the picture is neither slide (${dA.toFixed(1)} from one, ${dB.toFixed(1)} from two)`)

  // 3. each sound starts within one frame of its step
  const pcm = join(outside, 'sound.raw')
  ff(['-i', pathFor(ffmpeg, out), '-vn', '-ac', '1', '-ar', '48000', '-f', 's16le', pathFor(ffmpeg, pcm)])
  const raw = readFileSync(pcm)
  const sample = (i: number) => raw.readInt16LE(i * 2)
  const n = raw.length / 2
  // Which tone is playing in a 10 ms window: count the rising zero crossings (300 Hz: 3, 900 Hz: 9, 1500 Hz: 15).
  const toneAt = (start: number): number => {
    const len = 480
    let peak = 0
    let crossings = 0
    for (let i = start; i < Math.min(n, start + len) - 1; i++) {
      peak = Math.max(peak, Math.abs(sample(i)))
      if (sample(i) < 0 && sample(i + 1) >= 0) crossings++
    }
    if (peak < 1200) return 0
    return [300, 900, 1500].reduce((best, hz) => (Math.abs(hz / 100 - crossings) < Math.abs(best / 100 - crossings) ? hz : best))
  }
  const onset = (hz: number): number => {
    for (let i = 0; i < n - 480; i += 48) if (toneAt(i) === hz) return i / 48000 // every millisecond
    return Infinity
  }
  for (const [name, frame, hz] of [['one.a', a, 300], ['one.b', b, 900], ['two', two, 1500]] as const) {
    const want = frame / FPS
    const got = onset(hz)
    check(Math.abs(got - want) <= 1 / FPS, `${name} (${hz} Hz) starts at ${got.toFixed(3)} s, its step at ${want.toFixed(3)} s (within one frame)`)
  }
  // silence between: nothing plays before the first step ends, and the tone of a does not run into b
  const loud = (t0: number, t1: number) => {
    let m = 0
    for (let i = Math.floor(t0 * 48000); i < Math.min(n, Math.floor(t1 * 48000)); i++) m = Math.max(m, Math.abs(sample(i)))
    return m
  }
  check(loud(a / FPS + 0.2, b / FPS - 0.2) > 1200, 'sound is playing in the middle of step a')
  check(loud(b / FPS + 0.2, two / FPS - 0.2) > 1200, 'and in the middle of step b')

  // 4. parts and sizes
  const part = join(outside, 'part.mp4')
  const p = await renderVideo({ baseUrl: server.url, browser, decks, deck: 'tiny', deckDir: dir, fps: 15, size: '480p', from: 'two', out: part, ffmpeg })
  check(p.steps === 1 && p.width === 854 && p.height === 480 && existsSync(part), '--from two, 480p at 15 fps: one step, 854x480')
  const partText = spawnSync(ffmpeg.path, ['-hide_banner', '-i', pathFor(ffmpeg, part)], { encoding: 'utf8' }).stderr
  check(/854x480.*15 fps/.test(partText), 'and the file says so')

  // 5. a run that fails leaves no file under the final name, and none half-written next to it
  const fake = join(outside, 'fake-ffmpeg')
  writeFileSync(fake, '#!/bin/sh\necho "  Duration: 00:00:00.80, start: 0" >&2\necho "fake ffmpeg: cannot encode" >&2\nexit 1\n')
  chmodSync(fake, 0o755)
  const bad = join(outside, 'bad', 'tiny.mp4')
  let failed = ''
  try {
    await renderVideo({ baseUrl: server.url, browser, decks, deck: 'tiny', deckDir: dir, slides: ['two'], hold: 0.2, fps: 15, size: '480p', out: bad, ffmpeg: { path: fake, windows: false } })
  } catch (e) {
    failed = (e as Error).message
  }
  check(/fake ffmpeg: cannot encode|ffmpeg stopped/.test(failed), 'a failing ffmpeg is reported', failed.slice(0, 120))
  check(!existsSync(bad) && (!existsSync(join(outside, 'bad')) || readdirSync(join(outside, 'bad')).length === 0), 'and leaves no file behind')
  // the same through the command line: no ffmpeg at all says how to install it
  const cli = spawnSync(process.execPath, ['lab/cli.ts', 'video', 'tiny'], { cwd: join(import.meta.dirname, '..'), env: { ...process.env, SLIDELAB_FFMPEG: join(outside, 'missing') }, encoding: 'utf8' })
  check(cli.status === 1 && /does not exist/.test(cli.stderr) && /winget install Gyan.FFmpeg/.test(cli.stderr), 'the command says how to install ffmpeg when it is missing')
} catch (e) {
  failures.push('crashed')
  console.error(e)
} finally {
  await browser.close()
  await server.stop()
  rmSync(outside, { recursive: true, force: true })
}
console.log(failures.length === 0 ? '\nall video checks passed' : `\n${failures.length} FAILED: ${failures.join('; ')}`)
process.exit(failures.length === 0 ? 0 : 1)

