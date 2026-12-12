// End-to-end checks for the live shell: the 3D canvas under the stage scale, quick step reversals, and slides that fail.
// Called from e2e.ts (writeRuntimeFixtures before the dev server starts, runtimeChecks once it runs).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Browser } from 'playwright'
import { repoRoot } from '../lab/roots.ts'
import { resolve } from 'node:path'
import { openSession } from '../lab/driver.ts'
import { compare, decodePng } from '../lab/pixels.ts'
import type { Image } from '../lab/pixels.ts'
import type { SlideProbe } from '../src/core/types.ts'

export interface RuntimeEnv {
  url: string
  browser: Browser
  check: (ok: boolean, what: string, detail?: string) => void
  lab: (...args: string[]) => Promise<{ code: number; out: string }>
  extRoot: string
}

/** Decks for these checks, written into the external deck root. */
export function writeRuntimeFixtures(extRoot: string): void {
  const slide = (deck: string, file: string, source: string) => {
    mkdirSync(join(extRoot, deck, 'slides'), { recursive: true })
    writeFileSync(join(extRoot, deck, 'deck.ts'), `import { defineDeck } from 'slidelab'\nexport default defineDeck({ title: '${deck}', hidden: true })\n`)
    writeFileSync(join(extRoot, deck, 'slides', file), source)
  }
  const bad = (file: string, source: string) => slide('rtbad', file, source)
  const ok = `import { defineSlide, Frame } from 'slidelab'\nexport default defineSlide({ title: 'Fine', component: () => <Frame title="Fine"><p>all good</p></Frame> })\n`
  bad('010-ok.tsx', ok)
  bad('020-syntax.tsx', `import { defineSlide, Frame } from 'slidelab'\nexport default defineSlide({ title: 'Syntax', component: () => <Frame title="Syntax"><p>unclosed</Frame> })\n`)
  bad(
    '030-throws.tsx',
    `import { defineSlide, Frame } from 'slidelab'\nfunction Boom(): never { throw new TypeError('kaboom from the slide') }\nexport default defineSlide({ title: 'Throws', component: () => <Frame title="Throws"><Boom /></Frame> })\n`,
  )
  bad('040-nodefault.tsx', `export const x = 1\n`)
  bad('050-dupsteps.tsx', `import { defineSlide, Frame } from 'slidelab'\nexport default defineSlide({ title: 'Dup', steps: ['a', 'a'], component: () => <Frame title="Dup"><p>x</p></Frame> })\n`)
  slide('rtthrow', '010-ok.tsx', ok)
  slide(
    'rtthrow',
    '060-late.tsx',
    `import { defineSlide, Frame, useStep } from 'slidelab'
function Late() {
  const step = useStep()
  if (step.is('b')) throw new Error('step b cannot be drawn')
  return <Frame title="Late"><p>step a is fine</p></Frame>
}
export default defineSlide({ title: 'Late', steps: ['a', 'b'], component: Late })
`,
  )

  // Two boxes that react to the pointer, so that raycasting under the stage's CSS scale can be tried.
  slide(
    'rtlive',
    '010-hover.tsx',
    `import { useState } from 'react'
import { defineSlide, Frame, Scene } from 'slidelab'

function Pad(props: { name: string; x: number; color: string; on: (name: string) => void }) {
  return (
    <mesh name={props.name} position={[props.x, 0, 0]} onPointerOver={() => props.on(props.name)} onPointerOut={() => props.on('')}>
      <boxGeometry args={[2.4, 2.4, 2.4]} />
      <meshStandardMaterial color={props.color} />
    </mesh>
  )
}

function Hover() {
  const [hovered, setHovered] = useState('')
  return (
    <Frame title="Hover">
      <div data-hovered={hovered} style={{ position: 'absolute', inset: 0 }}>
        <Scene camera={{ position: [0, 0, 11] }}>
          <ambientLight intensity={0.7} />
          <directionalLight position={[3, 5, 6]} intensity={2} />
          <Pad name="left" x={-3} color="#38bdf8" on={setHovered} />
          <Pad name="right" x={3} color="#fb923c" on={setHovered} />
        </Scene>
      </div>
    </Frame>
  )
}

export default defineSlide({ title: 'Hover', component: Hover })
`,
  )
}

// ---- 3D under the stage scale ----

const SIZES = [
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [1024, 768],
  [640, 360],
  [1280, 720],
  [1920, 1080],
] as const

function crop(img: Image, x: number, y: number, w: number, h: number): Image {
  const data = new Uint8Array(w * h * 4)
  for (let r = 0; r < h; r++) data.set(img.data.subarray(((y + r) * img.w + x) * 4, ((y + r) * img.w + x + w) * 4), r * w * 4)
  return { w, h, data }
}

