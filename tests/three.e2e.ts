// Live 3D checks in a real browser (the lab's own inspect and export always seek the clock; these use the real-time clock the way a person does).
// Run with: node tests/three.e2e.ts   (starts its own short-lived server; GPU if there is one, else software)
import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchBrowser } from '../lab/browser.ts'
import { deckRoots, scanDecks } from '../lab/roots.ts'
import { startServer } from '../lab/server.ts'
import { makeStills } from '../lab/stills.ts'

const server = await startServer({ keep: false })
const { browser, renderer } = await launchBrowser('auto')
console.log(`renderer: ${renderer}`)
const failures: string[] = []
const check = (ok: boolean, what: string, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !detail ? '' : `: ${detail}`}`)
  if (!ok) failures.push(what)
}
type Hook = { stats: { frames: number; skipped: number }; level: string; moving(): boolean; rigs: Set<{ shown: { yaw: number; pitch: number; dist: number }; state: string[] }> }
declare global { interface Window { __lab3d?: Hook } }

async function open(query: string, start = 'assembled') {
  const ctx = await browser.newContext({ viewport: { width: 1642, height: 846 } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => failures.push(`page error: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GPU stall|swiftshader/i.test(m.text())) failures.push(`console error: ${m.text().slice(0, 160)}`) })
  await page.goto(`${server.url}/?${query}#/demo-3d/pack/${start}`)
  await page.waitForFunction(() => window.__lab3d && window.__lab3d.stats.frames > 0, undefined, { timeout: 120000 })
  return page
}
const settled = (page: Awaited<ReturnType<typeof open>>) => page.waitForFunction(() => window.__lab3d && !window.__lab3d.moving(), undefined, { timeout: 60000 })

// 1. Stepping live: no leader line or dot may stay visible once its label is gone (a stylesheet rule once beat the opacity attribute).
{
  const page = await open('debug=3d', 'exploded')
  await page.waitForTimeout(3500)
  const visibleLines = () => page.evaluate(() => [...document.querySelectorAll<SVGElement>('.lab3d-leaders path, .lab3d-leaders circle')].filter((e) => { const c = getComputedStyle(e); return c.visibility !== 'hidden' && Number(c.opacity) > 0.02 }).length)
  const labels = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.lab3d-label')].filter((e) => { const c = getComputedStyle(e); return c.visibility !== 'hidden' && Number(c.opacity) > 0.02 }).length)
  check((await visibleLines()) > 0 && (await labels()) > 0, 'exploded shows labels and lines', `${await labels()} labels, ${await visibleLines()} lines`)
  for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(600) } // exploded > cutaway > detail > temperatures, quickly, as a presenter does
  await page.waitForTimeout(6000)
  await settled(page)
  const hash = await page.evaluate(() => location.hash)
  const lines = await visibleLines(), labs = await labels()
  check(hash.endsWith('temperatures'), 'reached temperatures', hash)
  check(lines === 0 && labs === 0, 'no leader lines or labels left at temperatures', `${labs} labels, ${lines} lines`)
  await page.context().close()
}

// 2. A resting model draws nothing.
{
  const page = await open('debug=3d')
  await page.waitForTimeout(3000)
  await settled(page)
  const a = await page.evaluate(() => ({ ...window.__lab3d!.stats }))
  await page.waitForTimeout(2000)
  const b = await page.evaluate(() => ({ ...window.__lab3d!.stats }))
  check(b.frames === a.frames, 'no draws while resting', `${b.frames - a.frames} draws in 2 s, ${b.skipped - a.skipped} frames skipped`)
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(1500)
  const c = await page.evaluate(() => window.__lab3d!.stats.frames)
  check(c >= b.frames + 2, 'a step change draws again', `${c - b.frames} draws`)
  await page.context().close()
}

