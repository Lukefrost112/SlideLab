// Opens the tour of a running site, clicks every number, steps through it and goes back. Prints only problems and a total.   node tools/walk-site.mjs https://host/demo/ out
import { chromium } from 'playwright'
const base = process.argv[2], out = process.argv[3]
const b = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] })
for (const [name, vp, touch] of [['laptop', { width: 1440, height: 810 }, false], ['phone', { width: 844, height: 390 }, true]]) {
  const c = await b.newContext({ viewport: vp, hasTouch: touch, isMobile: touch }); const p = await c.newPage()
  let where = 'start'; const bad = []
  p.on('pageerror', (e) => bad.push(`${where}: ${e.message.slice(0, 140)}`)); p.on('console', (m) => m.type() === 'error' && bad.push(`${where}: console ${m.text().slice(0, 140)}`))
  p.on('response', (r) => r.status() >= 400 && bad.push(`${where}: ${r.status()} ${r.url().slice(-60)}`))
  await p.goto(base + '#/tour/contents', { waitUntil: 'networkidle' })
  const ids = []
  for (const page of ['contents', 'moves']) {
    await p.goto(base + `#/tour/${page}`); await p.waitForTimeout(2500)
    ids.push(...(await p.$$eval('.tour-contents a', (a) => a.map((x) => x.getAttribute('href').split('/').pop()))).map((id) => [page, id]))
  }
  let n = 0; const list = touch ? ids.filter((_, i) => i % 6 === 0) : ids
  for (const [page, id] of list) {
    where = id
    await p.goto(base + `#/tour/${page}`); await p.waitForSelector(`.tour-contents a[href$='/${id}']`)
    await p.click(`.tour-contents a[href$='/${id}']`)
    await p.waitForTimeout(900)
    if (!p.url().includes(`/tour/${id}`)) bad.push(`${id}: click went to ${p.url().split('#')[1]}`)
    const text = await p.evaluate(() => document.querySelector('.stage')?.textContent?.length ?? 0)
    if (text < 5) bad.push(`${id}: empty`)
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500)
    n++
  }
  await p.screenshot({ path: `${out}-${name}.png` })
  console.log(`${name}: ${n} of ${ids.length} numbers opened, ${bad.length} problems`); bad.slice(0, 15).forEach((x) => console.log('  ' + x)); await c.close()
}
await b.close()