export async function canvasChecks(env: RuntimeEnv): Promise<void> {
  const { url, browser, check } = env
  const still = await openSession(browser, url)
  await still.goto('rtlive', 'hover', 'main')
  const stillPng = await still.png()
  await still.close()
  const asImg = `data:image/png;base64,${stillPng.toString('base64')}`

  for (const dpr of [1, 2]) {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr })
    const page = await ctx.newPage()
    const reference = await ctx.newPage()
    await page.goto(`${url}/#/rtlive/hover/main`)
    await page.waitForSelector('canvas')
    for (const [w, h] of SIZES) {
      const tag = `3D at ${w}x${h}${dpr > 1 ? ` (dpr ${dpr})` : ''}`
      await page.setViewportSize({ width: w, height: h })
      await page.waitForFunction(() => Boolean(window.__lab)) // the page is there; the resize follows within a frame or two
      await page.waitForTimeout(400)
      const k = Math.min(w / 1920, h / 1080)
      const m = await page.evaluate(() => {
        const c = document.querySelector('canvas')!
        const r = c.getBoundingClientRect()
        const box = c.parentElement!.parentElement!.parentElement!.getBoundingClientRect() // the Scene's own container
        return { layoutW: c.clientWidth, layoutH: c.clientHeight, bufW: c.width, bufH: c.height, rect: { x: r.x, y: r.y, w: r.width, h: r.height }, box: { x: box.x, y: box.y, w: box.width, h: box.height } }
      })
      const ratio = Math.min(2, k * dpr)
      check(
        Math.abs(m.rect.w - m.box.w) < 1.5 && Math.abs(m.rect.h - m.box.h) < 1.5 && Math.abs(m.rect.x - m.box.x) < 1.5 && Math.abs(m.rect.y - m.box.y) < 1.5,
        `${tag}: the canvas fills its container on screen`,
        JSON.stringify({ rect: m.rect, box: m.box }),
      )
      check(
        Math.abs(m.bufW - m.layoutW * ratio) <= 1 && Math.abs(m.bufH - m.layoutH * ratio) <= 1,
        `${tag}: the drawing buffer is ${ratio.toFixed(2)}x its layout size (${m.layoutW}x${m.layoutH} -> ${m.bufW}x${m.bufH})`,
      )

      // The picture, against the still picture shown by the browser at the same size.
      await reference.setViewportSize({ width: w, height: h })
      await reference.setContent(
        `<body style="margin:0;background:#000"><img id="i" src="${asImg}" style="position:absolute;left:${(w - 1920 * k) / 2}px;top:${(h - 1080 * k) / 2}px;width:${1920 * k}px;height:${1080 * k}px"></body>`,
      )
      await reference.evaluate(() => (document.getElementById('i') as HTMLImageElement).decode())
      const x = Math.ceil(m.rect.x * dpr) + 3
      const y = Math.ceil(m.rect.y * dpr) + 3
      const cw = Math.floor(m.rect.w * dpr) - 6
      const ch = Math.floor(m.rect.h * dpr) - 6
      const live = crop(decodePng(await page.screenshot()), x, y, cw, ch)
      const ref = crop(decodePng(await reference.screenshot()), x, y, cw, ch)
      const diff = compare(live, ref)
      check(diff.worstTile < 12, `${tag}: the live picture matches the still picture scaled (worst tile ${diff.worstTile})`, JSON.stringify(diff))

      // The pointer: over a box it is hovered, over nothing it is not.
      const probe = await page.evaluate(() => (window.__lab.probe() as SlideProbe).scenes[0]!)
      const off = await page.evaluate(() => {
        const s = document.querySelector('.stage')!.getBoundingClientRect()
        return { x: s.x, y: s.y }
      })
      const at = (b: { x: number; y: number; w: number; h: number }) => ({ x: off.x + (b.x + b.w / 2) * k, y: off.y + (b.y + b.h / 2) * k })
      const hovered = async (p: { x: number; y: number }) => {
        await page.mouse.move(0, 0)
        await page.mouse.move(p.x, p.y)
        await page.waitForTimeout(60)
        return page.evaluate(() => document.querySelector('[data-hovered]')!.getAttribute('data-hovered'))
      }
      const parts = Object.fromEntries(probe.parts.map((p) => [p.name, p.box!]))
      const gotLeft = await hovered(at(parts.left!))
      const gotRight = await hovered(at(parts.right!))
      const gotNone = await hovered(at({ x: parts.left!.x + parts.left!.w / 2, y: probe.box.y + 4, w: 0, h: 0 }))
      check(gotLeft === 'left' && gotRight === 'right' && gotNone === '', `${tag}: the pointer hits the box it is over`, `left:${gotLeft} right:${gotRight} empty:${gotNone}`)
    }
    await ctx.close()
  }
}

// ---- a deck with broken slides ----

const stack = /^\s+at /m

