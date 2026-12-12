// End-to-end checks for PDF export details and inspect rules that were once wrong (shadows, SVG text, maths, size limits,
// --slides file names, number flags, glyph-ink overlaps, outline text, real-time slides). Called from e2e.ts.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { PNG } from 'pngjs'
import type { ExportReport } from '../lab/export.ts'
import { repoRoot } from '../lab/roots.ts'
import type { SlideReport } from '../src/core/types.ts'
import type { RuntimeEnv } from './runtime.ts'

const run = promisify(execFile)

function deck(extRoot: string, id: string, slides: Record<string, string>): void {
  mkdirSync(join(extRoot, id, 'slides'), { recursive: true })
  writeFileSync(join(extRoot, id, 'deck.ts'), `import { defineDeck } from 'slidelab'\nexport default defineDeck({ title: '${id}', hidden: true })\n`)
  for (const [file, source] of Object.entries(slides)) writeFileSync(join(extRoot, id, 'slides', file), source)
}

const head = `import { defineSlide, Frame, Tex } from 'slidelab'\nimport { useState, useEffect } from 'react'\nvoid Tex; void useState; void useEffect; void Frame\n`

export function writeQaFixtures(extRoot: string): void {
  deck(extRoot, 'qaexp', {
    '010-glow.tsx': `${head}export default defineSlide({ title: 'Glow', component: () => <Frame title="Shadows"><p style={{ position: 'absolute', left: 200, top: 400, margin: 0, fontSize: 90, fontWeight: 800, color: '#fde68a', textShadow: '0 0 24px #f59e0b, 0 6px 0 #92400e' }}>Glowing words here</p></Frame> })\n`,
    '020-svg.tsx': `${head}export default defineSlide({ title: 'Svg', component: () => <Frame title="Diagram"><svg viewBox="0 0 800 400" style={{ position: 'absolute', left: 0, top: 150, width: 1100, height: 550 }}><rect x="40" y="40" width="300" height="120" fill="#1e3a5f" /><text x="190" y="110" textAnchor="middle" fontSize="36" fill="#fff">Controller</text><text x="380" y="300" fontSize="40" fill="#92400e" transform="rotate(-20 380 300)">Rotated feedback</text></svg></Frame> })\n`,
    '030-maths.tsx': `${head}export default defineSlide({ title: 'Maths', component: () => <Frame title="Maths"><div style={{ fontSize: 56 }}><Tex tex="\\frac{a+b}{c} = \\sqrt{x_n^2}" /></div><p style={{ position: 'absolute', left: 0, top: 400, margin: 0 }}>Plain words after the maths</p></Frame> })\n`,
    '040-clean.tsx': `${head}
function Clean() {
  return (
    <Frame title="Looks busy, is fine">
      <div style={{ position: 'absolute', left: 0, top: 0, display: 'flex', gap: 40 }}>
        {['42', '97', '13'].map((n) => (
          <div key={n} style={{ lineHeight: 0.8 }}>
            <div style={{ fontSize: 200, fontWeight: 800 }}>{n}</div>
            <div style={{ fontSize: 28 }}>label {n}</div>
          </div>
        ))}
      </div>
      <p style={{ position: 'absolute', left: 0, top: 380, width: 500, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>A very long caption that is cut with an ellipsis on purpose</p>
      <div style={{ position: 'absolute', left: 900, top: 420, transform: 'rotate(-12deg)', background: '#facc15', color: '#111827', padding: '10px 24px', fontSize: 40, fontWeight: 800 }}>NEW</div>
      <div style={{ position: 'absolute', left: 900, top: 0, fontSize: 120, fontWeight: 900, WebkitTextFillColor: 'transparent', WebkitTextStroke: '3px #1e3a5f' }}>OUTLINE</div>
    </Frame>
  )
}
export default defineSlide({ title: 'Clean', component: Clean })\n`,
    // Chart labels in a clipped group: the clip does not touch them (visible, must be real text, page stays layered), or hides
    // them completely at this step (not on the slide: no inspect error, not in the PDF text).
    '060-clip.tsx': `${head}export default defineSlide({ title: 'Clip', component: () => <Frame title="Clipped labels"><svg viewBox="0 0 800 400" style={{ position: 'absolute', left: 0, top: 0, width: 800, height: 400 }}><defs><clipPath id="qa-clip"><rect x="0" y="0" width="500" height="400" /></clipPath></defs><g clipPath="url(#qa-clip)"><text x="40" y="100" fontSize="36" fill="#111">Visible label</text><text x="600" y="200" fontSize="36" fill="#111">Hiddenword</text></g></svg><p style={{ position: 'absolute', left: 0, top: 420, margin: 0, clipPath: 'inset(0 100% 0 0)' }}>Clippedaway</p><p style={{ position: 'absolute', left: 0, top: 480, margin: 0, opacity: 0 }}>Transparentword</p><p style={{ position: 'absolute', left: 0, top: 540, margin: 0 }}>Shown after all</p></Frame> })\n`,
    '070-blur.tsx': `${head}export default defineSlide({ title: 'Blur', component: () => <Frame title="Blurred"><p style={{ position: 'absolute', left: 0, top: 300, margin: 0, fontSize: 80, filter: 'blur(1.5px)' }}>Blurry but searchable</p></Frame> })\n`,
    '050-ticking.tsx': `${head}
function Ticking() {
  const [n, setN] = useState(0)
  useEffect(() => { const t = setInterval(() => setN((x) => x + 1), 100); return () => clearInterval(t) }, [])
  return <Frame title="Clock"><p style={{ position: 'absolute', left: 0, top: 300, margin: 0, fontSize: 200 }}>{n}</p><div style={{ position: 'absolute', left: 0, top: 650, width: 20 * (n % 40), height: 100, background: '#38bdf8' }} /></Frame>
}
export default defineSlide({ title: 'Ticking', component: Ticking })\n`,
  })
  // Noise photos: JPEG cannot squeeze them, so a small size limit has to lower the quality and then the picture scale.
  mkdirSync(join(extRoot, 'qaheavy/assets'), { recursive: true })
  const slides: Record<string, string> = {}
  for (let i = 1; i <= 6; i++) {
    const png = new PNG({ width: 480, height: 270 })
    let seed = i * 7919
    for (let p = 0; p < png.data.length; p++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      png.data[p] = p % 4 === 3 ? 255 : (seed >> 16) & 255
    }
    writeFileSync(join(extRoot, 'qaheavy/assets', `n${i}.png`), PNG.sync.write(png))
    slides[`0${i}0-p${i}.tsx`] = `import { defineSlide } from 'slidelab'\nimport img from '../assets/n${i}.png'\nexport default defineSlide({ title: 'P${i}', component: () => <><img src={img} alt="noise" style={{ position: 'absolute', inset: 0, width: 1920, height: 1080, imageRendering: 'pixelated' }} /><p style={{ position: 'absolute', left: 100, top: 100, margin: 0, fontSize: 80, color: '#fff', background: '#000' }}>Page ${i}</p></> })\n`
  }
  deck(extRoot, 'qaheavy', slides)
}