// The camera, sampled on every animation frame in the page: [time ms, yaw, pitch, log distance].
const record = (page: Awaited<ReturnType<typeof open>>, ms: number) => page.evaluate((span) => new Promise<number[][]>((resolve) => {
  const rig = [...window.__lab3d!.rigs][0]!
  const out: number[][] = []
  const t0 = performance.now()
  const f = (now: number) => { out.push([now - t0, rig.shown.yaw, rig.shown.pitch, Math.log(rig.shown.dist)]); if (now - t0 < span) requestAnimationFrame(f); else resolve(out) }
  requestAnimationFrame(f)
}), ms)
const turn = (a: number[], b: number[]) => { // degrees the view direction turns between two samples
  const d = (c: number[]) => [Math.cos(c[2]!) * Math.sin(c[1]!), Math.sin(c[2]!), Math.cos(c[2]!) * Math.cos(c[1]!)]
  const u = d(a), v = d(b)
  return (Math.acos(Math.min(1, Math.max(-1, u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!))) * 180) / Math.PI
}

// 3. A move that is interrupted carries on smoothly: next twice quickly, then back half way.
{
  const page = await open('debug=3d')
  await page.waitForTimeout(3000)
  const rec = record(page, 9000)
  await page.waitForTimeout(100)
  await page.keyboard.press('ArrowRight') // assembled > exploded
  await page.waitForTimeout(1100)
  await page.keyboard.press('ArrowRight') // exploded > cutaway, mid-move
  await page.waitForTimeout(1000)
  await page.keyboard.press('ArrowLeft') // and back to exploded, half way
  const samples = await rec
  let worst = 0, longest = 0
  for (let i = 1; i < samples.length; i++) { worst = Math.max(worst, turn(samples[i - 1]!, samples[i]!)); longest = Math.max(longest, samples[i]![0]! - samples[i - 1]![0]!) }
  check(worst < 1.5, 'no jump in the camera when a move is interrupted', `largest turn between two frames ${worst.toFixed(2)} deg, longest frame ${longest.toFixed(0)} ms`)
  const state = await page.evaluate(() => [...window.__lab3d!.rigs][0]!.state.join('+'))
  check(state === 'exploded', 'back half way ends on the step that was asked for', state)
  await settled(page)
  await page.context().close()
}

// 4. Reduced motion: no flight. The camera is at the new place at once and the old picture fades away on top.
{
  const page = await open('debug=3d&motion=reduced')
  await page.waitForTimeout(3000)
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(150)
  const veils = await page.evaluate(() => document.querySelectorAll('.stage canvas').length)
  const moving = await page.evaluate(() => window.__lab3d!.moving())
  check(veils >= 2 && !moving, 'reduced motion cross-fades in place, without a flight', `${veils} canvases, moving ${moving}`)
  await page.waitForTimeout(900)
  check((await page.evaluate(() => document.querySelectorAll('.stage canvas').length)) === 1, 'the old picture is removed once faded')
  await page.context().close()
}

// 5. The level can be forced from the address, and is kept.
for (const level of ['high', 'medium', 'low', 'still']) {
  const page = await open(`quality=${level}&debug=3d`)
  await page.waitForTimeout(1500)
  const got = await page.evaluate(() => window.__lab3d!.level)
  check(got === level, `?quality=${level} is honoured`, got)
  await page.context().close()
}

// 6. The still level: the answer to a key press is the text and a fade at once, the picture is drawn in slices and shown when whole.
{
  const page = await open('quality=still&debug=3d', 'assembled')
  await page.waitForFunction(() => document.querySelector('canvas')!.style.opacity === '1', undefined, { timeout: 60000 })
  const texts = () => page.evaluate(() => [...document.querySelectorAll('[data-lab-slide] *')].filter((e) => e.children.length === 0 && Number(getComputedStyle(e).opacity) > 0.5 && getComputedStyle(e).visibility !== 'hidden').map((e) => e.textContent).join('|'))
  const before = await texts()
  const t0 = Date.now()
  await page.keyboard.press('ArrowRight')
  let answered = -1
  while (Date.now() - t0 < 3000) { if ((await texts()) !== before) { answered = Date.now() - t0; break }; await page.waitForTimeout(10) }
  check(answered >= 0 && answered < 400, 'still level: the new text answers a key press within 400 ms', `${answered} ms`)
  const sawHidden = await page.evaluate(async () => { for (let i = 0; i < 200; i++) { if (document.querySelector('canvas')!.style.opacity === '0') return true; await new Promise((r) => setTimeout(r, 5)) } return false })
  await page.waitForFunction(() => document.querySelector('canvas')!.style.opacity === '1', undefined, { timeout: 60000 })
  check(sawHidden, 'still level: the old picture goes while the new one is drawn, and the new one is shown once whole')
  await page.context().close()
}

