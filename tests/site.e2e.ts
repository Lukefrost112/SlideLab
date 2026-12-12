// Browser check of the demo website. Run with: npm run test:site   (builds dist/site first)
// Serves the built folder from a sub-path (/abc/), where an absolute address in the page would fail, and proves for a phone, a tablet and a
// desktop width: no failed request, no console error, the live deck opens and steps (buttons, and tap or click on the slide), no sideways scroll.
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import type { Page } from 'playwright'
import { launchBrowser } from '../lab/browser.ts'

const root = resolve(process.argv[2] ?? 'dist/site')
const shots = process.env.SITE_SHOTS
const PREFIX = '/abc/'
if (!existsSync(join(root, 'index.html'))) throw new Error(`No built site in ${root}. Run: node lab/cli.ts site`)
if (shots) mkdirSync(shots, { recursive: true })

const failures: string[] = []
const check = (ok: boolean, what: string, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !detail ? '' : `: ${detail}`}`)
  if (!ok) failures.push(what)
}

const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.png': 'image/png', '.pdf': 'application/pdf', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
}
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x')
  if (!url.pathname.startsWith(PREFIX)) { res.writeHead(404).end('outside the sub-path'); return }
  let file = resolve(root, decodeURIComponent(url.pathname.slice(PREFIX.length)))
  if (!file.startsWith(root)) { res.writeHead(403).end(); return }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file)) { res.writeHead(404).end('not found'); return }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
})
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}${PREFIX}`

const { browser, renderer } = await launchBrowser('auto')
console.log(`site ${root} at ${base}  (${renderer})`)

const sideways = (page: Page) => page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth, body: document.body.scrollWidth }))
const counter = async (page: Page) => ({ at: Number(await page.locator('#count-at').textContent()), of: Number((await page.locator('#count-of').textContent()) ?? 0) })

/** The deck itself, opened on a phone or tablet: buttons and swipes, upright and sideways, and lists that fit. */
async function onAPhone(page: Page, tag: string, width: number, height: number): Promise<void> {
  await page.goto(`${base}demo/`, { waitUntil: 'load' })
  const cards = page.locator('.cards a')
  await cards.first().waitFor({ timeout: 15000 })
  check((await cards.count()) > 0, `${tag}: the list of decks is not empty`)
  await cards.first().click()
  await page.locator('.thumb').first().waitFor()
  const wide = await page.locator('.thumb').evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().right)))
  check(wide <= width, `${tag}: thumbnails fit the screen`, `${wide} > ${width}`)
  await page.locator('.grid a').first().click()
  const count = page.locator('.touch-nav [data-do=count]')
  const is = (at: number) => page.waitForFunction((n) => document.querySelector('.touch-nav [data-do=count]')?.textContent?.startsWith(`${n} /`), at, { timeout: 10000 })
  await is(1)
  for (const way of ['upright', 'sideways'] as const) {
    const [w, h] = way === 'upright' ? [width, height] : [height, width]
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(300)
    await page.locator('.touch-nav [data-do=next]').tap()
    await is(2)
    await page.locator('.touch-nav [data-do=back]').tap()
    await is(1)
    const cover = await page.evaluate(() => {
      const s = document.querySelector('.stage')!.getBoundingClientRect()
      return [...document.querySelectorAll('.touch-nav button')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < s.right - 1 && r.right > s.left + 1 && r.top < s.bottom - 1 && r.bottom > s.top + 1 }).length
    })
    // A tablet held sideways has almost the shape of a slide, so there the buttons may lie on it.
    if (w / h > 1.9 || w < h) check(cover === 0, `${tag}: ${way}, the buttons do not cover the slide`, `${cover} do`)
    check(true, `${tag}: ${way}, Next and Back work`)
    if (shots) await page.screenshot({ path: join(shots, `${tag.replace(' ', '-')}-deck-${way}.png`) })
  }
  await page.setViewportSize({ width, height })
  const swipe = (from: number, to: number) => page.evaluate(([a, b]) => {
    const el = document.querySelector('.stage')!
    const fire = (type: string, x: number) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] })) }
    fire('touchstart', a!); fire('touchend', b!)
  }, [from, to])
  await swipe(300, 100)
  await is(2)
  await swipe(100, 300)
  await is(1)
  check(true, `${tag}: swipes step forward and back (${await count.textContent()})`)
}

