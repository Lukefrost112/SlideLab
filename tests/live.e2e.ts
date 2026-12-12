// Live models in a real browser: events, scale, touch, and that stills equal what a drag leaves behind.
// Run with: node tests/live.e2e.ts   (starts its own short-lived server; use `run-heavy` on a shared machine)
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from 'playwright'
import { PNG } from 'pngjs'
import { launchBrowser } from '../lab/browser.ts'
import { openSession } from '../lab/driver.ts'
import { startServer } from '../lab/server.ts'
import { formatNumber } from '../src/live/format.ts'

const outside = mkdtempSync(join(tmpdir(), 'slidelab-live-'))
const root = join(outside, 'decks')
mkdirSync(join(root, 'livefix/slides'), { recursive: true })
writeFileSync(join(root, 'livefix/deck.ts'), `import { defineDeck } from 'slidelab'\nexport default defineDeck({ title: 'Live fixture', hidden: true })\n`)
// Four steps: d keeps the values of c, so a drag made at c must still be undone when stepping to d.
writeFileSync(
  join(root, 'livefix/slides/010-keys.tsx'),
  `import { defineModel, defineSlide, Frame, Model, Readout, Slider, Text, useStep } from 'slidelab'

const m = defineModel({ name: 'fixture', inputs: { x: { label: 'Amount', unit: 'u', min: 0, max: 100, step: 1, value: 20 } }, outputs: ({ x }) => ({ sq: x * x }) })
function StepName() { return <Text>{'step ' + useStep().id}</Text> }
export default defineSlide({
  title: 'Keys',
  steps: ['a', 'b', 'c', 'd'],
  component: () => (
    <Frame title="Keys">
      <Model of={m} steps={{ c: { x: 80 } }}>
        <Slider input="x" />
        <Readout output="sq" size="medium" label="Square" />
        <StepName />
      </Model>
    </Frame>
  ),
})
`,
)
process.env.SLIDELAB_DECKS = root

const server = await startServer({ keep: false })
const { browser, renderer } = await launchBrowser('auto')
console.log(`     renderer: ${renderer}`)
const failures: string[] = []
const check = (ok: boolean, what: string, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !detail ? '' : `: ${detail}`}`)
  if (!ok) failures.push(what)
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function live(url: string, viewport = { width: 1920, height: 1080 }, touch = false) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => failures.push(`page error: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) failures.push(`console error: ${m.text()}`) })
  await page.goto(`${server.url}/${url}`)
  await page.waitForSelector('[data-lab-slide] [role=slider]', { timeout: 30000 })
  await page.evaluate(() => document.fonts.ready)
  return { page, ctx }
}
async function live_any(url: string) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await ctx.newPage()
  await page.goto(`${server.url}/${url}`)
  await page.waitForSelector('[data-lab-slide]', { timeout: 30000 })
  await page.evaluate(() => document.fonts.ready)
  await sleep(2500)
  return { page, ctx }
}
const val = (page: Page, input = 'x') => page.$eval(`[data-live-slider=${input}] [role=slider]`, (e) => Number(e.getAttribute('aria-valuenow')))
const step = (page: Page) => page.evaluate(() => location.hash.split('/')[3] ?? '')
const box = async (page: Page, sel: string) => (await (await page.$(sel))!.boundingBox())!
const waitVal = async (page: Page, want: number, input = 'x', ms = 3000) => {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (Math.abs((await val(page, input)) - want) < 0.5) return true
    await sleep(50)
  }
  return false
}
const focusedIsHandle = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('role') === 'slider')

async function dragTo(page: Page, input: string, fraction: number, endAway = false) {
  const h = await box(page, `[data-live-slider=${input}] [role=slider]`)
  const z = await box(page, `[data-live-slider=${input}] .sl-slider-zone`)
  const pad = h.width / 2
  const x = z.x + pad + fraction * (z.width - 2 * pad)
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, h.y + h.height / 2, { steps: 12 })
  if (endAway) await page.mouse.move(30, 30, { steps: 4 }) // release far from the slider
  await page.mouse.up()
}

