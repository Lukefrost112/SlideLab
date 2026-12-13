import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findFfmpeg, INSTALL_HELP } from '../../lab/ffmpeg.ts'
import { audioFilter, cut, findSounds, framesFor, motionEnd, parseSize, parseTimings, planSteps } from '../../lab/video-plan.ts'

const slides = [
  { id: 'intro', steps: ['main'] },
  { id: 'numbers', steps: ['first', 'second', 'third'] },
]
const none = { slide: new Map<string, string>(), step: new Map<string, string>() }
const plan = (o: Partial<Parameters<typeof planSteps>[1]> = {}) => planSteps(slides, { hold: 2.5, timings: null, sounds: none, seconds: () => 0, ...o })

describe('video timing file', () => {
  it('reads a hold and seconds per slide or per step', () => {
    expect(parseTimings('{"hold":3,"steps":{"intro":4,"numbers":{"first":1,"second":2}}}')).toEqual({ hold: 3, steps: { intro: 4, numbers: { first: 1, second: 2 } } })
  })
  it('says what is wrong, with an example', () => {
    expect(() => parseTimings('{')).toThrow(/video.json is not valid JSON/)
    expect(() => parseTimings('{"hold":"2"}')).toThrow(/"hold" must be a number/)
    expect(() => parseTimings('{"holds":2}')).toThrow(/unknown key "holds"/)
    expect(() => parseTimings('{"steps":{"a":-1}}')).toThrow(/0 or more/)
    expect(() => parseTimings('[]')).toThrow(/must be an object/)
  })
})

describe('video plan', () => {
  it('without sound every step holds for the default, the file, or the step number, in that order', () => {
    expect(plan().map((p) => p.hold)).toEqual([2.5, 2.5, 2.5, 2.5])
    expect(plan({ timings: { hold: 1, steps: {} } }).map((p) => p.hold)).toEqual([1, 1, 1, 1])
    expect(plan({ timings: { steps: { intro: 4, numbers: { second: 6 } } } }).map((p) => p.hold)).toEqual([4, 2.5, 6, 2.5])
    expect(plan().every((p) => p.atLeast === null && p.sound === null)).toBe(true)
  })
  it('sound per step: the step lasts as long as its sound', () => {
    const sounds = { slide: new Map(), step: new Map([['numbers.first', 'a.wav'], ['numbers.second', 'b.wav']]) }
    const p = plan({ sounds, seconds: (f) => (f === 'a.wav' ? 3 : 5) })
    expect(p.map((x) => x.atLeast)).toEqual([null, 3, 5, null])
    expect(p[1]!.sound).toEqual({ file: 'a.wav', seconds: 3 })
    expect(p[3]!.hold).toBe(2.5) // a step without sound still holds
  })
  it('sound per slide: one file from the first step, its length split evenly, or by the timing file', () => {
    const sounds = { slide: new Map([['numbers', 'n.mp3']]), step: new Map() }
    const even = plan({ sounds, seconds: () => 9 })
    expect(even.slice(1).map((x) => x.atLeast)).toEqual([3, 3, 3])
    expect(even.slice(1).map((x) => x.sound?.file ?? null)).toEqual(['n.mp3', null, null])
    const weighted = plan({ sounds, seconds: () => 9, timings: { steps: { numbers: { first: 1, second: 2, third: 6 } } } })
    expect(weighted.slice(1).map((x) => x.atLeast)).toEqual([1, 2, 6])
    const partial = plan({ sounds, seconds: () => 9, timings: { steps: { numbers: { first: 1 } } } }) // not for every step: even
    expect(partial.slice(1).map((x) => x.atLeast)).toEqual([3, 3, 3])
  })
  it('refuses a slide that has a sound for the whole slide and for its steps', () => {
    const sounds = { slide: new Map([['numbers', 'n.mp3']]), step: new Map([['numbers.first', 'a.wav']]) }
    expect(() => plan({ sounds })).toThrow(/Use one or the other/)
  })
  it('cuts a part by slide or slide@step', () => {
    const all = plan()
    expect(cut(all, 'numbers').map((p) => p.step)).toEqual(['first', 'second', 'third'])
    expect(cut(all, 'numbers@second', 'numbers@second').map((p) => p.step)).toEqual(['second'])
    expect(cut(all, undefined, 'intro')).toHaveLength(1)
    expect(() => cut(all, 'nope')).toThrow(/No step "nope"/)
    expect(() => cut(all, 'numbers', 'intro')).toThrow(/comes before/)
  })
})

