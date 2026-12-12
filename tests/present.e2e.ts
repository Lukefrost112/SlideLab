// Comments and presenting in a real browser. Run with: node tests/present.e2e.ts   (starts its own dev server and browser)
// PRESENT_SHOTS=<dir> saves screenshots. Comments are written into a deck folder outside the repo, which is also what proves
// that external decks work.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { PNG } from 'pngjs'
import type { Page } from 'playwright'
import { launchBrowser } from '../lab/browser.ts'
import { closeShots } from '../lab/comments-shot.ts'
import { repoRoot } from '../lab/roots.ts'
import { freePort } from '../lab/server.ts'
import type { DesignComment } from '../src/shell/comment-types.ts'

const run = promisify(execFile)
const shots = process.env.PRESENT_SHOTS
if (shots) mkdirSync(shots, { recursive: true })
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

// ---- a deck folder outside the repo ----
const outside = mkdtempSync(join(tmpdir(), 'slidelab-present-'))
const extRoot = join(outside, 'private-decks')
const deckDir = join(extRoot, 'cmdeck')
mkdirSync(join(deckDir, 'slides'), { recursive: true })
mkdirSync(join(deckDir, 'components'), { recursive: true })
writeFileSync(join(deckDir, 'deck.ts'), `import { defineDeck } from 'slidelab'\nexport default defineDeck({ title: 'Comment test deck', hidden: true })\n`)
writeFileSync(
  join(deckDir, 'components/Badge.tsx'),
  `export function Badge(props: { label: string }) {
  return (
    <span style={{ display: 'inline-block', padding: '12px 28px', borderRadius: 999, background: 'var(--color-accent)', color: '#fff', fontSize: 40 }}>
      {props.label}
    </span>
  )
}
`,
)
const SLIDE = join(deckDir, 'slides/010-numbers.tsx')
const slideSource = (headline: string) => `import { defineSlide, Frame, Reveal, Stat } from 'slidelab'
import { Badge } from '../components/Badge.tsx'

export default defineSlide({
  title: 'Numbers',
  steps: [{ id: 'first', notes: 'Say hello first.' }, 'second'],
  notes: 'Slide level reminder.',
  component: () => (
    <Frame title="Numbers">
      <p data-test="plain" style={{ margin: 0, fontSize: 44 }}>${headline}</p>
      <div style={{ marginTop: 40 }}><Badge label="Shared badge" /></div>
      <div style={{ marginTop: 40, width: 600 }}><Stat value={42} unit="units" label="a library stat" size={120} /></div>
      <Reveal at="second"><p style={{ fontSize: 40 }}>Second step text</p></Reveal>
    </Frame>
  ),
})
`
writeFileSync(SLIDE, slideSource('Plain headline text'))
writeFileSync(join(deckDir, 'slides/020-other.tsx'), `import { defineSlide, Frame } from 'slidelab'\nexport default defineSlide({ title: 'Other', component: () => <Frame title="Other"><p>Another slide</p></Frame> })\n`)
process.env.SLIDELAB_DECKS = extRoot
const commentsDir = join(deckDir, 'comments')

const lab = async (...args: string[]) => {
  try {
    const r = await run(process.execPath, ['lab/cli.ts', ...args], { cwd: repoRoot, env: process.env, maxBuffer: 1e8 })
    return { code: 0, out: r.stdout + r.stderr }
  } catch (e) {
    const x = e as { code?: number; stdout?: string; stderr?: string }
    return { code: x.code ?? 1, out: `${x.stdout ?? ''}${x.stderr ?? ''}` }
  }
}
const onDisk = (): DesignComment[] =>
  existsSync(commentsDir) ? readdirSync(commentsDir).filter((f) => /^c[a-z0-9]+\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(commentsDir, f), 'utf8')) as DesignComment) : []

const port = await freePort()
const { createServer } = await import('vite')
const server = await createServer({ root: repoRoot, logLevel: 'error', clearScreen: false, server: { host: 'localhost', port, strictPort: true } })
await server.listen()
const url = `http://localhost:${port}`
const { browser, renderer } = await launchBrowser('auto')
console.log(`     renderer: ${renderer}`)