export async function qaChecks(env: RuntimeEnv): Promise<void> {
  const { check, lab } = env
  const pdftotext = async (file: string, extra: string[] = []) => (await run('pdftotext', [...extra, file, '-'])).stdout

  // Number flags are checked, not passed on as NaN.
  const bad = await lab('export', 'qaexp', '--max-mb', 'abc')
  check(bad.code === 1 && /--max-mb needs a number/.test(bad.out) && !/NaN/.test(bad.out), '--max-mb abc is refused with a message that names the flag', bad.out.slice(0, 200))

  // Export a few slides: own file name, full deck PDF untouched.
  const full = resolve(repoRoot, 'exports/qaexp.pdf')
  const all = await lab('export', 'qaexp')
  check(all.code === 0 && existsSync(full), 'qaexp exports', all.out.slice(-600))
  const fullBytes = readFileSync(full)
  const some = await lab('export', 'qaexp', '--slides', 'glow,svg')
  const partial = resolve(repoRoot, 'exports/qaexp.glow+svg.pdf')
  check(some.code === 0 && existsSync(partial) && readFileSync(full).equals(fullBytes), 'export --slides glow,svg writes qaexp.glow+svg.pdf and leaves qaexp.pdf alone', some.out.slice(-300))

  const report = JSON.parse(readFileSync(resolve(repoRoot, 'exports/qaexp.report.json'), 'utf8')) as ExportReport
  const page = (slide: string) => report.pages.find((p) => p.slide === slide)!
  // Text shadows stay in the picture, so the page is layered and the halo measure had a look at it.
  const glow = page('glow')
  check(glow.mode === 'layered' && glow.worstHalo <= 6, `a text-shadow slide stays layered (halo ${glow.worstHalo} <= 6)`, JSON.stringify(glow))
  // SVG text is real text; the rotated line is there too.
  const text = await pdftotext(full)
  for (const w of ['Controller', 'Glowing words here', 'Plain words after the maths']) check(text.includes(w), `pdftotext finds "${w}"`)
  // Slanted text is one real line in the file; pdftotext's default reading order cuts it into letters, -raw keeps the content order.
  // Content order, spaces ignored: poppler's raw mode drops the space glyphs of letter-spaced text (the file has them, ToUnicode maps them to U+0020).
  const raw = (await pdftotext(full, ['-raw'])).replace(/\s+/g, '')
  check(raw.includes('Rotatedfeedback'), 'rotated SVG text is real text in the PDF (pdftotext -raw)', raw.slice(0, 200))
  // Maths: the TeX reading is in place as invisible text, and the glyphs are in the picture (no KaTeX font in the file).
  check(/frac\{a\+b\}\{c\}/.test(text) && /sqrt/.test(text), 'maths has its TeX as selectable text', text.slice(0, 300))
  const fonts = (await run('pdffonts', [full])).stdout
  check(!/KaTeX/.test(fonts), 'no KaTeX font in the PDF (maths glyphs are in the picture)', fonts)
  // The picture carries the glow: render the page and look for the amber halo around the text (pixels far from any glyph).
  const png = resolve(repoRoot, '.lab/tmp/qaexp-glow')
  mkdirSync(resolve(repoRoot, '.lab/tmp'), { recursive: true })
  await run('pdftoppm', ['-r', '72', '-f', '1', '-l', '1', '-png', '-singlefile', full, png])
  const rendered = PNG.sync.read(readFileSync(`${png}.png`))
  let amber = 0
  for (let i = 0; i < rendered.data.length; i += 4) if (rendered.data[i]! > 120 && rendered.data[i + 1]! > 60 && rendered.data[i + 1]! < 170 && rendered.data[i + 2]! < 60) amber++
  check(amber > 200, `the glow is in the exported picture (${amber} amber pixels)`)

  // Clipped labels: layered when the clip does not touch the visible text; invisible words are not in the file; fallback pages stay searchable.
  const clipPage = page('clip')
  check(clipPage.mode === 'layered' && !clipPage.reasons.some((r) => r.includes('clip-path')), 'a clip-path that does not touch the visible text no longer forces a fallback', JSON.stringify(clipPage))
  check(text.includes('Visible label') && text.includes('Shown after all'), 'text inside a clipped SVG group is in the PDF')
  check(!/Hiddenword|Clippedaway|Transparentword/.test(text), 'text a clip-path or opacity 0 hides completely is not in the PDF text')
  check(page('blur').mode === 'fallback' && text.includes('Blurry but searchable'), 'a fallback page (picture over the text) is still searchable')

  // Size limit: heavy pages lose quality, the file fits, or the failure names the pages.
  const heavyPdf = resolve(repoRoot, 'exports/qaheavy.pdf')
  const t0 = Date.now()
  const loose = await lab('export', 'qaheavy', '--max-mb', '40')
  const looseSize = existsSync(heavyPdf) ? statSync(heavyPdf).size : 0
  check(loose.code === 0 && looseSize > 0, `heavy deck exports under a loose limit (${(looseSize / 1e6).toFixed(2)} MB, ${Date.now() - t0} ms)`, loose.out.slice(-300))
  // Noise is the worst case for JPEG: the bottom rungs of the ladder reach the size, but not the likeness. Ask for what the middle rungs give.
  const limit = Math.max(0.5, (looseSize / 1e6) * 0.75)
  const tight = await lab('export', 'qaheavy', '--max-mb', limit.toFixed(2))
  check(existsSync(heavyPdf), `--max-mb ${limit.toFixed(2)} writes the PDF`, tight.out.slice(-900))
  const tightSize = existsSync(heavyPdf) ? statSync(heavyPdf).size : Infinity
  const tightReport = JSON.parse(readFileSync(resolve(repoRoot, 'exports/qaheavy.report.json'), 'utf8')) as ExportReport
  check(tight.code === 0 && tightSize <= limit * 1e6 && tightReport.passed, `--max-mb ${limit.toFixed(2)} lowers quality until it fits (${(tightSize / 1e6).toFixed(2)} MB)`, tight.out.slice(-400))
  check(tightReport.pages.some((p) => p.picture && (p.picture.quality < 90 || p.picture.scale < 2)), 'the report says which pages were lowered', JSON.stringify(tightReport.pages[0]))
  const impossible = await lab('export', 'qaheavy', '--max-mb', '0.1')
  check(impossible.code === 1 && /heaviest/i.test(impossible.out) && /p\d/.test(impossible.out) && !/NaN/.test(impossible.out), 'an impossible limit fails and names the heaviest pages', impossible.out.slice(-400))

  // Inspect: false alarms stay quiet, outline text is judged by its stroke, real-time slides are caught.
  const inspect = async (slide: string) => JSON.parse((await lab('inspect', `qaexp/${slide}`, '--json')).out.replace(/^[^{]*/, '')) as SlideReport
  const clean = await inspect('clean')
  const errors = clean.issues.filter((i) => i.level === 'error')
  check(errors.length === 0, 'a busy slide with big numbers, an ellipsis, a rotated badge and outline text has no errors', errors.map((e) => `${e.rule}: ${e.message}`).join(' | '))
  const outline = clean.elements.find((e) => e.text?.startsWith('OUTLINE'))
  check(!!outline && (outline.contrast ?? 0) > 3, `outline text is measured by its stroke colour (contrast ${outline?.contrast})`)
  const svg = await inspect('svg')
  check(svg.elements.some((e) => e.kind === 'text' && e.text === 'Controller' && e.src.includes('020-svg.tsx')), 'SVG text is probed as a text element with its source')
  const maths = await inspect('maths')
  check(maths.elements.filter((e) => e.kind === 'math').every((e) => e.src.includes('030-maths.tsx')), 'maths elements name their source', maths.elements.filter((e) => e.kind === 'math').map((e) => e.src).join(' '))
  const clip = await inspect('clip')
  const said = clip.elements.map((e) => e.text ?? '').join(' | ')
  check(clip.issues.filter((i) => i.level === 'error').length === 0 && said.includes('Visible label') && said.includes('Shown after all'), 'inspect: labels a clip-path does not touch are checked, no false errors', clip.issues.map((i) => i.message).join('; '))
  check(!/Hiddenword|Clippedaway|Transparentword/.test(said), 'inspect: text hidden by a clip-path or opacity 0 is not reported', said)
  const ticking = await inspect('ticking')
  check(ticking.issues.some((i) => i.rule === 'not-deterministic'), 'a slide that follows real time (setInterval) is flagged', ticking.issues.map((i) => i.rule).join(','))
}
