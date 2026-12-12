// Live 3D checks in a real browser (the lab's own inspect and export always seek the clock; these use the real-time clock the way a person does).
// Run with: node tests/three.e2e.ts   (starts its own short-lived server; GPU if there is one, else software)
import { launchBrowser } from '../lab/browser.ts'
import { startServer } from '../lab/server.ts'

const server = await startServer({ keep: false })
const { browser, renderer } = await launchBrowser('auto')
console.log(`renderer: ${renderer}`)
const failures: string[] = []
const check = (ok: boolean, what: string, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !detail ? '' : `: ${detail}`}`)
  if (!ok) failures.push(what)
}
type Hook = { stats: { frames: number; skipped: number }; level: string; moving(): boolean }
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

// 3. The level can be forced from the address, and is kept.
for (const level of ['high', 'medium', 'low', 'still']) {
  const page = await open(`quality=${level}&debug=3d`)
  await page.waitForTimeout(1500)
  const got = await page.evaluate(() => window.__lab3d!.level)
  check(got === level, `?quality=${level} is honoured`, got)
  await page.context().close()
}

await browser.close()
await server.stop()
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1) }
console.log('\nall 3D live checks passed')