const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
}
async function open(path: string, w = 1280, h = 720): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => failures.push(`page error: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) failures.push(`console error: ${m.text()}`)
  })
  await page.goto(`${url}/#/${path}`)
  await page.waitForSelector('[data-lab-slide]')
  await page.evaluate(() => document.fonts.ready)
  return page
}
const center = async (page: Page, sel: string) => {
  const b = (await page.locator(sel).first().boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

async function commentChecks() {
  const page = await open('cmdeck/numbers/first')
  const hash = () => page.evaluate(() => location.hash)
  await page.waitForSelector('.lab-cm-bar', { state: 'attached' })
  check(true, 'the comment bar is there in dev')

  // 1. Comment mode: hover names the element, the click picks it.
  await page.keyboard.press('c')
  await page.waitForSelector('.lab-cm-capture')
  let p = await center(page, '[data-test="plain"]')
  await page.mouse.move(p.x, p.y)
  await page.waitForSelector('.lab-cm-hover .lab-cm-tag')
  const tag = await page.locator('.lab-cm-hover .lab-cm-tag').textContent()
  check(/<p> "Plain headline text" in 010-numbers/.test(tag ?? ''), 'hovering names a plain element with its text and slide', tag ?? '')
  await shot(page, 'comment-hover')
  p = await center(page, 'text=Shared badge')
  await page.mouse.move(p.x, p.y)
  await until('badge label', async () => /Badge in 010-numbers/.test((await page.locator('.lab-cm-hover .lab-cm-tag').textContent()) ?? ''))
  check(true, 'hovering a component of the deck names the component and the slide')
  const h0 = await hash()
  await page.mouse.click(p.x, p.y)
  await page.waitForSelector('.lab-cm-card textarea')
  check((await hash()) === h0, 'a click in comment mode does not step the deck')

  // 2. Typing keys belong to the box, including space, enter and arrows.
  await page.locator('.lab-cm-input').fill('Ana')
  await page.locator('.lab-cm-card textarea').click()
  await page.keyboard.type('Make the badge bigger  ')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Backspace')
  check((await hash()) === h0, 'space, enter, arrows and backspace typed into the box do not step the deck')
  await shot(page, 'comment-composer')
  await page.keyboard.press('Control+Enter')
  const saved = (await until('comment file', () => onDisk()[0]))!
  check(saved.status === 'open' && saved.author === 'Ana' && saved.slide === 'numbers' && saved.step === 'first', 'Ctrl+Enter saves a comment file in the deck folder outside the repo', JSON.stringify(saved).slice(0, 200))
  check(saved.text.startsWith('Make the badge bigger'), 'the typed words are in it', saved.text)
  const lines = readFileSync(SLIDE, 'utf8').split('\n')
  const at = /:(\d+):\d+$/.exec(saved.target.src)
  check(!!at && /<Badge label/.test(lines[Number(at[1]) - 1] ?? ''), 'target.src is the slide line that uses the component', saved.target.src)
  check(/Badge\.tsx:\d+:\d+$/.test(saved.target.own ?? ''), 'target.own is the line inside the component', saved.target.own ?? '(none)')
  check(saved.target.via.some((v) => v.startsWith('Badge@')), 'target.via names the component use', saved.target.via.join(','))
  check(saved.target.line?.includes('<Badge label') === true, 'the source line is stored so a moved line can be found', saved.target.line ?? '')
  check(saved.target.box.w > 100 && saved.target.box.h > 30, 'target.box is in stage pixels', JSON.stringify(saved.target.box))
  await page.waitForSelector('.lab-cm-pin')
  check((await page.locator('.lab-cm-pin').textContent()) === '1', 'a numbered pin appears on the slide')
  await shot(page, 'comment-pin')

  // 3. The cropped picture is made after saving.
  const picName = await until('picture', () => onDisk()[0]?.screenshot, 90000)
  const png = PNG.sync.read(readFileSync(join(commentsDir, picName!)))
  check(png.width >= 640 && png.height >= 360, `a cropped picture is made (${png.width}x${png.height})`)
  if (shots) writeFileSync(join(shots, 'comment-crop.png'), PNG.sync.write(png))

  // 4. The agent's side: lab comments shows everything, done changes the page live.
  const listing = await lab('comments', '--deck', 'cmdeck')
  check(listing.code === 0 && listing.out.includes(saved.id) && listing.out.includes('010-numbers.tsx:') && listing.out.includes('Make the badge bigger') && listing.out.includes(picName!), 'lab comments prints words, file and line, step and picture', listing.out.slice(0, 600))
  await page.keyboard.press('Shift+C')
  await page.waitForSelector('.lab-cm-item')
  await page.locator('.lab-cm-item .lab-cm-meta').first().click()
  await shot(page, 'comment-panel')
  const t0 = Date.now()
  const done = await lab('comments', 'done', saved.id, 'Made the badge 20 percent larger', '--as', 'agent')
  check(done.code === 0, 'lab comments done works with the server running', done.out)
  await page.waitForSelector('.lab-cm-pin[data-status="done"]', { timeout: 8000 })
  const took = Date.now() - t0
  check(took < 6000, `the page shows the agent's change live (${took} ms)`)
  check((await page.locator('.lab-cm-thread').textContent())?.includes('Made the badge 20 percent larger') === true, "the agent's note shows in the thread")
  await shot(page, 'comment-done')
  await page.locator('.lab-cm-item button:has-text("Reopen")').click()
  await until('reopened on disk', () => onDisk()[0]?.status === 'open')
  check(true, 'a person can reopen it')
  await page.close()
}


async function moreChecks() {
  const page = await open('cmdeck/numbers/first')
  await page.waitForSelector('.lab-cm-bar', { state: 'attached' })
  await page.keyboard.press('c')
  await page.waitForSelector('.lab-cm-capture')

  // Parent: click again on the same place, and Alt+wheel.
  const p = await center(page, 'text=Shared badge')
  await page.mouse.move(p.x, p.y)
  await page.mouse.click(p.x, p.y)
  await page.waitForSelector('.lab-cm-picked')
  const first = await page.locator('.lab-cm-picked .lab-cm-tag').textContent()
  const b1 = (await page.locator('.lab-cm-picked').boundingBox())!
  await page.mouse.click(p.x, p.y)
  await until('parent picked', async () => ((await page.locator('.lab-cm-picked').boundingBox())?.width ?? 0) > b1.width + 5)
  check(true, 'clicking again picks the parent (a bigger box)', `${first} -> ${await page.locator('.lab-cm-picked .lab-cm-tag').textContent()}`)
  const b2 = (await page.locator('.lab-cm-picked').boundingBox())!
  await page.mouse.move(30, 650) // the box for the words may sit over the picked place by now
  await page.keyboard.down('Alt')
  await page.mouse.wheel(0, -100)
  await page.keyboard.up('Alt')
  await until('child picked again', async () => ((await page.locator('.lab-cm-picked').boundingBox())?.width ?? 1e9) < b2.width - 5)
  check(true, 'Alt+wheel moves down again')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.lab-cm-card', { state: 'detached' })

  // Free area by dragging.
  const a = await center(page, '[data-test="plain"]')
  await page.mouse.move(a.x - 200, a.y - 40)
  await page.mouse.down()
  await page.mouse.move(a.x, a.y + 40, { steps: 6 })
  await page.mouse.move(a.x + 300, a.y + 120, { steps: 6 })
  await page.mouse.up()
  await page.waitForSelector('.lab-cm-card textarea')
  const title = await page.locator('.lab-cm-card h3').textContent()
  check(/^Area in 010-numbers/.test(title ?? ''), 'dragging draws a free area', title ?? '')
  await shot(page, 'comment-area')
  await page.keyboard.press('Escape') // empty box closes with Esc from outside
  await page.locator('.lab-cm-card button:has-text("Discard")').click().catch(() => undefined)

  // Pointer tools never take the click when comment mode is off.
  await page.keyboard.press('c')
  await page.waitForSelector('.lab-cm-capture', { state: 'detached' })
  check(true, 'comment mode off removes the capture layer entirely')

  // A draft survives a change of the slide file while typing, also one that breaks the slide (full reload).
  await page.keyboard.press('c')
  await page.waitForSelector('.lab-cm-capture')
  const q = await center(page, 'text=Plain headline text')
  await page.mouse.click(q.x, q.y)
  await page.waitForSelector('.lab-cm-card textarea')
  await page.locator('.lab-cm-input').fill('Ben').catch(() => undefined)
  await page.locator('.lab-cm-card textarea').click()
  await page.keyboard.type('Half a thought, still typing')
  const hashBefore = await page.evaluate(() => location.hash)
  writeFileSync(SLIDE, slideSource('Plain headline text, edited'))
  await page.waitForSelector('text=Plain headline text, edited', { timeout: 20000 })
  check((await page.locator('.lab-cm-card textarea').inputValue()) === 'Half a thought, still typing', 'the words survive when the slide file changes')
  writeFileSync(SLIDE, slideSource('Plain headline text, edited').replace('<Badge label', '<Badge label'.replace('<Badge', '<Badge <<')))
  await page.waitForSelector('[data-lab-error], .problem', { timeout: 20000 })
  await sleep(800)
  writeFileSync(SLIDE, slideSource('Plain headline text'))
  await page.waitForSelector('text=Shared badge', { timeout: 30000 })
  await until('composer back', async () => (await page.locator('.lab-cm-card textarea').count()) === 1)
  check((await page.locator('.lab-cm-card textarea').inputValue()) === 'Half a thought, still typing', 'the words survive a slide that breaks and is repaired (page reload)')
  check((await page.evaluate(() => location.hash)) === hashBefore, 'nothing stepped the deck meanwhile')
  await page.locator('.lab-cm-card textarea').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' and done')
  await page.keyboard.press('Control+Enter')
  const ben = (await until('the comment after the changes', () => onDisk().find((c) => c.text === 'Half a thought, still typing and done')))!
  check(ben.author === 'Ben' && /<p data-test/.test(ben.target.line ?? ''), 'it saves with the line text of the target', ben.target.line ?? '')
  await page.close()

  // The server cannot be reached: the text stays and says so; retry saves it once.
  const w = await open('cmdeck/numbers/first')
  await w.waitForSelector('.lab-cm-bar', { state: 'attached' })
  await w.keyboard.press('c')
  const r = await center(w, 'text=a library stat')
  await w.mouse.click(r.x, r.y)
  await w.waitForSelector('.lab-cm-card textarea')
  await w.locator('.lab-cm-input').fill('Cai')
  await w.locator('.lab-cm-card textarea').click()
  await w.keyboard.type('Offline words')
  const before = onDisk().length
  await w.route('**/__lab/api/comments', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()))
  await w.keyboard.press('Control+Enter')
  await w.waitForSelector('.lab-cm-error')
  check(onDisk().length === before && (await w.locator('.lab-cm-card textarea').inputValue()) === 'Offline words' && /Not saved/.test((await w.locator('.lab-cm-error').textContent()) ?? ''), 'a failed save keeps the text and says it was not saved', (await w.locator('.lab-cm-error').textContent()) ?? '')
  await shot(w, 'comment-error')
  await w.unroute('**/__lab/api/comments')
  await w.keyboard.press('Control+Enter')
  await until('retry saved', () => onDisk().length === before + 1)
  await sleep(500)
  check(onDisk().length === before + 1, 'the retry saves it exactly once')

  // Library component: own is a library line, src is the slide line.
  const lib = onDisk().find((c) => c.text === 'Offline words')!
  check(/^private-decks\/cmdeck\/slides\/010-numbers\.tsx:\d+:\d+$/.test(lib.target.src) && /^src\/components\//.test(lib.target.own ?? ''), 'inside a library component: the slide line and the component line are both named', `${lib.target.src} / ${lib.target.own}`)
  await w.close()
}

async function togetherChecks() {
  // Two people on two pages and an agent, all writing at once.
  const a = await open('cmdeck/numbers/first')
  const b = await open('cmdeck/other/main')
  for (const pg of [a, b]) await pg.waitForSelector('.lab-cm-bar', { state: 'attached' })
  const start = onDisk().length
  const make = async (pg: Page, sel: string, text: string, name: string) => {
    await pg.keyboard.press('c')
    const c = await center(pg, sel)
    await pg.mouse.click(c.x, c.y)
    await pg.waitForSelector('.lab-cm-card textarea')
    const input = pg.locator('.lab-cm-input')
    if ((await input.count()) > 0) await input.fill(name)
    await pg.locator('.lab-cm-card textarea').click()
    await pg.keyboard.type(text)
  }
  await make(a, 'text=Plain headline text', 'from page A', 'Ana')
  await make(b, 'text=Another slide', 'from page B', 'Ben')
  const target = onDisk()[0]!
  await Promise.all([
    a.keyboard.press('Control+Enter'),
    b.keyboard.press('Control+Enter'),
    lab('comments', 'reply', target.id, 'agent question one', '--as', 'agent-1'),
    lab('comments', 'reply', target.id, 'agent question two', '--as', 'agent-2'),
  ])
  await until('both comments', () => onDisk().length === start + 2)
  const now = onDisk()
  check(now.some((c) => c.text === 'from page A') && now.some((c) => c.text === 'from page B'), 'two people saving at the same moment: both comments are on disk', JSON.stringify(now.map((c) => c.text)))
  const replied = onDisk().find((c) => c.id === target.id)!
  const added = replied.replies.slice(target.replies.length).map((r) => r.text).sort() // the comment picked may have older replies
  check(added.join() === 'agent question one,agent question two', 'two agents replying at the same moment: both replies are kept', JSON.stringify(replied.replies.map((r) => r.text)))
  // Each page shows the other's comment live.
  await a.keyboard.press('Shift+C')
  await a.locator('.lab-cm-tab:has-text("Whole deck")').click()
  await until('A sees B comment', async () => (await a.locator('.lab-cm-item').allTextContents()).some((t) => t.includes('from page B')))
  check(true, "a comment made on another page appears live in this one's list")
  // The author can correct their own words; nobody else gets the button. A reply being written survives a reload.
  const mine = a.locator('.lab-cm-item', { hasText: 'from page A' })
  await mine.locator('.lab-cm-meta').click()
  await mine.locator('button:has-text("Edit")').click()
  await a.locator('textarea[aria-label="Edit the comment"]').fill('from page A, corrected')
  await mine.locator('button:has-text("Save")').click()
  await until('edited on disk', () => onDisk().some((c) => c.text === 'from page A, corrected' && !!c.editedAt))
  check(true, 'the author can edit their own comment')
  await b.keyboard.press('Shift+C')
  await b.waitForSelector('.lab-cm-item')
  await b.locator('.lab-cm-tab:has-text("Whole deck")').click()
  await b.locator('.lab-cm-item', { hasText: 'from page A' }).locator('.lab-cm-meta').click()
  check((await b.locator('.lab-cm-item', { hasText: 'from page A' }).locator('button:has-text("Edit")').count()) === 0, "someone else's comment has no Edit button")
  await mine.locator('textarea[aria-label="Reply"]').fill('a reply I am still writing')
  await a.reload()
  await a.waitForSelector('.lab-cm-item')
  await a.locator('.lab-cm-item', { hasText: 'from page A' }).locator('.lab-cm-meta').click()
  check((await a.locator('textarea[aria-label="Reply"]').inputValue()) === 'a reply I am still writing', 'a reply that is being written survives a reload')
  await shot(a, 'comment-two-pages')
  await a.close()
  await b.close()
}

// ---- presenting ----
const inkPixels = (page: Page, sel: string) =>
  page.evaluate((s) => {
    const c = document.querySelector<HTMLCanvasElement>(s)
    if (!c) return -1
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let n = 0
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 20) n++
    return n
  }, sel)