async function run(name: string, width: number, height: number, touch: boolean): Promise<void> {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 })
  const page = await ctx.newPage()
  const bad: string[] = []
  const requests: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') bad.push(`console error: ${m.text()}`) })
  page.on('pageerror', (e) => bad.push(`page error: ${e.message}`))
  page.on('requestfailed', (r) => bad.push(`request failed: ${r.url()} ${r.failure()?.errorText ?? ''}`))
  page.on('response', (r) => { requests.push(r.url()); if (r.status() >= 400) bad.push(`HTTP ${r.status()}: ${r.url()}`) })
  const tag = `${name} ${width}px`

  await page.goto(base, { waitUntil: 'load' })
  await page.waitForTimeout(300)
  let w = await sideways(page)
  check(w.scroll <= w.client && w.body <= w.client, `${tag}: no sideways scroll before the deck starts`, JSON.stringify(w))
  if (shots) await page.screenshot({ path: join(shots, `${name}-${width}-top.png`) })

  // Computers start the deck by themselves; phones and tablets show a start button.
  if (touch) {
    check(await page.locator('#go').isVisible(), `${tag}: start button is shown`)
    check((await page.locator('iframe').count()) === 0, `${tag}: no iframe until the button is pressed`)
    await page.locator('#go').click()
  }
  const frameEl = page.locator('iframe')
  await frameEl.waitFor({ state: 'attached' })
  const inner = page.frameLocator('iframe')
  await inner.locator('.stage').waitFor({ timeout: 30000 })
  await page.waitForFunction(() => Number(document.getElementById('count-of')?.textContent) > 0, null, { timeout: 30000 })
  const first = await counter(page)
  check(first.at === 1 && first.of > 1, `${tag}: live deck reports its position`, JSON.stringify(first))
  check(await page.locator('#prev').isDisabled(), `${tag}: previous is off on the first step`)
  const iframeUrl = page.frames().find((f) => f.url().includes('/demo/'))?.url() ?? ''
  check(iframeUrl.startsWith(`${base}demo/`), `${tag}: the deck is served from under the sub-path`, iframeUrl)

  await page.locator('#next').click()
  await page.waitForFunction(() => Number(document.getElementById('count-at')?.textContent) === 2, null, { timeout: 15000 })
  check(true, `${tag}: Next button steps forward (2 / ${first.of})`)
  const after = page.frames().find((f) => f.url().includes('/demo/'))?.url() ?? ''
  check(after !== iframeUrl, `${tag}: the deck's own address moved with the step`, after)

  // A tap or click on the slide steps forward too.
  const box = (await frameEl.boundingBox())!
  if (touch) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForFunction(() => Number(document.getElementById('count-at')?.textContent) === 3, null, { timeout: 15000 })
  check(true, `${tag}: ${touch ? 'tap' : 'click'} on the slide steps forward (3 / ${first.of})`)

  await page.locator('#prev').click()
  await page.waitForFunction(() => Number(document.getElementById('count-at')?.textContent) === 2, null, { timeout: 15000 })
  check(true, `${tag}: Previous button steps back`)

  if (!touch) {
    // Keys go to the deck once it has focus (after a click on it).
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForFunction(() => Number(document.getElementById('count-at')?.textContent) === 3, null, { timeout: 15000 })
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(() => Number(document.getElementById('count-at')?.textContent) === 4, null, { timeout: 15000 })
    check(true, `${tag}: arrow key steps forward once the deck has focus`)
  }

  const href = await page.locator('#full').getAttribute('href')
  check(!!href && href.startsWith('demo/#/') && href.split('/').length > 3, `${tag}: full-screen link follows the slide`, String(href))

  await page.waitForTimeout(500)
  w = await sideways(page)
  check(w.scroll <= w.client && w.body <= w.client, `${tag}: no sideways scroll with the deck running`, JSON.stringify(w))
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(400)
  w = await sideways(page)
  check(w.scroll <= w.client, `${tag}: no sideways scroll at the bottom of the page`, JSON.stringify(w))
  check((await page.locator('img').evaluateAll((els) => els.filter((i) => !(i as HTMLImageElement).complete || (i as HTMLImageElement).naturalWidth === 0).length)) === 0, `${tag}: every picture loaded`)
  if (shots) {
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(shots, `${name}-${width}-live.png`) })
    await page.screenshot({ path: join(shots, `${name}-${width}-full.png`), fullPage: true })
  }

  // The full-screen link opens the deck itself, still under the sub-path.
  await page.goto(new URL(href!, base).href, { waitUntil: 'load' })
  await page.locator('.stage').waitFor({ timeout: 30000 })
  check(page.url().startsWith(`${base}demo/`), `${tag}: "Present full screen" opens the deck under the sub-path`, page.url())

  if (touch) await onAPhone(page, tag, width, height)
  else check(!(await page.locator('.touch-nav').isVisible()), `${tag}: no finger buttons with a mouse`)

  check(requests.every((u) => u.startsWith(base)), `${tag}: every request stays under the sub-path`, requests.find((u) => !u.startsWith(base)) ?? '')
  check(bad.length === 0, `${tag}: no failed request, no console error`, bad.join(' | '))
  await ctx.close()
}

try {
  await run('phone', 390, 844, true)
  await run('tablet', 768, 1024, true)
  await run('desktop', 1440, 900, false)
} finally {
  await browser.close()
  server.close()
}

// The built demo is marked noindex too.
const demo = readFileSync(join(root, 'demo', 'index.html'), 'utf8')
check(/name="robots" content="noindex"/.test(demo), 'the built demo is marked noindex')
check(/name="robots" content="noindex"/.test(readFileSync(join(root, 'index.html'), 'utf8')), 'the landing page is marked noindex')
// The site is given to other people: it must not say where on this computer it was built.
const leaks = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(html|js|css|json)$/.test(f))
  .filter((f) => { const t = readFileSync(join(root, f), 'utf8'); return t.includes(homedir()) || t.includes(process.cwd()) })
check(leaks.length === 0, 'no file names a folder of this computer', leaks.slice(0, 3).join(', '))
// Design comments are for the dev server: nothing of them (the tools, the comment API, the draft store) is in a built site.
const withComments = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(html|js|css)$/.test(f))
  .filter((f) => { const t = readFileSync(join(root, f), 'utf8'); return t.includes('lab-cm-') || t.includes('/api/comments') || t.includes('slidelab.comment-draft') })
check(withComments.length === 0, 'no file of the built site holds the comment tools', withComments.slice(0, 3).join(', '))

console.log(failures.length === 0 ? '\nall site checks passed' : `\n${failures.length} FAILED:\n  ${failures.join('\n  ')}`)
process.exit(failures.length === 0 ? 0 : 1)