// ---- 1. events and steps ----
{
  const { page, ctx } = await live('#/livefix/keys/a')
  check((await val(page)) === 20 && (await page.$eval('[data-live-readout] b', (e) => e.textContent)) === '400', 'mounts at the step\'s value: 20 and 400')

  await dragTo(page, 'x', 0.5)
  check(Math.abs((await val(page)) - 50) <= 1, 'dragging the handle sets the value', String(await val(page)))
  check((await page.$eval('[data-live-readout] b', (e) => e.textContent)) === formatNumber((await val(page)) ** 2), 'the readout shows the square of it')
  check((await step(page)) === 'a', 'a drag does not step the deck')
  check(!(await focusedIsHandle(page)), 'a mouse drag leaves no focus on the handle')

  await dragTo(page, 'x', 0.8, true)
  check((await step(page)) === 'a', 'releasing far away from the slider does not step the deck', await step(page))

  const z = await box(page, '[data-live-slider=x] .sl-slider-zone')
  await page.mouse.click(z.x + z.width * 0.3, z.y + z.height / 2)
  check((await step(page)) === 'a' && Math.abs((await val(page)) - 30) < 8, 'a click on the track moves the handle and does not step', `${await val(page)} ${await step(page)}`)

  await page.keyboard.press('ArrowRight')
  check((await step(page)) === 'b', 'the next arrow key after a drag steps the deck', await step(page))
  check(await waitVal(page, 20), 'stepping takes the value back to the step\'s own', String(await val(page)))

  // same-values step: c sets 80, d keeps it. A drag at c must be undone when going to d.
  await page.keyboard.press('ArrowRight')
  check((await step(page)) === 'c' && (await waitVal(page, 80)), 'step c shows its value 80')
  await dragTo(page, 'x', 0.1)
  check(Math.abs((await val(page)) - 10) <= 1, 'dragged away from 80 at step c')
  await page.keyboard.press('ArrowRight')
  check((await step(page)) === 'd' && (await waitVal(page, 80)), 'step d has the same values as c and still takes the drag back to 80', String(await val(page)))
  await page.keyboard.press('ArrowLeft')
  check((await step(page)) === 'c' && (await waitVal(page, 80)), 'back to c: 80')
  await page.keyboard.press('ArrowLeft')
  check((await step(page)) === 'b' && (await waitVal(page, 20)), 'back to b: 20')

  // double click: back to the step's value
  await dragTo(page, 'x', 0.2)
  const h = await box(page, '[data-live-slider=x] [role=slider]')
  await page.mouse.dblclick(h.x + h.width / 2, h.y + h.height / 2)
  check(await waitVal(page, 20), 'double click takes the handle back to the step\'s value', String(await val(page)))
  check((await step(page)) === 'b', 'double click does not step the deck', await step(page))

  // a click outside the slider still steps (here: back at d there is no next step, so go back to a first)
  await page.evaluate(() => { location.hash = '#/livefix/keys/a' })
  await page.waitForSelector('[data-lab-slide][data-step=a]')
  await page.mouse.click(1000, 900)
  check((await step(page)) === 'b', 'a click on the stage away from the slider steps forward', await step(page))

  // moves only what depends on the model
  await page.evaluate(() => {
    const root = document.querySelector('[data-lab-slide]')!
    ;(window as unknown as { outside: number }).outside = 0
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target instanceof Element ? r.target : r.target.parentElement
        if (el && !el.closest('[data-live-slider], [data-live-readout], .sl-plot, [data-live-cells]')) (window as unknown as { outside: number }).outside++
      }
    }).observe(root, { subtree: true, childList: true, attributes: true, characterData: true })
  })
  await dragTo(page, 'x', 0.9)
  const outsideChanges = await page.evaluate(() => (window as unknown as { outside: number }).outside)
  check(outsideChanges === 0, 'a drag changes nothing outside the slider and the readout', `${outsideChanges} changes`)
  await ctx.close()
}

