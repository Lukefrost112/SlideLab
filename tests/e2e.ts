// End-to-end checks against a real browser. Run with: npm run test:e2e
import { execFile, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib'
import { launchBrowser } from '../lab/browser.ts'
import { openSession } from '../lab/driver.ts'
import type { ExportReport } from '../lab/export.ts'
import { compare, decodePng } from '../lab/pixels.ts'
import { repoRoot } from '../lab/roots.ts'
import type { DeckListing, SlideReport } from '../src/core/types.ts'

const run = promisify(execFile)
const failures: string[] = []
const check = (ok: boolean, what: string, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !detail ? '' : `: ${detail}`}`)
  if (!ok) failures.push(what)
}

async function lab(...args: string[]): Promise<{ code: number; out: string }> {
  try {
    const r = await run(process.execPath, ['lab/cli.ts', ...args], { cwd: repoRoot, env: process.env, maxBuffer: 1e8 })
    return { code: 0, out: r.stdout + r.stderr }
  } catch (e) {
    const x = e as { code?: number; stdout?: string; stderr?: string }
    return { code: x.code ?? 1, out: `${x.stdout ?? ''}${x.stderr ?? ''}` }
  }
}

// ---- setup: a deck folder outside the repo, a clean .lab, one dev server for the commands to reuse ----

const outside = mkdtempSync(join(tmpdir(), 'slidelab-e2e-'))
const extRoot = join(outside, 'private-decks')
mkdirSync(join(extRoot, 'extdeck/slides'), { recursive: true })
writeFileSync(join(extRoot, 'extdeck/deck.ts'), `import { defineDeck } from 'slidelab'\nexport default defineDeck({ title: 'External deck' })\n`)
writeFileSync(
  join(extRoot, 'extdeck/slides/010-hello.tsx'),
  `import { useState } from 'react'
import { defineSlide, Frame } from 'slidelab'

function Hello() {
  const [n] = useState(3)
  return (
    <Frame title="Outside the repo">
      <p style={{ margin: 0, fontSize: 'var(--text-body)' }}>
        Loaded from {n} folders away. <a href="https://example.org/external" style={{ color: 'var(--color-accent)' }}>A link</a>
      </p>
    </Frame>
  )
}

export default defineSlide({ title: 'Hello', component: Hello })
`,
)
process.env.SLIDELAB_DECKS = extRoot

for (const d of ['.lab/inspect', '.lab/tmp', '.lab/server.json']) rmSync(resolve(repoRoot, d), { recursive: true, force: true })

const handles: { dev?: ChildProcess; site?: ReturnType<typeof createServer> } = {}

async function main() {
  // 1. No server running: the command starts a temporary one and stops it again.
  const listed = await lab('list')
  check(listed.code === 0 && /stage1/.test(listed.out) && /extdeck.*\[private-decks\]/.test(listed.out), 'lab list starts a temporary server and shows each deck\'s root', listed.out)
  check(listed.out.includes('steps: first, second, third'), 'lab list shows steps')
  check(!existsSync(resolve(repoRoot, '.lab/server.json')), 'temporary server leaves no server.json behind')

  // 2. A dev server: later commands must reuse it.
  handles.dev = spawn(process.execPath, ['lab/cli.ts', 'dev', '--port', '5199'], { cwd: repoRoot, env: process.env, stdio: 'ignore' })
  for (let i = 0; i < 100 && !existsSync(resolve(repoRoot, '.lab/server.json')); i++) await new Promise((r) => setTimeout(r, 100))
  const url = (JSON.parse(readFileSync(resolve(repoRoot, '.lab/server.json'), 'utf8')) as { url: string }).url
  check(url.includes(':5199'), 'lab dev writes .lab/server.json', url)

  const api = async <T>(path: string): Promise<T> => (await fetch(`${url}/__lab/api/${path}`)).json() as Promise<T>
  const { decks } = await api<{ decks: DeckListing[] }>('decks')
  const stage1 = decks.find((d) => d.id === 'stage1')!
  check(decks.some((d) => d.id === 'broken' && d.hidden), 'the broken deck is flagged hidden')

  // 3. Same (slide, step) twice gives the same pixels, even after visiting other slides and steps.
  const { browser, renderer } = await launchBrowser()
  console.log(`     renderer: ${renderer}`)
  const session = await openSession(browser, url)
  let identical = 0
  let total = 0
  let worstDiff = 0
  for (const slide of stage1.slides) {
    for (const step of slide.steps) {
      await session.goto('stage1', slide.id, step)
      const a = await session.png()
      for (const other of stage1.slides) await session.goto('stage1', other.id, other.steps[0]!) // change the page's past
      await session.goto('stage1', slide.id, step)
      const b = await session.png()
      total++
      if (a.equals(b)) identical++
      else worstDiff = Math.max(worstDiff, compare(decodePng(a), decodePng(b)).differing)
    }
  }
  check(identical === total || worstDiff <= 50, `same (slide, step) renders the same twice: ${identical}/${total} byte-identical, worst otherwise ${worstDiff} px`)
  check(session.blockedOutside.length === 0, 'no request left localhost', session.blockedOutside.join(', '))
  await session.close()

  // 4. stage1 has no errors in any step; each broken slide trips its own rule.
  const reports = await api<SlideReport[] | SlideReport>('inspect?deck=stage1&slide=steps&step=all')
  check(Array.isArray(reports) && reports.length === 3, 'API inspect step=all returns one report per step')
  for (const s of stage1.slides) {
    const r = ([] as SlideReport[]).concat(await api<SlideReport | SlideReport[]>(`inspect?deck=stage1&slide=${s.id}&step=all`))
    const errors = r.flatMap((x) => x.issues.filter((i) => i.level === 'error'))
    check(errors.length === 0, `stage1/${s.id}: no errors in ${r.length} step(s)`, errors.map((e) => e.message).join('; '))
    check(r[0]!.image.startsWith('http') && (await fetch(r[0]!.image)).headers.get('content-type') === 'image/png', `stage1/${s.id}: API gives the image as a URL`)
  }
  const broken = decks.find((d) => d.id === 'broken')!
  for (const s of broken.slides) {
    const r = await api<SlideReport>(`inspect?deck=broken&slide=${s.id}&step=${s.steps.at(-1)}`)
    check(r.issues.some((i) => i.rule === s.id && i.level !== 'info'), `broken/${s.id} trips ${s.id}`, r.issues.map((i) => i.rule).join(','))
  }

  // 5. CLI inspect reuses the running server and prints the short summary.
  const t0 = Date.now()
  const cli = await lab('inspect', 'scene@middle')
  check(cli.code === 0 && cli.out.includes('image: .lab/inspect/stage1/scene@middle.png') && existsSync(resolve(repoRoot, '.lab/inspect/stage1/scene@middle.json')), `lab inspect prints the image path and writes the JSON (${Date.now() - t0} ms)`, cli.out)
  const info = JSON.parse(readFileSync(resolve(repoRoot, '.lab/inspect/stage1/scene@middle.json'), 'utf8')) as SlideReport
  check(info.scenes.length === 1 && info.scenes[0]!.parts.some((p) => p.name === 'box' && p.box !== null), 'inspect reports the 3D scene with the named box on screen')
  check(info.elements.every((e) => e.src.startsWith('decks/stage1/') || e.src.startsWith('src/')), 'every element is traced to a source line', info.elements.map((e) => e.src).join(' '))
  const bad = await lab('inspect', 'broken/off-stage')
  check(bad.code === 1, 'lab inspect exits 1 when there is an error')

  // 6. PDF export of stage1.
  const exp = await lab('export', 'stage1')
  check(exp.code === 0, 'lab export succeeds', exp.out)
  const report = JSON.parse(readFileSync(resolve(repoRoot, 'exports/stage1.report.json'), 'utf8')) as ExportReport
  const expectedPages = stage1.slides.reduce((n, s) => n + (s.pdf === 'all' ? s.steps.length : 1), 0)
  check(report.pages.length === expectedPages && report.passed, `report lists ${expectedPages} pages and all passed`)
  const modes = Object.fromEntries(report.pages.map((p) => [`${p.slide}@${p.step}`, p.mode]))
  check(
    modes['text@main'] === 'layered' && modes['steps@first'] === 'layered' && modes['steps@third'] === 'layered' && modes['scene@right'] === 'layered' && modes['maths-media@main'] === 'fallback',
    'plain pages are layered, the gradient/overlay page falls back',
    JSON.stringify(modes),
  )
  console.log(`     worst tiles: ${report.pages.map((p) => `${p.slide}@${p.step} ${p.mode} ${p.worstTile}`).join(', ')}`)
  const pdfPath = resolve(repoRoot, 'exports/stage1.pdf')
  const pdf = await PDFDocument.load(readFileSync(pdfPath))
  check(pdf.getPageCount() === expectedPages, `PDF has ${expectedPages} pages`, String(pdf.getPageCount()))
  const text = (await run('pdftotext', [pdfPath, '-'])).stdout
  for (const phrase of ['Plain text slide', 'Sharp, selectable text', 'Each step settles', 'Second: this line appears', 'Third: and so does this one', 'Gradient', 'translucent', 'A box that moves']) {
    check(text.includes(phrase), `pdftotext finds "${phrase}"`)
  }
  const uris: string[] = []
  for (const page of pdf.getPages()) {
    const annots = page.node.Annots()
    for (let i = 0; annots && i < annots.size(); i++) {
      const a = pdf.context.lookup(annots.get(i), PDFDict).lookup(PDFName.of('A'), PDFDict)
      uris.push(a?.get(PDFName.of('URI'))?.toString() ?? '')
    }
  }
  check(uris.some((u) => u.includes('example.com/slidelab')), 'the link annotation exists', uris.join(' '))

  // 7. A deck from a folder outside the repo loads, inspects and exports.
  const ext = decks.find((d) => d.id === 'extdeck')
  check(!!ext && ext.root === 'private-decks' && ext.rootPath === extRoot, 'external deck is listed with its root')
  const extReport = JSON.parse((await lab('inspect', 'extdeck/hello', '--json')).out.replace(/^[^{]*/, '')) as SlideReport
  check(extReport.absFile === join(extRoot, 'extdeck/slides/010-hello.tsx') && extReport.file === 'private-decks/extdeck/slides/010-hello.tsx', 'external slide: file is root-relative, absFile is absolute', `${extReport.file} ${extReport.absFile}`)
  check(extReport.issues.every((i) => i.level !== 'error') && extReport.elements.some((e) => e.src.startsWith('private-decks/extdeck/slides/010-hello.tsx:')), 'external slide inspects clean and its elements are traced to private-decks/...')
  const extExp = await lab('export', 'extdeck')
  check(extExp.code === 0 && /Outside the repo/.test((await run('pdftotext', [resolve(repoRoot, 'exports/extdeck.pdf'), '-'])).stdout), 'external deck exports to a PDF with its text', extExp.out)

  // 8. A static site with only one deck, working from a sub-path.
  const out = resolve(repoRoot, '.lab/tmp/site')
  const built = await lab('build', 'stage1', '--out', out)
  check(built.code === 0 && existsSync(join(out, 'index.html')), 'lab build stage1 writes a site', built.out)
  const js = readdirSync(join(out, 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(out, 'assets', f), 'utf8')).join('')
  check(!js.includes('does-not-exist') && !js.includes('Outside the repo') && js.includes('Plain text slide'), 'the site holds only the chosen deck')
  const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' }
  const site = (handles.site = createServer((req, res) => {
    const file = join(out, decodeURIComponent((req.url ?? '/').split('?')[0]!.replace(/^\/sub\/path\/?/, '') || 'index.html'))
    if (!existsSync(file) || !(req.url ?? '').startsWith('/sub/path')) return void res.writeHead(404).end()
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
  }))
  await new Promise<void>((r) => site.listen(5198, '127.0.0.1', r))
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('requestfailed', (r) => errors.push(r.url()))
  await page.goto('http://127.0.0.1:5198/sub/path/')
  await page.waitForSelector('.grid > li')
  check((await page.locator('.grid > li').count()) === 4 && errors.length === 0, 'the built site shows the overview from a sub-path without errors', errors.join(' '))
  await page.goto('http://127.0.0.1:5198/sub/path/#/stage1/steps/first')
  await page.waitForSelector('.slide')
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => location.hash.endsWith('/second'))
  check(errors.length === 0, 'arrow keys step through the built site', errors.join(' '))
  await browser.close()
}

try {
  await main()
} catch (e) {
  failures.push('crashed')
  console.error(e)
} finally {
  handles.dev?.kill('SIGTERM')
  handles.site?.close()
  await new Promise((r) => setTimeout(r, 300))
  rmSync(outside, { recursive: true, force: true })
  rmSync(resolve(repoRoot, 'exports/extdeck.pdf'), { force: true })
  rmSync(resolve(repoRoot, 'exports/extdeck.report.json'), { force: true })
}
console.log(failures.length === 0 ? '\nall e2e checks passed' : `\n${failures.length} FAILED: ${failures.join('; ')}`)
process.exit(failures.length === 0 ? 0 : 1)
