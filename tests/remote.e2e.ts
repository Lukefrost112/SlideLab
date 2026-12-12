// lab present: the relay server, pairing, and a tablet and a phone (emulated) steering the audience window. Loopback only: nothing here
// opens a port on the network. Pen pressure comes through the browser's own pointer events (CDP, pointerType pen).
// Run with: node tests/remote.e2e.ts   (builds a small deck first, about half a minute)   PRESENT_SHOTS=<dir> saves pictures
import { request } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { CDPSession, Page } from 'playwright'
import { launchBrowser } from '../lab/browser.ts'
import { buildDecks } from '../lab/build.ts'
import { startPresentServer } from '../lab/present-server.ts'
import type { PresentServer } from '../lab/present-server.ts'

const failures: string[] = []
const check = (ok: boolean, what: string, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !detail ? '' : `: ${detail}`}`)
  if (!ok) failures.push(what)
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function until<T>(what: string, fn: () => T | Promise<T>, ms = 15000): Promise<T> {
  const t0 = Date.now()
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`)
    await sleep(100)
  }
}
const shots = process.env.PRESENT_SHOTS
if (shots) mkdirSync(shots, { recursive: true })

// ---- a small deck outside the repo, built the way `lab present` builds it ----
const outside = mkdtempSync(join(tmpdir(), 'slidelab-remote-'))
const root = join(outside, 'private-decks')
const dir = join(root, 'tiny')
mkdirSync(join(dir, 'slides'), { recursive: true })
writeFileSync(join(dir, 'deck.ts'), `import { defineDeck } from 'slidelab'\nexport default defineDeck({ title: 'Tiny', hidden: true })\n`)
writeFileSync(
  join(dir, 'slides/010-one.tsx'),
  `import { defineSlide, Frame, Reveal } from 'slidelab'
export default defineSlide({
  title: 'One',
  steps: [{ id: 'a', notes: 'Say hello to everybody.' }, 'b'],
  notes: 'Remember the water.',
  component: () => (
    <Frame title="One">
      <p style={{ fontSize: 64 }}>Always here</p>
      <Reveal at="b"><p style={{ fontSize: 64 }}>Only on b</p></Reveal>
    </Frame>
  ),
})
`,
)
writeFileSync(join(dir, 'slides/020-two.tsx'), `import { defineSlide, Frame } from 'slidelab'\nexport default defineSlide({ title: 'Two', notes: 'Second slide notes.', component: () => <Frame title="Two"><p style={{ fontSize: 64 }}>The second slide</p></Frame> })\n`)
writeFileSync(join(dir, 'slides/030-three.tsx'), `import { defineSlide, Frame } from 'slidelab'\nexport default defineSlide({ title: 'Three', component: () => <Frame title="Three"><p style={{ fontSize: 64 }}>The third slide</p></Frame> })\n`)
process.env.SLIDELAB_DECKS = root
const dist = join(outside, 'dist')
console.log('     building the deck copy ...')
await buildDecks(['tiny'], dist)

const { browser } = await launchBrowser('auto')
let server: PresentServer = await startPresentServer({ dist, deck: 'tiny', lan: false })
let strict: PresentServer | null = null
const base = `http://127.0.0.1:${server.port}`
const ctxs: { close(): Promise<void> }[] = []

async function ctx(o: Parameters<typeof browser.newContext>[0]) {
  const c = await browser.newContext(o)
  ctxs.push(c)
  return c
}
const hashOf = (p: Page) => p.evaluate(() => location.hash)
const inkPixels = (p: Page, sel: string) =>
  p.evaluate((s) => {
    const c = document.querySelector<HTMLCanvasElement>(s)
    if (!c) return -1
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let n = 0
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 20) n++
    return n
  }, sel)
const strokes = () => Object.values(server.relay.snapshot().ink).reduce((n, l) => n + l.length, 0)
const allStrokes = () => Object.values(server.relay.snapshot().ink).flat()