// ---- 1b. keyboard on the slider, on a page nobody has clicked ----
{
  const { page, ctx } = await live('#/livefix/keys/b')
  await page.keyboard.press('Tab')
  check(await focusedIsHandle(page), 'Tab focuses the handle')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowUp')
  check((await val(page)) === 23 && (await step(page)) === 'b', 'arrow keys move the focused slider and do not step the deck', `${await val(page)} ${await step(page)}`)
  await page.keyboard.press('PageUp')
  check((await val(page)) === 33 && (await step(page)) === 'b', 'PageUp moves by ten steps and does not step the deck')
  await page.keyboard.press('Home')
  check((await val(page)) === 0, 'Home goes to the minimum')
  await page.keyboard.press('End')
  check((await val(page)) === 100 && (await step(page)) === 'b', 'End goes to the maximum')
  await page.keyboard.press('Escape')
  check(!(await focusedIsHandle(page)), 'Escape lets go of the focus')
  await page.keyboard.press('ArrowRight')
  check((await step(page)) === 'c', 'after Escape the arrow key steps the deck again', await step(page))
  await page.focus('[role=slider]')
  await page.keyboard.press('Space')
  check((await step(page)) === 'd', 'Space on a focused slider still steps the deck', await step(page))
  await ctx.close()
}

// ---- 2. a scaled stage: pointer positions are screen pixels, the stage is CSS-scaled ----
for (const vp of [{ width: 960, height: 540 }, { width: 1280, height: 600 }, { width: 2560, height: 1440 }]) {
  const { page, ctx } = await live('#/livefix/keys/a', vp)
  const scale = await page.$eval('.stage', (e) => new DOMMatrix(getComputedStyle(e).transform).a)
  for (const f of [0.25, 0.75]) {
    await dragTo(page, 'x', f)
    const h = await box(page, '[data-live-slider=x] [role=slider]')
    const z = await box(page, '[data-live-slider=x] .sl-slider-zone')
    const want = z.x + h.width / 2 + f * (z.width - h.width)
    const onePx = (z.width - h.width) / 100 // one step in screen pixels
    check(Math.abs(h.x + h.width / 2 - want) <= onePx, `viewport ${vp.width}x${vp.height} (stage scale ${scale.toFixed(3)}): handle follows the pointer at ${f}`, `${(h.x + h.width / 2).toFixed(1)} vs ${want.toFixed(1)}`)
  }
  await ctx.close()
}

// ---- 3. a phone: touch, big enough, the page does not scroll or step ----
{
  const { page, ctx } = await live('#/livefix/keys/a', { width: 390, height: 844 }, true)
  const h = await box(page, '[data-live-slider=x] [role=slider]')
  const z = await box(page, '[data-live-slider=x] .sl-slider-zone')
  check(h.width >= 43.5 && h.height >= 43.5, 'on a phone the handle is at least 44 CSS pixels', `${h.width.toFixed(1)} x ${h.height.toFixed(1)}`)
  check(z.height >= 43.5, 'on a phone the touch area is at least 44 CSS pixels high', z.height.toFixed(1))
  const cdp = await ctx.newCDPSession(page)
  const touch = (type: string, x?: number, y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y!, id: 1 }] } as never)
  const y = h.y + h.height / 2
  await touch('touchStart', h.x + h.width / 2, y)
  for (let i = 1; i <= 10; i++) await touch('touchMove', h.x + h.width / 2 + ((z.x + z.width * 0.8 - h.x - h.width / 2) * i) / 10, y + i * 4)
  await touch('touchEnd')
  await sleep(100)
  check(Math.abs((await val(page)) - 80) <= 12, 'a touch drag moves the handle', String(await val(page)))
  check((await step(page)) === 'a', 'a touch drag does not step the deck')
  check((await page.evaluate(() => scrollY + scrollX)) === 0, 'a touch drag does not scroll the page')
  await ctx.close()
}

