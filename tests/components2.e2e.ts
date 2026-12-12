// Live-mode checks of the track A2 components in a real browser (BeforeAfter: mouse, touch, keyboard, scaled stage). Run: node tests/components2.e2e.ts
import { launchBrowser } from '../lab/browser.ts'
import { withServer } from '../lab/server.ts'

let failed = 0
const check = (ok: boolean, what: string, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : ': ' + detail}`); if (!ok) failed++ }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

await withServer(async (url) => {
  const { browser } = await launchBrowser()
  for (const viewport of [{ width: 960, height: 540 }, { width: 1280, height: 720 }]) {
    const ctx = await browser.newContext({ viewport, hasTouch: true })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`${url}/#/demo-components-2/before-after/start`)
    await page.waitForSelector('.sl-ba-handle')
    await sleep(1500)
    const tag = `${viewport.width}px`
    const scale = await page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.stage')!).transform).a)
    check(Math.abs(scale - viewport.width / 1920) < 0.01, `${tag}: stage is scaled`, String(scale))
    const val = () => page.$eval('.sl-ba-handle', (e) => Number(e.getAttribute('aria-valuenow')))
    const step = () => page.evaluate(() => window.__lab.state().step ?? '')
    const boxRect = () => page.$eval('.sl-ba', (e) => { const r = e.getBoundingClientRect(); return { left: r.left, width: r.width } })
    check((await step()) === 'start' && (await val()) === 50, `${tag}: starts at step start, divider 50`, `${await step()} ${await val()}`)

    // mouse drag
    const h = (await page.$('.sl-ba-handle'))!
    const hb = (await h.boundingBox())!
    const br = await boxRect()
    const cx = hb.x + hb.width / 2, cy = hb.y + hb.height / 2
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + 120, cy, { steps: 6 })
    await page.mouse.move(cx + 200, cy, { steps: 6 })
    await page.mouse.up()
    const want = Math.round((0.5 + 200 / br.width) * 100)
    check(Math.abs((await val()) - want) <= 1, `${tag}: mouse drag moves the divider by the pointer's share of the box`, `${await val()} vs ${want}`)
    check((await step()) === 'start', `${tag}: mouse drag does not step the deck`, await step())
    // a plain click on the handle does not step either
    const hb2 = (await h.boundingBox())!
    await page.mouse.click(hb2.x + hb2.width / 2, hb2.y + hb2.height / 2)
    check((await step()) === 'start', `${tag}: click on the handle does not step the deck`, await step())

    // touch drag, through the protocol so the browser makes real touch and pointer events
    const cdp = await ctx.newCDPSession(page)
    const hb3 = (await h.boundingBox())!
    const tx = hb3.x + hb3.width / 2, ty = hb3.y + hb3.height / 2
    const before = await val()
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tx, y: ty }] })
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: tx - i * 20, y: ty }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await sleep(100)
    const wantT = Math.round(before - (160 / br.width) * 100)
    check(Math.abs((await val()) - wantT) <= 1, `${tag}: touch drag moves the divider`, `${await val()} vs ${wantT}`)
    check((await step()) === 'start', `${tag}: touch drag does not step the deck`, await step())

    // keyboard: Tab to the handle, arrows move it, the deck stays; Escape hands the keys back
    await page.evaluate(() => (document.querySelector('.sl-ba-handle') as HTMLElement).focus())
    const v0 = await val()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    check((await val()) === Math.min(100, v0 + 10), `${tag}: arrow keys move the divider by 5`, `${v0} -> ${await val()}`)
    check((await step()) === 'start', `${tag}: arrow keys on the handle do not step the deck`, await step())
    await page.keyboard.press('Home')
    check((await val()) === 0, `${tag}: Home puts the divider at 0`, String(await val()))
    await page.keyboard.press('Escape')
    await page.keyboard.press('ArrowRight')
    await sleep(1800)
    check((await step()) === 'left', `${tag}: after Escape the arrow key steps the deck`, await step())
    check(Math.abs((await val()) - 92) <= 1, `${tag}: a step puts the divider where the step says (92)`, String(await val()))
    // back
    await page.keyboard.press('ArrowLeft')
    await sleep(1800)
    check((await step()) === 'start' && (await val()) === 50, `${tag}: going back restores the first position, overriding the earlier drag`, `${await step()} ${await val()}`)
    // a drag, then a step: the step wins
    const hb4 = (await h.boundingBox())!
    await page.mouse.move(hb4.x + hb4.width / 2, hb4.y + hb4.height / 2)
    await page.mouse.down(); await page.mouse.move(hb4.x - 100, hb4.y + hb4.height / 2, { steps: 5 }); await page.mouse.up()
    await page.keyboard.press('ArrowRight')
    await sleep(1800)
    check((await step()) === 'left' && Math.abs((await val()) - 92) <= 1, `${tag}: a step after a drag wins over the drag`, `${await step()} ${await val()}`)
    // the shell's own swipe still works on the rest of the slide (so the checks above prove the divider shields its drag)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: 120 }] })
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120 + i * 20, y: 120 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await sleep(1800)
    check((await step()) === 'start', `${tag}: a swipe elsewhere on the slide steps the deck back`, await step())
    check(errors.length === 0, `${tag}: no page errors`, errors.join('; '))
    await ctx.close()
  }
  // still mode: the divider is where the step says, and nothing else
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await ctx.newPage()
  await page.goto(`${url}/?mode=still`)
  await page.waitForFunction(() => typeof window.__lab !== 'undefined')
  await page.evaluate(() => window.__lab.goto('demo-components-2/before-after', 'right'))
  const v = await page.$eval('.sl-ba-handle', (e) => Number(e.getAttribute('aria-valuenow')))
  check(v === 8, 'still: step "right" shows the divider at 8', String(v))
  await browser.close()
})
console.log(failed ? `${failed} FAILED` : 'all ok')
process.exit(failed ? 1 : 0)
