// End-to-end checks for the live shell: the 3D canvas under the stage scale, quick step reversals, and slides that fail.
// Called from e2e.ts (writeRuntimeFixtures before the dev server starts, runtimeChecks once it runs).
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Browser } from 'playwright'
import { openSession } from '../lab/driver.ts'
import { compare, decodePng } from '../lab/pixels.ts'
import type { Image } from '../lab/pixels.ts'
import type { SlideProbe } from '../src/core/types.ts'

export interface RuntimeEnv {
  url: string
  browser: Browser
  check: (ok: boolean, what: string, detail?: string) => void
}

/** Decks for these checks, written into the external deck root. */
export function writeRuntimeFixtures(extRoot: string): void {
  const slide = (deck: string, file: string, source: string) => {
    mkdirSync(join(extRoot, deck, 'slides'), { recursive: true })
    writeFileSync(join(extRoot, deck, 'deck.ts'), `import { defineDeck } from 'slidelab'\nexport default defineDeck({ title: '${deck}', hidden: true })\n`)
    writeFileSync(join(extRoot, deck, 'slides', file), source)
  }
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