describe('video sound files', () => {
  const deck = mkdtempSync(join(tmpdir(), 'lab-video-'))
  mkdirSync(join(deck, 'audio'))
  for (const f of ['intro.m4a', 'numbers.second.wav', 'notes.txt']) writeFileSync(join(deck, 'audio', f), '')
  it('matches <slide>.<ext> and <slide>.<step>.<ext>, and ignores other files', () => {
    const s = findSounds(deck, slides)
    expect([...s.slide.keys()]).toEqual(['intro'])
    expect([...s.step.keys()]).toEqual(['numbers.second'])
  })
  it('names a file that belongs to nothing, and two files for one place', () => {
    writeFileSync(join(deck, 'audio', 'ghost.mp3'), '')
    expect(() => findSounds(deck, slides)).toThrow(/no slide "ghost"/)
    writeFileSync(join(deck, 'audio', 'ghost.mp3'), '')
    const d2 = mkdtempSync(join(tmpdir(), 'lab-video-'))
    mkdirSync(join(d2, 'audio'))
    writeFileSync(join(d2, 'audio', 'numbers.nostep.mp3'), '')
    expect(() => findSounds(d2, slides)).toThrow(/no step "nostep"/)
    writeFileSync(join(d2, 'audio', 'intro.mp3'), '')
    writeFileSync(join(d2, 'audio', 'intro.wav'), '')
    expect(() => findSounds(d2, slides)).toThrow(/Two sound files/)
  })
  it('a deck with no audio folder has no sound', () => expect(findSounds(tmpdir(), slides).slide.size).toBe(0))
})

describe('video numbers', () => {
  it('rounds a length up to whole frames', () => {
    expect(framesFor(1, 60)).toBe(60)
    expect(framesFor(1.001, 60)).toBe(61)
    expect(framesFor(0, 60)).toBe(1)
    expect(framesFor(2.5, 30)).toBe(75)
  })
  it('sizes keep 16:9 and even numbers', () => {
    expect(parseSize(undefined)).toEqual({ scale: 1, width: 1920, height: 1080 })
    expect(parseSize('720p')).toMatchObject({ width: 1280, height: 720 })
    expect(parseSize('480p')).toMatchObject({ width: 854, height: 480 })
    expect(() => parseSize('big')).toThrow(/--size must be one of/)
  })
  it('places each sound at its frame, in milliseconds', () => {
    const f = audioFilter([{ file: 'a', frame: 0 }, { file: 'b', frame: 90 }], 60)
    expect(f).toContain('[1:a]')
    expect(f).toContain('adelay=0|0')
    expect(f).toContain('adelay=1500|1500')
    expect(f).toContain('amix=inputs=2:normalize=0')
  })
})

describe('finding ffmpeg', () => {
  it('SLIDELAB_FFMPEG wins, and a wrong one says so with the install help', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lab-ff-'))
    const fake = join(dir, 'ffmpeg')
    writeFileSync(fake, '')
    expect(findFfmpeg({ SLIDELAB_FFMPEG: fake })).toEqual({ path: fake, windows: false })
    expect(() => findFfmpeg({ SLIDELAB_FFMPEG: join(dir, 'nope') })).toThrow(/does not exist/)
    expect(() => findFfmpeg({ SLIDELAB_FFMPEG: join(dir, 'nope') })).toThrow(/winget install Gyan.FFmpeg/)
  })
  it('looks on the PATH', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lab-ff-'))
    writeFileSync(join(dir, 'ffmpeg'), '')
    expect(findFfmpeg({ PATH: dir }).path).toBe(join(dir, 'ffmpeg'))
  })
  it('the help says how to install on the common systems', () => {
    expect(INSTALL_HELP).toMatch(/pacman -S ffmpeg/)
    expect(INSTALL_HELP).toMatch(/apt install ffmpeg/)
    expect(INSTALL_HELP).toMatch(/SLIDELAB_FFMPEG/)
  })
})

describe('the end of a step in a video', () => {
  /** The exporter's loop: one frame after another until the motion is over and the hold has passed. `ends`: when the slide's motion is over. */
  const film = (ends: number, hold: number, dt = 100) => {
    const quiet = (now: number) => Math.max(now, ends) // what the clock answers
    let end = motionEnd(0, quiet(0), 0), k = 0
    for (; k * dt < end + hold && k < 1000; k++) end = motionEnd(end, quiet(k * dt), k * dt)
    return k
  }
  it('is the end of the motion plus the hold, also when the picture never stops changing', () => {
    expect(film(2000, 500)).toBe(25)
    expect(film(0, 500)).toBe(5) // nothing moves on the clock
  })
  it('follows motion that is added later, and motion that is cancelled', () => {
    expect(motionEnd(2000, 3000, 1500)).toBe(3000)
    expect(motionEnd(2000, 1500, 1500)).toBe(1500)
    expect(motionEnd(2000, 2600, 2600)).toBe(2000)
  })
})
