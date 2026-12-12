// Slide transitions in a real browser: interrupted transitions must end in the same picture as still mode, with no leftover layers.
// Run with: node tests/effects.e2e.ts   (starts its own short-lived server)
import { PNG } from 'pngjs'
import { launchBrowser } from '../lab/browser.ts'
import { startServer } from '../lab/server.ts'

const server = await startServer({ keep: false })
const { browser } = await launchBrowser('auto')
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
const failures: string[] = []

async function open(query: string) {
  const page = await ctx.newPage()
  page.on('pageerror', (e) => failures.push(`page error: ${e.message}`))
  await page.goto(`${server.url}/?mode=still${query}`)
  await page.waitForFunction(() => typeof window.__lab !== 'undefined', undefined, { timeout: 30000 })
  return page
}
const diff = (a: PNG, b: PNG) => {
  let n = 0
  for (let i = 0; i < a.data.length; i += 4) {
    if (Math.abs(a.data[i]! - b.data[i]!) + Math.abs(a.data[i + 1]! - b.data[i + 1]!) + Math.abs(a.data[i + 2]! - b.data[i + 2]!) > 24) n++
  }
  return n
}

const still = await open('')
const scenarios: { name: string; start: string; moves: [string, number][]; end: string }[] = [
  { name: 'forward, then back half way (iris)', start: 'morph-steps@stack', moves: [['type/rise', 150], ['morph-steps/stack', 200]], end: 'morph-steps@stack' },
  { name: 'step, step, then next slide', start: 'morph-steps@grid', moves: [['morph-steps/row', 100], ['morph-steps/stack', 100], ['type/rise', 100]], end: 'type@rise' },
  { name: 'quick presses through three slides', start: 'morph-steps@stack', moves: [['type/rise', 120], ['type/scramble', 50], ['type/weight', 50], ['layout/cards', 120]], end: 'layout@cards' },
  { name: 'back through morph and wipe', start: 'layout@mark', moves: [['type/weight', 100], ['morph-steps/stack', 100], ['morph/main', 100]], end: 'morph@main' },
  { name: 'zigzag', start: 'morph@main', moves: [['morph-steps/grid', 80], ['morph/main', 80], ['morph-steps/grid', 80], ['morph-steps/row', 80], ['type/rise', 80], ['morph-steps/row', 80]], end: 'morph-steps@row' },
]

for (const sc of scenarios) {
  const page = await open('&transitions')
  const [s, st] = sc.start.split('@')
  await page.evaluate(([a, b]) => window.__lab.goto(a!, b), [`demo-effects/${s}`, st])
  let t = (await page.evaluate(() => window.__lab.state())).time
  for (const [hash, wait] of sc.moves) {
    await page.evaluate((h) => { location.hash = h }, `#/demo-effects/${hash}`)
    t += wait
    await page.evaluate((ms) => window.__lab.seek(ms), t)
  }
  await page.evaluate((ms) => window.__lab.seek(ms), t + 3000)
  const info = await page.evaluate(() => ({
    layers: document.querySelectorAll('[data-layer]').length,
    marked: document.querySelectorAll('[data-lab-slide]').length,
    leftover: [...document.querySelectorAll<HTMLElement>('[data-morph]')].filter((e) => e.style.transform).length,
  }))
  const got = PNG.sync.read(await page.screenshot())
  const [es, est] = sc.end.split('@')
  await still.evaluate(([a, b]) => window.__lab.goto(a!, b), [`demo-effects/${es}`, est])
  const d = diff(got, PNG.sync.read(await still.screenshot()))
  const ok = d === 0 && info.layers === 1 && info.marked === 1 && info.leftover === 0
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${sc.name}${ok ? '' : `: ${d} pixels differ, ${JSON.stringify(info)}`}`)
  if (!ok) failures.push(sc.name)
  await page.close()
}

await browser.close()
await server.stop()
if (failures.length) {
  console.log(`\n${failures.length} failed`)
  process.exit(1)
}
console.log('\nall transition checks passed')
