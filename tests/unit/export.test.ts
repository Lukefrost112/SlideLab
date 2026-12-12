import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PDFArray, PDFDocument, PDFRawStream } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { numberFlag, parseArgs } from '../../lab/args.ts'
import { isAbort, watchRequests } from '../../lab/driver.ts'
import { outputName } from '../../lab/export.ts'
import { assemblePage } from '../../lab/pdfpage.ts'
import { compareHalo } from '../../lab/pixels.ts'
import type { Image } from '../../lab/pixels.ts'

const flags = (...argv: string[]) => parseArgs(argv)

describe('number flags', () => {
  it('reads a number, or nothing when the flag is absent', () => {
    expect(numberFlag(flags('--max-mb', '2.5'), 'max-mb', { min: 0.1, max: 1000 })).toBe(2.5)
    expect(numberFlag(flags(), 'max-mb')).toBeUndefined()
  })
  it('refuses text, empty values, fractions for integers and values out of range, naming the flag and the value', () => {
    expect(() => numberFlag(flags('--max-mb', 'abc'), 'max-mb')).toThrow('--max-mb needs a number, got "abc"')
    expect(() => numberFlag(flags('--max-mb', ' '), 'max-mb')).toThrow(/got " "/)
    expect(() => numberFlag(flags('--port', '80.5'), 'port', { integer: true })).toThrow(/whole number/)
    expect(() => numberFlag(flags('--max-mb', '0'), 'max-mb', { min: 0.1, max: 1000 })).toThrow(/between 0.1 and 1000/)
    expect(() => numberFlag(flags('--max-mb', 'Infinity'), 'max-mb')).toThrow(/needs a number/)
  })
})

describe('output names', () => {
  it('keeps the deck name for a full export and gives a slide selection its own', () => {
    expect(outputName('deck')).toBe('deck')
    expect(outputName('deck', [])).toBe('deck')
    expect(outputName('deck', ['a', 'b'])).toBe('deck.a+b')
    expect(outputName('deck', ['a', 'b', 'c', 'd', 'e'])).toBe('deck.a+b+3-more')
    expect(outputName('deck', ['a/../b'])).not.toContain('/')
  })
})

describe('aborted requests', () => {
  it('knows a cancelled request from a real failure', () => {
    expect(isAbort('net::ERR_ABORTED')).toBe(true)
    expect(isAbort('net::ERR_CONNECTION_REFUSED')).toBe(false)
    expect(isAbort(undefined)).toBe(false)
  })
  it('forgets what a new document leaves behind and ignores aborts', () => {
    const handlers: Record<string, ((x: unknown) => void)[]> = {}
    const main = {}
    const page = { on: (e: string, f: (x: unknown) => void) => void (handlers[e] ??= []).push(f), mainFrame: () => main }
    const failed: string[] = []
    const blocked: string[] = ['http://elsewhere/']
    watchRequests(page as never, failed, blocked)
    const fire = (e: string, x: unknown) => handlers[e]!.forEach((f) => f(x))
    fire('requestfailed', { url: () => 'http://x/a.png', failure: () => ({ errorText: 'net::ERR_ABORTED' }) })
    expect(failed).toEqual([])
    fire('requestfailed', { url: () => 'http://x/b.png', failure: () => ({ errorText: 'net::ERR_CONNECTION_REFUSED' }) })
    fire('response', { url: () => 'http://x/c.png', status: () => 404 })
    expect(failed).toEqual(['http://x/b.png', 'http://x/c.png'])
    fire('request', { isNavigationRequest: () => true, frame: () => main })
    expect(failed).toEqual([])
    expect(blocked).toEqual([])
  })
})

const solid = (w: number, h: number, rgb: [number, number, number]): Image => {
  const data = new Uint8Array(w * h * 4)
  for (let i = 0; i < data.length; i += 4) data.set([...rgb, 255], i)
  return { w, h, data }
}
const paint = (img: Image, x0: number, y0: number, x1: number, y1: number, rgb: [number, number, number]) => {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.set([...rgb, 255], (y * img.w + x) * 4)
}