// 7. Touch: a swipe that starts off the model steps the deck, a finger that starts on the model turns it, and neither does both.
{
  const ctx = await browser.newContext({ viewport: { width: 1642, height: 846 }, hasTouch: true })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => failures.push(`page error: ${e.message}`))
  await page.goto(`${server.url}/?quality=high&debug=3d#/demo-3d/pack/assembled`)
  await page.waitForFunction(() => window.__lab3d && window.__lab3d.stats.frames > 0, undefined, { timeout: 120000 })
  await page.waitForTimeout(2500)
  const cdp = await ctx.newCDPSession(page)
  const swipe = async (x0: number, y0: number, x1: number, y1: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] })
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(400)
  }
  const yaw = () => page.evaluate(() => [...window.__lab3d!.rigs][0]!.shown.yaw)
  const hash = () => page.evaluate(() => location.hash.split('/').pop())
  const y0 = await yaw()
  await swipe(900, 560, 1000, 580) // on the model: turns it
  const y1 = await yaw()
  check(Math.abs(y1 - y0) > 0.05 && (await hash()) === 'assembled', 'touch: a finger that starts on the model turns it and does not step', `yaw ${y0.toFixed(2)} -> ${y1.toFixed(2)}, ${await hash()}`)
  await swipe(900, 30, 500, 40) // above the model, mostly sideways: steps the deck
  check((await hash()) === 'exploded', 'touch: a sideways swipe that starts off the model steps the deck', await hash())
  await ctx.close()
}