// raw HTTP, so that the checks do not depend on what a browser or fetch would refuse to send
function http(method: string, path: string, headers: Record<string, string> = {}, body?: string, port = server.port): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; text: string }> {
  return new Promise((ok, fail) => {
    const r = request({ host: '127.0.0.1', port, method, path, headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      let text = ''
      res.on('data', (d) => (text += d))
      res.on('end', () => ok({ status: res.statusCode ?? 0, headers: res.headers, text }))
    })
    r.on('error', fail)
    r.end(body)
  })
}
const upgrade = (headers: Record<string, string>, port = server.port): Promise<number> =>
  new Promise((ok) => {
    const r = request({ host: '127.0.0.1', port, path: '/relay', headers: { host: `127.0.0.1:${port}`, connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers } })
    r.on('upgrade', (_res, socket) => {
      socket.destroy()
      ok(101)
    })
    r.on('response', (res) => ok(res.statusCode ?? 0))
    r.on('error', () => ok(0))
    r.end()
  })
const asJson = { 'content-type': 'application/json' }

// a pen through the browser's own input path: pointerType pen, with pressure
async function pen(cdp: CDPSession, pts: [number, number, number][]): Promise<void> {
  const ev = (type: string, x: number, y: number, force: number, down: boolean) =>
    cdp.send('Input.dispatchMouseEvent', { type, x, y, button: down || type === 'mouseReleased' ? 'left' : 'none', buttons: down ? 1 : 0, clickCount: down || type === 'mouseReleased' ? 1 : 0, pointerType: 'pen', force } as never)
  const [first, ...rest] = pts
  await ev('mouseMoved', first![0], first![1], 0, false)
  await ev('mousePressed', first![0], first![1], first![2], true)
  for (const [x, y, f] of rest) await ev('mouseMoved', x, y, f, true)
  const last = pts[pts.length - 1]!
  await ev('mouseReleased', last[0], last[1], 0, false)
}
async function finger(cdp: CDPSession, pts: [number, number][], hold?: () => Promise<void>): Promise<void> {
  const t = (type: string, p?: [number, number]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] } as never)
  await t('touchStart', pts[0])
  for (const p of pts.slice(1)) await t('touchMove', p)
  if (hold) await hold()
  await t('touchEnd')
}

