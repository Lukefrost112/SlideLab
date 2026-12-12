// End-to-end checks against a real browser. Run with: npm run test:e2e
import { execFile, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib'
import { PNG } from 'pngjs'
import { launchBrowser } from '../lab/browser.ts'
import { openSession } from '../lab/driver.ts'
import { MAX_INK_DIFF, MAX_TILE_DIFF } from '../lab/export.ts'
import type { ExportReport } from '../lab/export.ts'
import { compare, decodePng } from '../lab/pixels.ts'
import { repoRoot } from '../lab/roots.ts'
import { freePort } from '../lab/server.ts'
import type { DeckListing, SlideReport } from '../src/core/types.ts'
import { qaChecks, writeQaFixtures } from './qa.ts'
import { brokenSlideChecks, canvasChecks, writeRuntimeFixtures } from './runtime.ts'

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
// A slide whose only images come from CSS (a background and a mask), served slowly by the test below. Noise, so it is too big for Vite to inline.
mkdirSync(join(extRoot, 'extdeck/assets'), { recursive: true })
const noise = new PNG({ width: 96, height: 96 })
for (let i = 0; i < noise.data.length; i++) noise.data[i] = i % 4 === 3 ? 255 : (i * 7919 + (i >> 5) * 104729) % 251
writeFileSync(join(extRoot, 'extdeck/assets/bg.png'), PNG.sync.write(noise))
writeFileSync(
  join(extRoot, 'extdeck/slides/020-css-images.tsx'),
  `import { defineSlide, Frame } from 'slidelab'
import bg from '../assets/bg.png'

export default defineSlide({
  title: 'CSS images',
  component: () => (
    <Frame title="CSS images">
      <div style={{ width: 300, height: 200, backgroundImage: \`url(\${bg})\`, WebkitMaskImage: \`url(\${bg})\`, maskImage: \`url(\${bg})\` }} />
    </Frame>
  ),
})
`,
)
writeRuntimeFixtures(extRoot)
writeQaFixtures(extRoot)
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
  const devPort = await freePort() // never a fixed one: several checkouts may run these tests at once
  handles.dev = spawn(process.execPath, ['lab/cli.ts', 'dev', '--port', String(devPort)], { cwd: repoRoot, env: process.env, stdio: 'ignore' })
  for (let i = 0; i < 100 && !existsSync(resolve(repoRoot, '.lab/server.json')); i++) await new Promise((r) => setTimeout(r, 100))
  const url = (JSON.parse(readFileSync(resolve(repoRoot, '.lab/server.json'), 'utf8')) as { url: string }).url
  check(url.includes(`:${devPort}`), 'lab dev writes .lab/server.json', url)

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

  const failedAssets = (await api<SlideReport>('inspect?deck=broken&slide=asset-failed&step=main')).issues.filter((i) => i.rule === 'asset-failed').map((i) => i.message)
  check(failedAssets.some((m) => m.includes('does-not-exist-bg.png')), 'a failing CSS background-image is reported as a failed asset', failedAssets.join(' | '))

  // 5. CLI inspect reuses the running server and prints the short summary.
  const t0 = Date.now()
  const cli = await lab('inspect', 'scene@middle')
  check(cli.code === 0 && cli.out.includes('image: .lab/inspect/stage1/scene@middle.png') && existsSync(resolve(repoRoot, '.lab/inspect/stage1/scene@middle.json')), `lab inspect prints the image path and writes the JSON (${Date.now() - t0} ms)`, cli.out)
  const info = JSON.parse(readFileSync(resolve(repoRoot, '.lab/inspect/stage1/scene@middle.json'), 'utf8')) as SlideReport
  check(info.scenes.length === 1 && info.scenes[0]!.parts.some((p) => p.name === 'box' && p.box !== null), 'inspect reports the 3D scene with the named box on screen')
  check(info.elements.every((e) => e.src.startsWith('decks/stage1/') || e.src.startsWith('src/')), 'every element is traced to a source line', info.elements.map((e) => e.src).join(' '))
  const bad = await lab('inspect', 'broken/off-stage')
  check(bad.code === 1, 'lab inspect exits 1 when there is an error')

  // 6. PDF export of stage1. Two exports at once (stage1 and the external deck) must not trip over each other's temp files.
  const [exp, extExp] = await Promise.all([lab('export', 'stage1'), lab('export', 'extdeck')])
  check(exp.code === 0 && extExp.code === 0, 'two exports at once both succeed', exp.out + extExp.out)
  check(!readdirSync(resolve(repoRoot, '.lab/tmp')).some((f) => f.startsWith('export-')), 'exports remove their temp folders')
  const report = JSON.parse(readFileSync(resolve(repoRoot, 'exports/stage1.report.json'), 'utf8')) as ExportReport
  const expectedPages = stage1.slides.reduce((n, s) => n + (s.pdf === 'all' ? s.steps.length : 1), 0)
  check(report.pages.length === expectedPages && report.passed, `report lists ${expectedPages} pages and all passed`)
  const modes = Object.fromEntries(report.pages.map((p) => [`${p.slide}@${p.step}`, p.mode]))
  check(
    modes['text@main'] === 'layered' && modes['steps@first'] === 'layered' && modes['steps@third'] === 'layered' && modes['scene@right'] === 'layered' && modes['maths-media@main'] === 'fallback',
    'plain pages are layered, the gradient/overlay page falls back',
    JSON.stringify(modes),
  )
  // A light overlay over text: whole-tile noise stays under the tile limit, but the text is in the wrong colour. Only the ink measure sees it.
  const overlay = report.pages.find((p) => p.slide === 'overlay')!
  check(overlay.mode === 'fallback', 'a light translucent overlay over text (no gradient text) makes the page fall back', JSON.stringify(overlay.layered))
  check(overlay.layered!.worstTile <= MAX_TILE_DIFF && overlay.layered!.worstInk > MAX_INK_DIFF, `... caught by the ink measure (layered: tile ${overlay.layered!.worstTile} <= ${MAX_TILE_DIFF}, ink ${overlay.layered!.worstInk} > ${MAX_INK_DIFF})`)
  const good = report.pages.filter((p) => p.mode === 'layered')
  check(good.every((p) => p.worstInk <= MAX_INK_DIFF / 2), `correct layered pages leave at least 2x margin on the ink limit (worst ${Math.max(...good.map((p) => p.worstInk))})`)
  console.log(`     worst tile / ink: ${report.pages.map((p) => `${p.slide}@${p.step} ${p.mode} ${p.worstTile}/${p.worstInk}`).join(', ')}`)
  const pdfPath = resolve(repoRoot, 'exports/stage1.pdf')
  const pdf = await PDFDocument.load(readFileSync(pdfPath))
  check(pdf.getPageCount() === expectedPages, `PDF has ${expectedPages} pages`, String(pdf.getPageCount()))
  // Fonts must be real fonts. Variable fonts are exported by Chromium as Type 3 glyph procedures: not selectable text in some viewers, and poppler warns.
  const fonts = (await run('pdffonts', [pdfPath])).stdout.split('\n').slice(2).filter((l) => l.trim() !== '')
  check(fonts.length > 0 && !fonts.some((l) => /\bType 3\b/.test(l)), 'no Type 3 fonts in the PDF', fonts.filter((l) => /\bType 3\b/.test(l)).slice(0, 3).join(' | '))
  // Maths is drawn in the picture, with its TeX as invisible text: no KaTeX font in the file.
  check(!fonts.some((l) => l.includes('KaTeX')), 'the PDF has no KaTeX font (maths is in the picture)')
  for (const family of ['Archivo', 'JetBrainsMono']) {
    check(fonts.some((l) => l.includes(family) && /TrueType|Type 1/.test(l)), `the PDF embeds ${family} as TrueType/Type 1`, fonts.map((l) => l.split(/\s{2,}/)[0]).join(' '))
  }
  const poppler = await run('pdftoppm', ['-r', '20', '-png', pdfPath, join(outside, 'page')])
  check(!/Bad bounding box|Syntax/i.test(poppler.stderr), 'poppler renders the PDF without warnings', poppler.stderr.split('\n')[0])
  const text = (await run('pdftotext', [pdfPath, '-'])).stdout
  for (const phrase of ['npx lab export stage1', 'Text under a light panel', 'Plain text slide', 'Sharp, selectable text', 'Each step settles', 'Second: this line appears', 'Third: and so does this one', 'Gradient', 'translucent', 'A box that moves']) {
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
  check(extExp.code === 0 && /Outside the repo/.test((await run('pdftotext', [resolve(repoRoot, 'exports/extdeck.pdf'), '-'])).stdout), 'external deck exports to a PDF with its text', extExp.out)

  // ready() waits for images that only CSS asks for (background-image, mask-image), not just for <img>.
  const slow = await openSession(browser, url)
  await slow.goto('extdeck', 'hello', 'main') // load the page first, so that what follows measures the slide alone
  await slow.page.route('**/bg.png*', async (route) => {
    await new Promise((r) => setTimeout(r, 1500))
    await route.continue()
  })
  const waited = await slow.goto('extdeck', 'css-images', 'main')
  check(waited >= 1400 && (await slow.page.evaluate(() => window.__lab.state().pending.length)) === 0, `ready() waits for CSS background and mask images (took ${waited} ms for a 1500 ms image)`)
  await slow.close()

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
  await new Promise<void>((r) => site.listen(0, '127.0.0.1', r))
  const siteUrl = `http://127.0.0.1:${(site.address() as AddressInfo).port}/sub/path/`
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('requestfailed', (r) => errors.push(r.url()))
  await page.goto(siteUrl)
  await page.waitForSelector('.grid > li')
  check((await page.locator('.grid > li').count()) === stage1.slides.length && errors.length === 0, 'the built site shows the overview from a sub-path without errors', errors.join(' '))
  await page.goto(`${siteUrl}#/stage1/steps/first`)
  await page.waitForSelector('.slide')
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => location.hash.endsWith('/second'))
  check(errors.length === 0, 'arrow keys step through the built site', errors.join(' '))
  // 9. The live shell: 3D under the stage scale, and decks with slides that do not load or throw (tests/runtime.ts).
  const runtime = { url, browser, check, lab, extRoot }
  await canvasChecks(runtime)
  await brokenSlideChecks(runtime)
  await qaChecks(runtime)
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