const storedStrokes = (page: Page) =>
  page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('slidelab.ink.cmdeck') ?? '{}') as Record<string, unknown[]>).reduce((n, v) => n + v.length, 0))
const hashOf = (page: Page) => page.evaluate(() => location.hash)
const stroke = async (page: Page, x: number, y: number) => {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y + 30, { steps: 8 })
  await page.mouse.move(x + 140, y - 10, { steps: 8 })
  await page.mouse.up()
}

async function presentChecks() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const errors: string[] = []
  const mk = async (path: string) => {
    const pg = await ctx.newPage()
    pg.on('pageerror', (e) => errors.push(e.message))
    await pg.goto(`${url}/${path}`)
    return pg
  }
  let a = await mk('#/cmdeck/numbers/first')
  await a.waitForSelector('[data-lab-slide]')
  let p = await mk('?presenter#/cmdeck/numbers/first')
  await p.waitForSelector('.pr-notes')
  await a.evaluate(() => document.fonts.ready)

  // 1. The presenter window: notes, next, clock, in step with the audience window.
  check(((await p.locator('.pr-notes').textContent()) ?? '').includes('Say hello first.') && ((await p.locator('.pr-notes').textContent()) ?? '').includes('Slide level reminder.'), 'the presenter window shows the notes of the step and of the slide')
  check(/Next: step second/.test((await p.locator('.pr-label').nth(1).textContent()) ?? ''), 'it names the next step', (await p.locator('.pr-label').nth(1).textContent()) ?? '')
  await p.waitForSelector('.pr-pic .stage .slide')
  check((await p.locator('.pr-pic .stage').count()) === 2, 'this step and the next are drawn as real slides', String(await p.locator('.pr-pic .stage').count()))
  check((await p.locator('.pr-pic canvas:not(.pt-cv)').count()) === 0, 'no second 3D canvas in the presenter window')
  await shot(p, 'presenter')
  await a.keyboard.press('ArrowRight')
  await until('presenter follows the audience', async () => (await hashOf(p)).endsWith('/second'))
  await until('notes follow', async () => { const t = (await p.locator('.pr-notes').textContent()) ?? ''; return !t.includes('Say hello first.') && t.includes('Slide level reminder.') })
  check(true, 'the notes follow the step')
  await p.keyboard.press('ArrowRight')
  await until('audience follows the presenter', async () => (await hashOf(a)).includes('/other/'))
  check(true, 'either window can drive: the presenter moved the audience to the next slide')
  await shot(p, 'presenter-next-slide')
  await p.reload()
  await p.waitForSelector('.pr-notes')
  check((await hashOf(p)).includes('/other/'), 'the presenter window comes back at the same place after a reload')
  await a.keyboard.press('ArrowLeft')
  await until('presenter follows after its reload', async () => (await hashOf(p)).endsWith('/second'))
  await a.reload()
  await a.waitForSelector('[data-lab-slide]')
  await p.keyboard.press('ArrowLeft')
  await until('audience follows after its reload', async () => (await hashOf(a)).endsWith('/first'))
  check(true, 'both windows stay in step after a reload of either')
  const timerAfter = await p.locator('.pr-elapsed').textContent()
  check(/^\d\d:\d\d$/.test(timerAfter ?? ''), 'the clock shows elapsed time', timerAfter ?? '')
  await p.locator('.pr-input').fill('10')
  await p.locator('.pr-input').blur()
  check(((await p.locator('.pr-pace').count()) ?? 0) === 1, 'with a planned length it says ahead, behind or on time', (await p.locator('.pr-pace').textContent().catch(() => '')) ?? '')

  // 2. The pen, drawn in the audience window, belongs to its step.
  await a.bringToFront()
  await a.keyboard.press('d')
  await a.waitForSelector('.pt-capture')
  await stroke(a, 300, 300)
  await until('stroke drawn', async () => (await inkPixels(a, '.pt-pen')) > 200)
  check(true, 'the pen draws at once under the pointer')
  await until('mirrored in the presenter preview', async () => (await inkPixels(p, '.pr-pic[data-live="true"] .pt-pen')) > 20)
  check(true, 'the presenter window shows the stroke on its picture')
  check((await storedStrokes(a)) === 1, 'one stroke is kept in the browser (not one per window)')
  await shot(a, 'pen')
  await a.keyboard.press('Escape')
  await a.waitForSelector('.pt-capture', { state: 'detached' })
  check(true, 'a tool that is off takes no clicks: no capture layer')
  await a.keyboard.press('ArrowRight')
  await until('next step without the stroke', async () => (await hashOf(a)).endsWith('/second') && (await inkPixels(a, '.pt-pen')) === 0)
  check(true, 'the stroke is gone on the next step')
  await a.keyboard.press('ArrowLeft')
  await until('stroke back', async () => (await inkPixels(a, '.pt-pen')) > 200, 6000)
  check(true, 'going back brings it back')
  await a.reload()
  await a.waitForSelector('[data-lab-slide]')
  await until('stroke after reload', async () => (await inkPixels(a, '.pt-pen')) > 200, 8000)
  check(true, 'the stroke survives a reload')
  // undo and clear
  await a.keyboard.press('Control+z')
  check((await storedStrokes(a)) === 1, 'after a reload there is nothing to undo, and nothing breaks')
  await a.keyboard.press('x')
  await until('cleared before undo test', async () => (await storedStrokes(a)) === 0)
  await a.keyboard.press('d')
  await stroke(a, 300, 300)
  await a.keyboard.press('Control+z')
  await until('undone', async () => (await inkPixels(a, '.pt-pen')) === 0 && (await storedStrokes(a)) === 0)
  check(true, 'Ctrl+Z takes the last stroke back')
  await stroke(a, 300, 300)
  await stroke(a, 300, 420)
  await until('two strokes', async () => (await storedStrokes(a)) === 2)
  await a.keyboard.press('x')
  await until('cleared', async () => (await storedStrokes(a)) === 0 && (await inkPixels(a, '.pt-pen')) === 0)
  await a.keyboard.press('Control+z')
  await until('clear undone', async () => (await storedStrokes(a)) === 2)
  check(true, 'x clears the step and undo brings it back')
  // the eraser takes one stroke
  await a.keyboard.press('e')
  await a.mouse.move(340, 320)
  await a.mouse.down()
  await a.mouse.up()
  await until('erased one', async () => (await storedStrokes(a)) === 1)
  check(true, 'the eraser takes the stroke it touches')
  await a.keyboard.press('x')

  // 3. Drawing from the presenter window appears in the audience window.
  await p.bringToFront()
  await p.keyboard.press('d')
  const pic = (await p.locator('.pr-pic[data-live="true"]').boundingBox())!
  await stroke(p, pic.x + pic.width * 0.2, pic.y + pic.height * 0.5)
  await until('drawn in the audience window', async () => (await inkPixels(a, '.pt-pen')) > 100)
  check((await storedStrokes(a)) === 1, 'a stroke drawn in the presenter window shows in the audience window, once')
  await p.keyboard.press('Escape')
  await a.keyboard.press('x')

  // 4. Laser, spotlight, black screen, help, jump.
  await a.bringToFront()
  await a.keyboard.press('l')
  await a.waitForSelector('.pt-capture[data-tool="laser"]')
  await a.mouse.move(400, 300)
  await a.mouse.move(500, 360, { steps: 5 })
  check((await inkPixels(a, '.pt-capture ~ canvas, canvas.pt-cv:not(.pt-hl):not(.pt-pen):not(.pt-live)')) >= 0 && (await a.locator('canvas.pt-cv').count()) === 4, 'the laser has its canvas')
  await shot(a, 'laser')
  await a.keyboard.press('s')
  await a.mouse.move(420, 320)
  await shot(a, 'spotlight')
  await a.keyboard.press('Escape')
  await a.keyboard.press('b')
  await a.waitForSelector('.pt-black')
  await p.waitForSelector('.pr-flag')
  check(true, 'b blacks out the audience window and the presenter window says so')
  await a.keyboard.press('b')
  await a.waitForSelector('.pt-black', { state: 'detached' })
  await a.keyboard.press('?')
  await a.waitForSelector('.pt-help')
  await shot(a, 'help')
  await a.keyboard.press('Escape')
  await a.waitForSelector('.pt-help', { state: 'detached' })
  await a.keyboard.press('g')
  await a.waitForSelector('.pt-jump-input')
  await a.keyboard.type('2')
  await a.keyboard.press('Enter')
  await until('jumped by number', async () => (await hashOf(a)).includes('/other/'))
  await a.keyboard.press('g')
  await a.keyboard.type('numb')
  await a.keyboard.press('Enter')
  await until('jumped by title', async () => (await hashOf(a)).includes('/numbers/'))
  check(true, 'g jumps to a slide by number or by title')
  await p.locator('.pt-jump-input').fill('2')
  await p.locator('.pt-jump-input').press('Enter')
  await until('jump from the presenter window', async () => (await hashOf(a)).includes('/other/'))
  check(true, 'the presenter window jumps too')

  // 5. Resume: another window opened on the overview offers the place where the deck was left.
  const o = await mk('#/cmdeck')
  await o.waitForSelector('[data-resume]')
  check(((await o.locator('[data-resume]').textContent()) ?? '').includes('slide 2'), 'the overview offers to continue where the deck was left')
  // Somebody looks ahead in a second tab of the same deck: the show must not move.
  const other = await mk('#/cmdeck/numbers/first')
  await other.waitForSelector('[data-lab-slide]')
  const before = await hashOf(a)
  await other.keyboard.press('ArrowRight')
  await until('the second tab moved', async () => (await hashOf(other)).endsWith('/second'))
  await other.waitForTimeout(400)
  check((await hashOf(a)) === before, 'a second tab of the deck does not move the audience window', `${before} > ${await hashOf(a)}`)
  await other.close()

  // 6. Losing a window never stops the show.
  await p.close()
  await a.keyboard.press('ArrowLeft')
  await until('audience alone', async () => (await hashOf(a)).includes('/numbers/'))
  check(true, 'closing the presenter window does not stop the audience window')
  check(errors.length === 0, 'no page error while presenting', errors.join('; '))
  await o.close()
  await a.close()

  // 7. Recording: no tools, no cursor, no pins.
  const r = await mk('?record#/cmdeck/numbers/first')
  await r.waitForSelector('[data-lab-slide]')
  await sleep(1500)
  await r.mouse.move(500, 690)
  await sleep(300)
  check((await r.locator('.pt-dock, .lab-cm-bar, .touch-nav, .lab-cm-pin').count()) === 0, 'recording mode has no tool bar, no comment bar and no pins')
  check(await r.evaluate(() => document.documentElement.classList.contains('lab-rec') && getComputedStyle(document.body).cursor === 'none'), 'recording mode has no cursor')
  await r.keyboard.press('l')
  await r.waitForSelector('.pt-capture[data-tool="laser"]')
  await r.mouse.move(600, 300)
  await r.mouse.move(700, 340, { steps: 4 })
  await shot(r, 'record-laser')
  check(true, 'the laser still works in recording mode, by its key')
  await r.close()
  await ctx.close()
}