export async function brokenSlideChecks(env: RuntimeEnv): Promise<void> {
  const { url, browser, check, lab, extRoot } = env

  const listed = await lab('list')
  check(/rtbad/.test(listed.out) && /stage1/.test(listed.out), 'lab list still lists every deck when a slide is broken', listed.out.slice(0, 300))
  check(/syntax\s+BROKEN\s+\S*rtbad\/slides\/020-syntax\.tsx:.*JSX/.test(listed.out), 'lab list shows the broken slide with its file and the parser\'s message')
  check(/nodefault\s+BROKEN.*040-nodefault\.tsx:.*no default export/.test(listed.out) && /dupsteps\s+BROKEN.*050-dupsteps\.tsx:.*Duplicate step id "a"/.test(listed.out), 'lab list: a missing default export and a duplicate step id are named too')
  check(/^ {2}ok {2}Fine/m.test(listed.out) && /^ {2}late {2}Late {2}steps: a, b/m.test(listed.out) && /^rtthrow/m.test(listed.out), 'lab list: the good slides of that deck are listed as usual')

  const good = await lab('inspect', 'rtbad/ok')
  check(good.code === 0, 'lab inspect of a good slide next to broken ones works', good.out.slice(0, 300))
  for (const [slide, file, text] of [
    ['syntax', '020-syntax.tsx', 'JSX'],
    ['nodefault', '040-nodefault.tsx', 'no default export'],
    ['dupsteps', '050-dupsteps.tsx', 'Duplicate step id'],
    ['throws', '030-throws.tsx', 'TypeError: kaboom from the slide'],
    ['late@b', '060-late.tsx', 'step b cannot be drawn'],
  ] as const) {
    const r = await lab('inspect', `${slide.startsWith('late') ? 'rtthrow' : 'rtbad'}/${slide}`)
    check(r.code === 1 && r.out.includes(file) && r.out.includes(text) && !stack.test(r.out), `lab inspect ${slide}: exit 1, names ${file} and "${text}", no stack`, r.out.slice(0, 300))
  }
  const noStep = await lab('inspect', 'rtbad/ok@nostep')
  check(noStep.code === 1 && /No step "nostep"/.test(noStep.out) && !stack.test(noStep.out), 'lab inspect x@nostep is a clean error', noStep.out.slice(0, 200))

  const exported = await lab('export', 'rtbad')
  check(
    exported.code === 1 && exported.out.includes('020-syntax.tsx') && exported.out.includes('040-nodefault.tsx') && !stack.test(exported.out) && !existsSync(resolve(repoRoot, 'exports/rtbad.pdf')),
    'lab export of a deck with a broken slide refuses, names the files and writes nothing',
    exported.out.slice(0, 400),
  )
  const lateExport = await lab('export', 'rtthrow')
  check(lateExport.code === 1 && lateExport.out.includes('060-late.tsx') && !stack.test(lateExport.out), 'lab export names a slide that throws while rendering', lateExport.out.slice(0, 300))

  // The page: overview, presenting, stepping, and getting well again without a restart.
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  const pageErrors: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))
  await page.goto(`${url}/#/rtbad`)
  await page.waitForSelector('.grid > li')
  check((await page.locator('.grid > li').count()) === 5 && (await page.locator('vite-error-overlay').count()) === 0, 'the overview shows all five slides, broken ones included, with no Vite error overlay')
  const notes = await page.locator('.grid .problem-note').allTextContents()
  check(notes.length === 3 && notes.some((n) => n.includes('020-syntax.tsx')), 'the overview says what is wrong under each broken slide', notes.join(' | '))
  const bodyOf = () => page.locator('[data-lab-slide]').innerText()
  await page.goto(`${url}/#/rtbad/ok/main`)
  await page.waitForSelector('.slide')
  check((await bodyOf()).includes('all good'), 'a good slide still presents')
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => location.hash.endsWith('/syntax/main'))
  let text = await bodyOf()
  check(text.includes('cannot be shown') && text.includes('020-syntax.tsx') && text.includes('JSX'), 'presenting a slide that does not parse shows a plain panel with file and message', text.slice(0, 200))
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => location.hash.endsWith('/throws/main'))
  text = await bodyOf()
  check(text.includes('030-throws.tsx') && text.includes('kaboom from the slide'), 'a slide that throws while rendering shows the panel with the exception')
  await page.goto(`${url}/#/rtthrow/late/a`)
  await page.waitForFunction(() => document.body.innerText.includes('step a is fine'))
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => document.body.innerText.includes('step b cannot be drawn'))
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(() => document.body.innerText.includes('step a is fine'))
  check(true, 'a slide that throws at one step recovers when stepping back to one that works')
  check(pageErrors.length === 0, 'no uncaught page errors', pageErrors.join(' | '))

  // Fixing the file recovers through the running dev server's reload: no restart.
  const file = join(extRoot, 'rtbad/slides/020-syntax.tsx')
  await page.goto(`${url}/#/rtbad`)
  await page.waitForSelector('.grid > li')
  writeFileSync(file, `import { defineSlide, Frame } from 'slidelab'\nexport default defineSlide({ title: 'Syntax fixed', component: () => <Frame title="Syntax"><p>closed</p></Frame> })\n`)
  await page.waitForFunction(() => document.body.innerText.includes('Syntax fixed'), undefined, { timeout: 15000 })
  check((await page.locator('.grid .problem-note').count()) === 2, 'fixing a slide file updates the open page without a restart')
  const after = await lab('list')
  check(/syntax\s+Syntax fixed/.test(after.out) && !/syntax\s+BROKEN/.test(after.out), 'and lab list sees it too')
  const fixed = await lab('inspect', 'rtbad/syntax')
  check(fixed.code === 0, 'and lab inspect works on it', fixed.out.slice(0, 200))
  await page.context().close()
}
