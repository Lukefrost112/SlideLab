// Text size check for the track A2 demo decks (light and dark): everything the audience must read is at least 26 px on the 1920 stage.
// Runs `lab inspect --all-steps` for every demo slide, then reads the element lists. Run: node tests/components2-text.e2e.ts [slide ...]
// LAB_REUSE=1 reads the files of the last inspect run instead of running it again.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const MIN = 26
const DECKS = ['demo-components-2', 'demo-components-2-dark']
const only = process.argv.slice(2)
const slides = readdirSync('decks/demo-components-2/slides').map((f) => f.replace(/^\d+-/, '').replace(/\.tsx$/, '')).filter((s) => only.length === 0 || only.includes(s))
let failed = 0, texts = 0

for (const deck of DECKS) {
  for (const slide of slides) {
    if (process.env.LAB_REUSE !== '1') {
      try { execFileSync('npx', ['lab', 'inspect', `${deck}/${slide}`, '--all-steps'], { stdio: 'pipe' }) } catch (e) { console.log(`FAIL ${deck}/${slide}: lab inspect reported errors\n${String((e as { stdout?: Buffer }).stdout ?? '').split('\n').filter((l) => /error|warn/.test(l)).join('\n')}`); failed++ }
    }
    const dir = `.lab/inspect/${deck}`
    if (!existsSync(dir)) continue
    for (const f of readdirSync(dir).filter((n) => n.startsWith(`${slide}@`) && n.endsWith('.json'))) {
      const d = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as { elements: { text?: string; font?: { size: number }; box: { h: number } }[] }
      for (const e of d.elements) {
        if (!e.text || !e.font || e.text.startsWith('Sample data')) continue // the label that says the numbers are invented is a note to the author
        texts++
        if (e.font.size < MIN) { console.log(`FAIL ${deck}/${f}: "${e.text.slice(0, 30)}" is ${e.font.size} px (minimum ${MIN})`); failed++ }
      }
    }
  }
}
console.log(failed === 0 ? `all ok (${texts} texts of ${slides.length * DECKS.length} slides, none under ${MIN} px)` : `${failed} problems`)
process.exit(failed === 0 ? 0 : 1)