async function guardChecks() {
  const post = (headers: Record<string, string>) =>
    fetch(`${url}/__lab/api/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ deck: 'cmdeck', slide: 'numbers', step: 'first', text: 'x', author: 'x', target: { src: 'a:1:1', via: [], box: { x: 0, y: 0, w: 1, h: 1 }, label: 'x' }, point: { x: 0, y: 0 } }),
    })
  check((await post({})).status === 403, 'a write without an Origin is refused')
  check((await post({ origin: 'http://evil.example' })).status === 403, 'a write from another origin is refused')
  const n = onDisk().length
  check((await fetch(`${url}/__lab/api/comments`, { method: 'POST', headers: { origin: url }, body: '{}' })).status === 415, 'a write that is not JSON is refused')
  check(onDisk().length === n, 'refused writes leave nothing behind')
  const still = await open('cmdeck/numbers/first')
  await still.close()
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const sp = await ctx.newPage()
  await sp.goto(`${url}/?mode=still`)
  await sp.waitForFunction(() => typeof window.__lab !== 'undefined')
  await sp.evaluate(() => window.__lab.goto('cmdeck/numbers', 'first'))
  check((await sp.locator('.lab-cm, [data-lab-ui]').count()) === 0, 'still mode (inspect, export) carries no comment UI')
  await ctx.close()
}

async function sceneChecks() {
  // A part of a 3D scene is pickable by name. Nothing is saved here (the deck is inside the repo).
  const page = await open('demo-present/parts/main')
  await page.waitForSelector('.lab-cm-bar', { state: 'attached' })
  await page.evaluate(() => window.__lab.ready())
  const parts = await page.evaluate(() => window.__lab.probe().scenes[0]?.parts ?? [])
  const left = parts.find((x) => x.name === 'left-box')
  check(!!left?.box, 'the demo scene reports its named parts')
  if (!left?.box) return
  await page.keyboard.press('c')
  await page.waitForSelector('.lab-cm-capture')
  const k = 1280 / 1920
  await page.mouse.move((left.box.x + left.box.w / 2) * k, (left.box.y + left.box.h / 2) * k)
  await until('part tag', async () => /part "left-box" in 040-parts/.test((await page.locator('.lab-cm-hover .lab-cm-tag').textContent().catch(() => '')) ?? ''))
  check(true, 'in a 3D scene the pointer names the part under it')
  await shot(page, 'comment-part')
  await page.keyboard.press('c')
  // With comment mode off the scene gets its pointer events again: nothing of ours sits over it.
  const topmost = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.tagName, [(left.box.x + left.box.w / 2) * k, (left.box.y + left.box.h / 2) * k])
  check(topmost === 'CANVAS', 'with comment mode off the 3D canvas is what is under the pointer', String(topmost))
  await page.close()
}

async function touchChecks() {
  // A phone: a tap while picking picks, it does not step the deck (the buttons and swipes of TouchNav stay out of it).
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await ctx.newPage()
  await page.goto(`${url}/#/cmdeck/numbers/first`)
  await page.waitForSelector('[data-lab-slide]')
  await page.waitForSelector('.lab-cm-bar', { state: 'attached' })
  await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'c' })))
  await page.waitForSelector('.lab-cm-capture')
  const hash = await page.evaluate(() => location.hash)
  await page.touchscreen.tap(60, 300)
  await sleep(500)
  check((await page.evaluate(() => location.hash)) === hash, 'a tap in comment mode on a phone does not step the deck')
  const nav = await page.locator('.touch-nav button[data-do="next"]').boundingBox()
  const top = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('.touch-nav') !== null, [nav!.x + 5, nav!.y + 5])
  check(top, 'the phone buttons stay on top of the comment tools')
  await ctx.close()
}

try {
  // PRESENT_ONLY=present runs just the presenting checks while developing them.
  const only = process.env.PRESENT_ONLY
  if (!only) {
    await commentChecks()
    await moreChecks()
    await togetherChecks()
    await sceneChecks()
    await touchChecks()
  }
  if (!only || only === 'present') await presentChecks()
  if (!only) await guardChecks()
} catch (e) {
  failures.push('crashed')
  console.error(e)
} finally {
  await browser.close()
  await closeShots()
  await server.close()
  rmSync(outside, { recursive: true, force: true })
}
console.log(failures.length === 0 ? '\nall present checks passed' : `\n${failures.length} FAILED: ${failures.join('; ')}`)
process.exit(failures.length === 0 ? 0 : 1)