// 8. The scene description can say which part is under a point of the stage (for the comment tool).
{
  const ctx = await browser.newContext({ viewport: { width: 1642, height: 846 } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => failures.push(`page error: ${e.message}`))
  await page.goto(`${server.url}/?quality=high&debug=3d#/demo-3d/pack/assembled`)
  await page.waitForFunction(() => window.__lab3d && window.__lab3d.stats.frames > 0, undefined, { timeout: 120000 })
  await page.waitForTimeout(2500)
  const got = await page.evaluate(async () => {
    const lab = (window as unknown as { __lab: { probe(): Promise<{ scenes: { pick?: (x: number, y: number) => string | null }[] }> } }).__lab
    const s = (await lab.probe()).scenes[0]!
    return { kind: typeof s.pick, centre: s.pick?.(1100, 600) ?? 'none', corner: s.pick?.(5, 5), outside: s.pick?.(-50, 20) }
  })
  check(got.kind === 'function' && got.centre === 'lid' && got.corner === null && got.outside === null, 'pick(x, y) names the part under a stage point', JSON.stringify(got))
  await ctx.close()
}

// 9. Live: Shift+click on a part keeps it and ghosts the rest, `0` lets it go; `[` and `]` scrub the last move back and forth; a step lets a part go.
{
  const ctx = await browser.newContext({ viewport: { width: 1642, height: 846 } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => failures.push(`page error: ${e.message}`))
  await page.goto(`${server.url}/?quality=high&debug=3d#/demo-3d/pack/assembled`)
  await page.waitForFunction(() => window.__lab3d && window.__lab3d.stats.frames > 0, undefined, { timeout: 120000 })
  await page.waitForTimeout(2500)
  const rig = () => page.evaluate(() => { const r = [...window.__lab3d!.rigs][0]! as unknown as { shown: { dist: number; yaw: number }; focused: string | null }; return { dist: r.shown.dist, yaw: r.shown.yaw, focused: r.focused } })
  await page.keyboard.down('Shift')
  await page.mouse.click(900, 560)
  await page.keyboard.up('Shift')
  await page.waitForTimeout(2500)
  const f = await rig()
  check(f.focused !== null && (await page.evaluate(() => location.hash.split('/').pop())) === 'assembled', 'Shift+click focuses a part and does not step the slide', JSON.stringify(f))
  await page.keyboard.press('0')
  await page.waitForTimeout(2500)
  check((await rig()).focused === null, '0 lets the part go', JSON.stringify(await rig()))
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(4500)
  const end = await rig()
  for (let i = 0; i < 12; i++) await page.keyboard.press('[')
  await page.waitForTimeout(600)
  const back = await rig()
  for (let i = 0; i < 12; i++) await page.keyboard.press(']')
  await page.waitForTimeout(600)
  const again = await rig()
  check(Math.abs(back.dist - end.dist) > 1e-3 || Math.abs(back.yaw - end.yaw) > 1e-3, '[ scrubs the move back', JSON.stringify({ end, back }))
  check(Math.abs(again.dist - end.dist) < 1e-6 && Math.abs(again.yaw - end.yaw) < 1e-6, '] scrubs it forward again, exactly to the end', JSON.stringify({ end, again }))
  await ctx.close()
}

// 10. A browser without WebGL: everything but the model shows, and the picture of the step stands in for it. (decks/demo-3d/stills is made here and removed again.)
{
  const entry = scanDecks(deckRoots()).find((d) => d.id === 'demo-3d')!
  const stillsDir = resolve(entry.dir, 'stills')
  rmSync(stillsDir, { recursive: true, force: true })
  try {
    const listing = (await (await fetch(`${server.url}/__lab/api/decks`)).json()) as { decks: import('../src/core/types.ts').DeckListing[] }
    const made = await makeStills({ baseUrl: server.url, browser, decks: listing.decks, deck: 'demo-3d', deckDir: entry.dir, slides: ['pack'] })
    check(made.written.length === 6 && made.warnings.length === 0 && made.written.every((w) => w.bytes > 1000 && w.width === 1920), 'lab stills makes a 1920 px picture of every step of the pack slide', `${made.written.length} pictures, ${Math.round(made.written.reduce((n, w) => n + w.bytes, 0) / 1024)} KB, warnings ${JSON.stringify(made.warnings)}`)
    for (let i = 0; i < 100; i++) { // the dev server makes its list of pictures again when files appear; a page opened after that has it
      const code = await (await fetch(`${server.url}/@id/__x00__virtual:slidelab-decks`)).text()
      if (code.includes('pack.assembled')) break
      await new Promise((r) => setTimeout(r, 100))
    }

    const noGl = `(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(String(t)) ? null : o.call(this, t, ...a) } })()`
    // The probe is told yes (the first context is real) and three's own request after it fails: what a browser at its limit of contexts does.
    const lateNo = `(() => { const o = HTMLCanvasElement.prototype.getContext; let n = 0; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(String(t)) && ++n > 1 ? null : o.call(this, t, ...a) } })()`
    const visible = (page: Awaited<ReturnType<typeof open>>, sel: string) => page.evaluate((q) => [...document.querySelectorAll<HTMLElement>(q)].filter((e) => { const c = getComputedStyle(e); return c.visibility !== 'hidden' && e.getClientRects().length > 0 && Number(c.opacity) > 0.02 }).length, sel)
    const view = (init: string, query = '') => async (hash: string) => {
      const ctx = await browser.newContext({ viewport: { width: 1642, height: 846 } })
      await ctx.addInitScript(init)
      const page = await ctx.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(`page error: ${e.message}`))
      await page.goto(`${server.url}/${query}#/demo-3d/${hash}`)
      await page.waitForSelector('[data-lab3d-scene]', { timeout: 60000 })
      return { page, errors, ctx }
    }

    for (const [name, init, noisy] of [['no WebGL context at all', noGl, false], ['the canvas cannot be made after the probe passed', lateNo, true]] as const) {
      const { page, errors, ctx } = await view(init)('pack/assembled')
      const src = () => page.evaluate(() => document.querySelector('[data-lab3d-scene] img')?.getAttribute('src') ?? null)
      await page.waitForFunction(() => document.querySelector('[data-lab3d-scene] img'), undefined, { timeout: 15000 }).catch(() => undefined)
      check(await page.evaluate(() => !document.querySelector('[data-lab-error], [role="alert"]')), `${name}: no error panel`, await page.evaluate(() => document.querySelector('[data-lab-error]')?.getAttribute('data-lab-error') ?? ''))
      await page.waitForFunction(() => { const h = [...document.querySelectorAll<HTMLElement>('.slide h1, .slide h2')].find((e) => /Closed, it is a slab/.test(e.textContent ?? '')); return !!h && Number(getComputedStyle(h.closest('div[style*="opacity"]') ?? h).opacity) > 0.95 }, undefined, { timeout: 15000 }).catch(() => undefined)
      check(await page.evaluate(() => /Closed, it is a slab/.test(document.querySelector('.slide')?.textContent ?? '')), `${name}: the title is on the slide`)
      check(/pack\.assembled\.webp$/.test((await src()) ?? ''), `${name}: the picture of the first step is shown`, String(await src()))
      check(await page.evaluate(() => { const i = document.querySelector<HTMLImageElement>('[data-lab3d-scene] img'); return !!i && i.naturalWidth === 1920 && i.getBoundingClientRect().width > 1000 }), `${name}: the picture is whole and fills the scene`)
      // Transparent where there is no model, solid on it: the slide's own background must show through.
      const alpha = await page.evaluate(() => {
        const i = document.querySelector<HTMLImageElement>('[data-lab3d-scene] img')!
        const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight
        const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(i, 0, 0)
        const px = g.getImageData(0, 0, c.width, c.height).data
        let clear = 0, solid = 0
        for (let k = 3; k < px.length; k += 4) { if (px[k] === 0) clear++; else if (px[k]! > 250) solid++ }
        const n = px.length / 4, at = (x: number, y: number) => px[(y * c.width + x) * 4 + 3]!
        return { corners: [at(2, 2), at(c.width - 3, 2), at(2, c.height - 3), at(c.width - 3, c.height - 3)], clear: clear / n, solid: solid / n }
      })
      check(alpha.corners.every((a) => a === 0) && alpha.clear > 0.3 && alpha.solid > 0.1, `${name}: the picture is transparent where there is no model and solid on it`, JSON.stringify(alpha))
      await page.keyboard.press('ArrowRight')
      await page.waitForFunction(() => /pack\.exploded\.webp$/.test(document.querySelector('[data-lab3d-scene] img')?.getAttribute('src') ?? ''), undefined, { timeout: 15000 }).catch(() => undefined)
      check(/pack\.exploded\.webp$/.test((await src()) ?? ''), `${name}: the picture changes with the step`, String(await src()))
      check((await visible(page, '.lab3d-label, .lab3d-dim, .lab3d-leaders path')) === 0, `${name}: no part labels or leader lines (they need the live camera)`)
      await page.screenshot({ path: resolve(entry.dir, '../../.lab/nogl-' + (noisy ? 'late' : 'none') + '.png') })
      await page.goto(`${server.url}/#/demo-3d/cell`)
      await page.waitForFunction(() => /cylindrical/i.test(document.querySelector('.slide')?.textContent ?? ''), undefined, { timeout: 15000 }).catch(() => undefined)
      check((await src()) === null && await page.evaluate(() => !!document.querySelector('[data-lab3d-standin]') && !document.querySelector('[data-lab-error], [role="alert"]')), `${name}: a slide without pictures has an empty area and no panel`, String(await src()))
      check(errors.length === 0, `${name}: no page error`, errors.join(' | '))
      await ctx.close()
    }

    // The lab's own clock must not use the picture: with no WebGL, inspect and export fail, loudly.
    {
      const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
      await ctx.addInitScript(noGl)
      const page = await ctx.newPage()
      page.on('console', () => undefined)
      await page.goto(`${server.url}/?mode=still`)
      await page.waitForFunction(() => typeof window.__lab !== 'undefined', undefined, { timeout: 60000 })
      const failed = await page.evaluate(() => (window as unknown as { __lab: { goto(s: string, st: string): Promise<void> } }).__lab.goto('demo-3d/pack', 'assembled').then(() => '', (e: Error) => e.message))
      check(/WebGL/.test(failed), 'the lab clock with no WebGL fails loudly and does not show a picture', failed.slice(0, 160))
      await ctx.close()
    }

    // The graphics context taken away (a covered tab, a driver reset): the picture covers the empty canvas, and goes when the context is given back.
    {
      const page = await open('debug=3d', 'exploded')
      await page.waitForTimeout(3500)
      check((await visible(page, '.lab3d-label')) > 0, 'before the loss, the exploded step has labels')
      await page.evaluate(() => { // the extension is kept: a lost context no longer hands it out
        const gl = (document.querySelector('[data-lab3d-scene] canvas') as HTMLCanvasElement).getContext('webgl2')!
        const ext = gl.getExtension('WEBGL_lose_context')!
        ;(window as unknown as { loseExt: typeof ext }).loseExt = ext
        ext.loseContext()
      })
      await page.waitForFunction(() => document.querySelector('[data-lab3d-scene] img'), undefined, { timeout: 10000 }).catch(() => undefined)
      check(await page.evaluate(() => /pack\.exploded\.webp$/.test(document.querySelector('[data-lab3d-scene] img')?.getAttribute('src') ?? '')), 'context lost: the picture of the step covers the canvas')
      check((await visible(page, '.lab3d-label, .lab3d-leaders path')) === 0, 'context lost: labels and leader lines are hidden')
      // While it is away for good, the deck goes on: the next step brings its own picture, and nothing fails.
      await page.keyboard.press('ArrowRight')
      await page.waitForFunction(() => /pack\.cutaway\.webp$/.test(document.querySelector('[data-lab3d-scene] img')?.getAttribute('src') ?? ''), undefined, { timeout: 15000 }).catch(() => undefined)
      check(await page.evaluate(() => /pack\.cutaway\.webp$/.test(document.querySelector('[data-lab3d-scene] img')?.getAttribute('src') ?? '') && !document.querySelector('[data-lab-error]')), 'context lost: a step change brings the picture of the next step, and no panel')
      await page.keyboard.press('ArrowLeft')
      await page.waitForFunction(() => /pack\.exploded\.webp$/.test(document.querySelector('[data-lab3d-scene] img')?.getAttribute('src') ?? ''), undefined, { timeout: 15000 }).catch(() => undefined)
      const frames = await page.evaluate(() => window.__lab3d!.stats.frames)
      await page.evaluate(() => (window as unknown as { loseExt: { restoreContext(): void } }).loseExt.restoreContext())
      await page.waitForFunction(() => !document.querySelector('[data-lab3d-scene] img') && window.__lab3d!.stats.frames > 0, undefined, { timeout: 15000 }).catch(() => undefined)
      await page.waitForTimeout(2500)
      check(await page.evaluate(() => !document.querySelector('[data-lab3d-scene] img') && !document.querySelector('[data-lab3d-lost]')), 'context restored: the picture is gone and the model is live again')
      check((await visible(page, '.lab3d-label')) > 0, 'context restored: the labels are back', `frames ${frames} -> ${await page.evaluate(() => window.__lab3d!.stats.frames)}`)
      await page.context().close()
    }
  } finally {
    rmSync(stillsDir, { recursive: true, force: true })
  }
}

await browser.close()
await server.stop()
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1) }
console.log('\nall 3D live checks passed')
