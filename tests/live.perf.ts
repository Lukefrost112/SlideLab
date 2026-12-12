// How fast the slide answers a drag. Run alone: node tests/live.perf.ts   (on a shared machine: run-heavy --alone node tests/live.perf.ts)
// For every pointer move it records, in the page: the time from the event (its own timestamp) until the page has the new numbers in the DOM,
// the time the handler itself took, and whether the numbers were already in the DOM when the next animation frame was about to be drawn.
import { startServer } from '../lab/server.ts'
import { launchBrowser } from '../lab/browser.ts'

const server = await startServer({ keep: false })
const { browser, renderer } = await launchBrowser('auto')
console.log(`renderer: ${renderer}`)
const q = (v: number[], p: number) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(p * v.length))]!
const rows: string[] = []

for (const rate of [1, 4]) {
  for (const [slide, step, input] of [['one-number', 'base', 'current'], ['curve', 'safe', 'current'], ['melting', 'wax', 'wax'], ['two-inputs', 'hard', 'flow'], ['cells', 'heavy', 'current']] as const) {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
    const page = await ctx.newPage()
    await page.goto(`${server.url}/#/demo-live/${slide}/${step}`)
    await page.waitForSelector('[data-lab-slide] [role=slider]')
    await page.evaluate(() => document.fonts.ready)
    await new Promise((r) => setTimeout(r, 1500))
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    const sel = `[data-live-slider=${input}]`
    const h = (await (await page.$(`${sel} [role=slider]`))!.boundingBox())!
    const z = (await (await page.$(`${sel} .sl-slider-zone`))!.boundingBox())!
    // in the page: record every pointer move
    await page.evaluate((s) => {
      const handle = document.querySelector<HTMLElement>(`${s} [role=slider]`)!
      const rec: { latency: number; cost: number; sameFrame: boolean }[] = []
      ;(window as unknown as { rec: typeof rec }).rec = rec
      let pending: { t0: number; got: number; value: string; frame: boolean } | null = null
      const mo = new MutationObserver(() => {
        if (pending && pending.got === 0) pending.got = performance.now()
      })
      mo.observe(document.querySelector('[data-lab-slide]')!, { subtree: true, childList: true, attributes: true, characterData: true })
      window.addEventListener('pointermove', (e) => {
        const before = performance.now()
        const prev = handle.getAttribute('aria-valuenow')
        const item = { t0: e.timeStamp, got: 0, value: '', frame: false }
        pending = item
        requestAnimationFrame(() => {
          // the next frame is about to be drawn: is the new value already in the page?
          item.frame = item.got > 0 || handle.getAttribute('aria-valuenow') === prev
          if (item.got > 0) rec.push({ latency: item.got - item.t0, cost: item.got - before, sameFrame: item.frame })
          else if (handle.getAttribute('aria-valuenow') === prev) rec.push({ latency: 0, cost: 0, sameFrame: true }) // the value did not change (same grid position)
        })
      }, true)
    }, sel)
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
    await page.mouse.down()
    const y = h.y + h.height / 2
    for (let sweep = 0; sweep < 3; sweep++) {
      for (let i = 0; i <= 60; i++) await page.mouse.move(z.x + 40 + ((z.width - 80) * (sweep % 2 ? 60 - i : i)) / 60, y)
    }
    await page.mouse.up()
    await new Promise((r) => setTimeout(r, 300))
    const rec = await page.evaluate(() => (window as unknown as { rec: { latency: number; cost: number; sameFrame: boolean }[] }).rec)
    const changed = rec.filter((r) => r.latency > 0)
    const lat = changed.map((r) => r.latency), cost = changed.map((r) => r.cost)
    const same = rec.filter((r) => r.sameFrame).length
    rows.push(`${rate}x CPU  ${slide.padEnd(11)} moves ${String(changed.length).padStart(3)}  event->DOM ms p50 ${q(lat, 0.5).toFixed(1)} p95 ${q(lat, 0.95).toFixed(1)} max ${Math.max(...lat).toFixed(1)}   handler ms p50 ${q(cost, 0.5).toFixed(1)} p95 ${q(cost, 0.95).toFixed(1)} max ${Math.max(...cost).toFixed(1)}   in the same frame ${same}/${rec.length}`)
    console.log(rows.at(-1))
    await ctx.close()
  }
}
await browser.close()
await server.stop()