describe('halo measure', () => {
  // A 200x100 slide, dark, with a white "word" box at 80..120 x 40..60, and a soft glow around it in the screenshot.
  const back = solid(200, 100, [10, 10, 40])
  const ref = solid(200, 100, [10, 10, 40])
  for (let y = 25; y < 75; y++) for (let x = 65; x < 135; x++) ref.data.set([90, 60, 20, 255], (y * 200 + x) * 4) // glow
  paint(ref, 80, 40, 120, 60, [255, 255, 255])
  const text = [{ x: 80, y: 40, w: 40, h: 20 }]
  it('sees a glow that the picture lost', () => {
    const lost = solid(200, 100, [10, 10, 40])
    paint(lost, 80, 40, 120, 60, [255, 255, 255])
    expect(compareHalo(lost, ref, back, text).worstHalo).toBeGreaterThan(6)
  })
  it('is quiet when the glow is there', () => {
    expect(compareHalo(ref, ref, back, text).worstHalo).toBeLessThanOrEqual(1)
  })
})

describe('halo measure: what is not a halo', () => {
  const back = solid(240, 100, [10, 10, 40])
  it('counts glyphs that run past the reported line rect (tight tracking, overhang) as glyphs', () => {
    const ref = solid(240, 100, [10, 10, 40])
    paint(ref, 80, 40, 134, 60, [255, 255, 255])
    const shifted = solid(240, 100, [10, 10, 40]) // the text layer's glyphs sit a pixel off
    paint(shifted, 81, 40, 135, 60, [255, 255, 255])
    expect(compareHalo(shifted, ref, back, [{ x: 80, y: 40, w: 50, h: 20 }]).worstHalo).toBeLessThan(6)
  })
  it('counts a text outline as part of the text when the page says how far it reaches', () => {
    const ref = solid(240, 100, [10, 10, 40])
    paint(ref, 76, 36, 124, 64, [110, 110, 140]) // the outline: 4 px around the letters
    paint(ref, 80, 40, 120, 60, [255, 255, 255])
    const plain = solid(240, 100, [10, 10, 40]) // a layer that lacks the outline
    paint(plain, 80, 40, 120, 60, [255, 255, 255])
    const rect = { x: 80, y: 40, w: 40, h: 20 }
    expect(compareHalo(plain, ref, back, [rect]).worstHalo).toBeGreaterThan(6)
    expect(compareHalo(plain, ref, back, [{ ...rect, grow: 6 }]).worstHalo).toBeLessThan(6)
  })
})

describe('assembling a page', () => {
  const jpeg = new Uint8Array(readFileSync(resolve(import.meta.dirname, '../../decks/stage1/assets/photo.jpg')))
  it('writes maths as invisible text over the picture', async () => {
    const src = await PDFDocument.create()
    src.addPage([1440, 810]).drawRectangle({ x: 10, y: 10, width: 50, height: 50 }) // a page with some content, as Chromium makes them
    const out = await assemblePage(await src.save(), jpeg, 'layered', [{ tex: '\\frac{a}{b}', x: 100, y: 100, w: 200, h: 60 }])
    const doc = await PDFDocument.load(out)
    const contents = doc.getPage(0).node.Contents() as PDFArray
    const text = contents
      .asArray()
      .map((r) => {
        const s = doc.context.lookup(r) as PDFRawStream
        return Buffer.from(s.getContents()).toString('latin1')
      })
      .join('\n')
    expect(text).toContain('3 Tr')
    expect(text).toMatch(/(?<!\/)\/SlideImage\S* Do/)
    expect(text.search(/(?<!\/)\/SlideImage\S* Do/)).toBeLessThan(text.indexOf('3 Tr')) // layered: picture first
  })
})