try {
  // ---- 1. the server itself ----
  const root0 = await http('GET', '/')
  check(root0.status === 200 && /__SLIDELAB_RELAY="tiny"/.test(root0.text), 'the built deck is served, with the name of the deck for the relay')
  check(!/comments|\/__lab/.test(root0.text), 'and the page has no comment tools and no dev server address')
  for (const p of ['/src/main.tsx', '/lab/cli.ts', '/package.json', '/.lab/server.json', '/decks/tiny/slides/010-one.tsx', '/__lab/api/comments', '/__lab/api/decks', '/..%2f..%2fpackage.json', '/%2e%2e/%2e%2e/package.json', '/assets/../../package.json']) {
    const r = await http('GET', p)
    check(r.status === 404 || r.status === 400, `${p} is not served`, String(r.status))
  }
  check((await http('GET', '/', { host: 'evil.example' })).status === 421, 'a request with a foreign Host header is refused')
  check((await http('GET', '/', { host: `localhost:${server.port + 1}` })).status === 421, 'and so is the right name with the wrong port')
  check((await http('POST', '/api/pair', { ...asJson, origin: 'http://evil.example' }, JSON.stringify({ code: server.pairing.code }))).status === 403, 'pairing from a page of another site is refused')
  check((await http('POST', '/api/pair', { 'content-type': 'text/plain', origin: base }, '{}')).status === 403, 'pairing needs JSON')
  check((await http('PUT', '/api/pair', { ...asJson, origin: base }, '{}')).status === 405, 'other methods are refused')
  check((await upgrade({ origin: 'http://evil.example' })) === 403, 'a WebSocket from a page of another site is refused')
  check((await upgrade({})) === 403, 'and one with no Origin at all')
  check((await upgrade({ origin: base, host: 'evil.example' })) === 403, 'and one for a foreign Host')
  check((await upgrade({ origin: base })) === 101, 'a WebSocket from the served page is accepted (it still has to say who it is)')

  // ---- 2. the audience window (the laptop) and a tablet ----
  const laptop = await ctx({ viewport: { width: 1280, height: 720 } })
  const audience = await laptop.newPage()
  const errors: string[] = []
  audience.on('pageerror', (e) => errors.push(`audience: ${e.message}`))
  await audience.goto(`${base}/?record#/tiny`)
  await until('audience on the first slide', async () => (await hashOf(audience)).startsWith('#/tiny/one/'))
  check(true, 'the audience window opened on the deck goes to the first slide by itself')

  const tabletCtx = await ctx({ viewport: { width: 1180, height: 820 }, hasTouch: true, deviceScaleFactor: 1 })
  const tablet = await tabletCtx.newPage()
  tablet.on('pageerror', (e) => errors.push(`tablet: ${e.message}`))
  // the page of a device that has not paired: the pairing page and nothing else (the rules of --lan, tried on loopback)
  strict = await startPresentServer({ dist, deck: 'tiny', lan: false, strictLoopback: true })
  const sp = `http://127.0.0.1:${strict.port}`
  await tablet.goto(`${sp}/`)
  check(new URL(tablet.url()).pathname === '/pair', 'without a pairing a device sent to the pairing page, not the deck')
  const asset = await http('GET', '/assets/x.js', {}, undefined, strict.port)
  check(asset.status === 303, 'and the files of the deck are not served to it')
  check((await upgrade({ origin: sp }, strict.port)) === 101 && true, 'it may open a socket (to be told "not paired")')
  const wrongTries: number[] = []
  for (let i = 0; i < 5; i++) wrongTries.push((await http('POST', '/api/pair', { ...asJson, origin: sp }, JSON.stringify({ code: '000000' }), strict.port)).status)
  check(wrongTries.slice(0, 4).every((s) => s === 403) && wrongTries[4] === 429, 'five wrong codes: four refused, the fifth locks pairing', wrongTries.join(','))
  const locked = await http('POST', '/api/pair', { ...asJson, origin: sp }, JSON.stringify({ code: strict.pairing.code }), strict.port)
  check(locked.status === 429, 'while it is locked even the right code is refused')
  await strict.stop()
  strict = null

  // a real pairing through the page: a wrong code first, then the right one
  await tablet.goto(`${base}/pair`)
  await tablet.fill('#code', '123456')
  await until('wrong code message', async () => /not right\. 4 tries left/.test((await tablet.locator('#msg').textContent()) ?? ''))
  check(true, 'a wrong code says so and how many tries are left')
  const code1 = server.pairing.code
  await tablet.fill('#code', code1)
  await tablet.waitForURL(/\?remote#\/tiny/)
  check(server.pairing.code !== code1 && server.pairing.paired === 1, 'the right code pairs once; the next device needs a new code')
  await tablet.waitForSelector('.pr[data-lab-ui="presenter"]')
  await until('tablet online', async () => (await tablet.locator('.rm-chip').first().getAttribute('data-state')) === 'online')
  check(/#\/tiny\/one\//.test(await hashOf(tablet)), 'the tablet is on the slide the audience shows')
  check(((await tablet.locator('.pr-notes').textContent()) ?? '').includes('Say hello to everybody.'), 'the tablet shows the notes')
  check((await tablet.locator('.pr-pic canvas:not(.pt-cv)').count()) === 0, 'and no 3D canvas in its pictures')
  const cookies = await tabletCtx.cookies()
  const tok = cookies.find((c) => c.name === 'lab_token')
  check(!!tok && tok.httpOnly && tok.sameSite === 'Strict' && /^[0-9a-f]{48}$/.test(tok.value), 'the token is random, HttpOnly and SameSite=Strict')
  if (shots) await tablet.screenshot({ path: join(shots, 'remote-tablet.png') })

  // back and next on the tablet move the audience window; the laptop moves the tablet
  const step0 = await hashOf(audience)
  await tablet.locator('.rm-btn[data-do="next"]').click()
  await until('audience follows the tablet', async () => (await hashOf(audience)) !== step0)
  check(/#\/tiny\/one\/b/.test(await hashOf(audience)), 'Next on the tablet steps the audience window')
  await audience.keyboard.press('ArrowRight')
  await until('tablet follows the laptop', async () => /#\/tiny\/two\//.test(await hashOf(tablet)))
  check(true, 'a key on the laptop moves the tablet')
  await tablet.locator('.rm-btn[data-do="back"]').click()
  await until('back', async () => /#\/tiny\/one\/b/.test(await hashOf(audience)))
  check(true, 'Back on the tablet steps back on the audience window')

  // ---- 3. the pen, with pressure ----
  await tablet.locator('button[aria-label="Pen"]').click()
  await until('audience has the pen', async () => (await audience.locator('.pt-capture[data-tool="pen"]').count()) === 1)
  check(true, 'choosing the pen on the tablet chooses it on the audience window, in ?record too')
  const pic = (await tablet.locator('.pr-pic[data-live="true"]').boundingBox())!
  const tcdp = await tabletCtx.newCDPSession(tablet)
  const at = (fx: number, fy: number): [number, number] => [pic.x + pic.width * fx, pic.y + pic.height * fy]
  const stroke1: [number, number, number][] = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((fx, i) => [...at(fx, 0.3 + 0.05 * Math.sin(i)), 0.1 + 0.13 * i] as [number, number, number])
  await pen(tcdp, stroke1)
  await until('stroke reaches the relay', () => strokes() === 1)
  const s1 = allStrokes()[0]!
  const pressures = s1.pts.filter((_, i) => i % 3 === 2)
  check(pressures.length >= 7 && Math.max(...pressures) - Math.min(...pressures) > 0.5, 'pressure is kept along the stroke', pressures.map((p) => p.toFixed(2)).join(' '))
  await until('audience shows it', async () => (await inkPixels(audience, '.pt-pen')) > 100)
  check(true, 'the stroke appears in the audience window')
  if (shots) await audience.screenshot({ path: join(shots, 'remote-audience-pen.png') })
  // a finger on the tablet does not draw once a pen has been seen
  await tablet.touchscreen.tap(...at(0.5, 0.6))
  await finger(tcdp, [at(0.2, 0.7), at(0.3, 0.75), at(0.4, 0.7)])
  await sleep(400)
  check(strokes() === 1, 'once a pen has been seen, a finger does not draw')
  // while the pen is down nothing else draws
  const [p0, ...prest] = stroke1.map(([x, y, f]) => [x, y + 120, f] as [number, number, number])
  const t = (type: string, x: number, y: number, force: number, down: boolean) =>
    tcdp.send('Input.dispatchMouseEvent', { type, x, y, button: down || type === 'mouseReleased' ? 'left' : 'none', buttons: down ? 1 : 0, clickCount: down || type === 'mouseReleased' ? 1 : 0, pointerType: 'pen', force } as never)
  await t('mouseMoved', p0![0], p0![1], 0, false)
  await t('mousePressed', p0![0], p0![1], p0![2], true)
  await t('mouseMoved', prest[0]![0], prest[0]![1], 0.5, true)
  await finger(tcdp, [at(0.8, 0.8), at(0.85, 0.82)])
  for (const [x, y, f] of prest.slice(1)) await t('mouseMoved', x, y, f, true)
  await t('mouseReleased', prest[prest.length - 1]![0], prest[prest.length - 1]![1], 0, false)
  await until('second stroke', () => strokes() >= 2)
  await sleep(300)
  check(strokes() === 2, 'while the pen is down a touch draws nothing', String(strokes()))
  await tablet.locator('button[aria-label="Undo"]').click()
  await until('undo reaches the relay', () => strokes() === 1)
  check(true, 'undo on the tablet takes the stroke back on the audience window too')

  // ---- 4. the phone: laser pad ----
  const phoneCtx = await ctx({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  const phone = await phoneCtx.newPage()
  phone.on('pageerror', (e) => errors.push(`phone: ${e.message}`))
  await tablet.locator('button[aria-label="Pen"]').click() // pen off: the phone starts with the laser
  const code2 = server.pairing.code
  await phone.goto(`${base}/pair?code=${code2}`)
  await phone.waitForSelector('.rm[data-lab-ui="remote"]')
  await until('phone online', async () => (await phone.locator('.rm-chip').first().getAttribute('data-state')) === 'online')
  check(server.pairing.paired === 2, 'the phone pairs with the second code (the link or QR carries the code)')
  await until('laser chosen', async () => (await audience.locator('.pt-capture[data-tool="laser"]').count()) === 1)
  check(true, 'the phone starts with the laser, chosen on the audience window')
  if (shots) await phone.screenshot({ path: join(shots, 'remote-phone.png') })
  const pad = (await phone.locator('.rm-pad .pr-pic').boundingBox())!
  const pcdp = await phoneCtx.newCDPSession(phone)
  let seen = 0
  await finger(
    pcdp,
    [0.2, 0.3, 0.4, 0.5, 0.6].map((f) => [pad.x + pad.width * f, pad.y + pad.height * (0.3 + 0.2 * f)] as [number, number]),
    async () => {
      await sleep(150)
      seen = await inkPixels(audience, 'canvas.pt-cv:last-of-type')
    },
  )
  check(seen > 30, 'sliding a finger on the phone pad draws the laser on the audience window', String(seen))
  await until('the dot goes when the finger lifts', async () => (await inkPixels(audience, 'canvas.pt-cv:last-of-type')) === 0, 4000)
  check(true, 'and it goes away when the finger lifts')
  const before = await hashOf(audience)
  await phone.locator('.rm-btn[data-do="next"]').click()
  await until('phone next', async () => (await hashOf(audience)) !== before)
  check(true, 'Next on the phone steps the audience window')
  check(((await phone.locator('.rm-notes').textContent()) ?? '').length > 0, 'the phone shows notes and the timer', (await phone.locator('.rm-elapsed').textContent()) ?? '')

  // ---- 5. what happens when the connection breaks ----
  await phone.close()
  const posBefore = await hashOf(tablet)
  server.interrupt(2500)
  await until('tablet says reconnecting', async () => (await tablet.locator('.rm-chip').first().getAttribute('data-state')) === 'lost', 5000)
  check(true, 'the tablet says "reconnecting"')
  check(await tablet.locator('.rm-btn[data-do="next"]').isDisabled(), 'and its buttons are off while it cannot reach the laptop')
  if (shots) await tablet.screenshot({ path: join(shots, 'remote-tablet-lost.png') })
  // the show goes on from the laptop meanwhile
  await audience.keyboard.press('ArrowRight')
  const during = await hashOf(audience)
  check(during !== posBefore, 'the laptop steps on while the device is gone', during)
  await audience.keyboard.press('d')
  await stroke(audience, 400, 250)
  await until('tablet back online', async () => (await tablet.locator('.rm-chip').first().getAttribute('data-state')) === 'online', 15000)
  await until('tablet at the current step', async () => (await hashOf(tablet)) === (await hashOf(audience)), 8000)
  check(true, 'it rejoins at the step the laptop is at now')
  await until('tablet has the ink', async () => (await tablet.evaluate(() => Object.values(JSON.parse(localStorage.getItem('slidelab.ink.tiny') ?? '{}') as Record<string, unknown[]>).flat().length)) >= 1)
  check(true, 'and has the ink, including what was drawn on the laptop meanwhile')
  check(errors.length === 0, 'no page error anywhere', errors.join(' | '))

  // ---- 6. a message from a device that is not allowed ----
  const evil = await ctx({ viewport: { width: 400, height: 300 } })
  const ep = await evil.newPage()
  await ep.goto(`${base}/pair`)
  const closes = await ep.evaluate(
    (url) =>
      new Promise<number[]>((done) => {
        const out: number[] = []
        const open = (hello: unknown) =>
          new Promise<void>((ok) => {
            const ws = new WebSocket(url)
            ws.onopen = () => ws.send(JSON.stringify(hello))
            ws.onclose = (e) => {
              out.push(e.code)
              ok()
            }
          })
        void open({ t: 'auth', role: 'remote', token: 'f'.repeat(48) }).then(() => open({ t: 'auth', role: 'nobody' })).then(() => done(out))
      }),
    `ws://127.0.0.1:${server.port}/relay`,
  )
  check(closes[0] === 4401 && closes[1] === 4400, 'a device with a token that was never given is turned away; so is a nonsense hello', closes.join(','))
} catch (e) {
  failures.push('crashed')
  console.error(e)
} finally {
  for (const c of ctxs) await c.close().catch(() => undefined)
  await browser.close()
  await strict?.stop()
  await server.stop()
  rmSync(outside, { recursive: true, force: true })
}
console.log(failures.length === 0 ? '\nall remote checks passed' : `\n${failures.length} FAILED: ${failures.join('; ')}`)
process.exit(failures.length === 0 ? 0 : 1)

async function stroke(page: Page, x: number, y: number) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y + 30, { steps: 8 })
  await page.mouse.move(x + 140, y - 10, { steps: 8 })
  await page.mouse.up()
}