// ---- 4. the stills show the step, whatever was dragged before ----
{
  const still = await openSession(browser, server.url)
  const diff = (a: PNG, b: PNG) => {
    let n = 0
    for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i]! - b.data[i]!) + Math.abs(a.data[i + 1]! - b.data[i + 1]!) + Math.abs(a.data[i + 2]! - b.data[i + 2]!) > 100) n++ // above the faint dot grid of the stage, which a live page does not draw the way a still does (not ours)
    return n
  }
  const slideShot = async (page: Page) => PNG.sync.read(await (await page.$('[data-lab-slide]'))!.screenshot())
  const cases: { slide: string; steps: string[]; input: string; frac: number }[] = [
    { slide: 'curve', steps: ['safe', 'hot'], input: 'current', frac: 0.9 },
    { slide: 'melting', steps: ['bare', 'wax', 'more'], input: 'wax', frac: 0.15 },
    { slide: 'two-inputs', steps: ['gentle', 'hard', 'thin', 'more-water'], input: 'flow', frac: 0.7 },
    { slide: 'cells', steps: ['light', 'heavy', 'limit'], input: 'current', frac: 0.3 },
    { slide: 'one-number', steps: ['base', 'double'], input: 'current', frac: 0.6 },
  ]
  // baseline, not asserted: how far a live page differs from a still on a slide with no live model in it. (The instrument theme draws a faint dot grid that a live page paints slightly differently from a still: about 6000 pixels, each less than 100 apart in summed channels. It is the same on any instrument slide, so the comparison below ignores differences under 100.)
  {
    const { page, ctx } = await live_any('#/demo-components/plot-lines/limit')
    await still.goto('demo-components', 'plot-lines', 'limit')
    const a = await slideShot(page), b = PNG.sync.read(await (await still.page.$('[data-lab-slide]'))!.screenshot())
    let n24 = 0, n100 = 0
    for (let i = 0; i < a.data.length; i += 4) {
      const d = Math.abs(a.data[i]! - b.data[i]!) + Math.abs(a.data[i + 1]! - b.data[i + 1]!) + Math.abs(a.data[i + 2]! - b.data[i + 2]!)
      if (d > 24) n24++
      if (d > 100) n100++
    }
    console.log(`     baseline, slide without a live model: ${n24} pixels differ above 24, ${n100} above 100 (the signal theme has no dot grid; see the note in section 4)`)
    await ctx.close()
  }
  for (const c of cases) {
    const { page, ctx } = await live(`?record#/demo-live/${c.slide}/${c.steps[0]}`) // record: the slide alone, without the tool bar
    // drag at every step, move to the next, wait for the move, and compare with the still of that step
    let worst = 0
    for (let i = 0; i < c.steps.length; i++) {
      await dragTo(page, c.input, c.frac)
      const next = c.steps[(i + 1) % c.steps.length]!
      await page.evaluate((h) => { location.hash = h }, `#/demo-live/${c.slide}/${next}`)
      await sleep(1200) // the move takes 0.6 s on the real clock
      await page.mouse.move(5, 5)
      await still.goto('demo-live', c.slide, next)
      const d = diff(await slideShot(page), PNG.sync.read(await (await still.page.$('[data-lab-slide]'))!.screenshot()))
      worst = Math.max(worst, d)
      if (d > 0) {
        mkdirSync(join(outside, 'diff'), { recursive: true })
        writeFileSync(join(outside, 'diff', `${c.slide}-${next}-live.png`), await (await page.$('[data-lab-slide]'))!.screenshot())
        writeFileSync(join(outside, 'diff', `${c.slide}-${next}-still.png`), await (await still.page.$('[data-lab-slide]'))!.screenshot())
      }
    }
    check(worst === 0, `${c.slide}: after dragging at every step, each step looks like its still`, worst ? `${worst} pixels differ (pictures in ${join(outside, 'diff')})` : '')
    await ctx.close()
  }
  await still.close()
}

// ---- 5. a drag under a manual clock does nothing (still mode) ----
{
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await ctx.newPage()
  await page.goto(`${server.url}/?mode=still`)
  await page.waitForFunction(() => typeof window.__lab !== 'undefined', undefined, { timeout: 30000 })
  await page.evaluate(() => window.__lab.goto('livefix/keys', 'a'))
  await dragTo(page, 'x', 0.9)
  check((await val(page)) === 20, 'in still mode a drag does nothing')
  await ctx.close()
}

await browser.close()
await server.stop()
if (failures.length) {
  console.log(`\n${failures.length} failed`)
  process.exit(1)
}
console.log('\nall live-model checks passed')
