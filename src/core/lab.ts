import { clock } from './clock.ts'
import { pendingAssets, resetAssets, trackOnce, waitAssets } from './assets.ts'
import { probe } from './probe.ts'
import { problemLine } from './problems.ts'
import { findSlide } from './registry.ts'
import type { SlideProbe } from './types.ts'

// window.__lab: how inspect, export and (later) video drive the page.

export interface LabState {
  deck: string | null
  slide: string | null
  step: string | null
  stepIndex: number
  time: number
  mode: 'live' | 'manual'
  pending: string[]
}

export interface LabApi {
  ready(timeoutMs?: number): Promise<void>
  goto(slide: string, step?: string): Promise<void>
  seek(ms: number): Promise<void>
  /**
   * Video: show a slide at a step without settling it, so its motion is still to come. `fresh` mounts from scratch and
   * starts the clock at 0; otherwise the move is a navigation like a key press (a step, or a slide with its transition)
   * starting at the current clock time. Waits for fonts and images with the clock standing still.
   */
  play(slide: string, step: string, fresh?: boolean): Promise<void>
  /** Video: move the clock to `ms`, draw, and say when the motion ends. */
  frame(ms: number): Promise<{ at: number; ambient: boolean }>
  state(): LabState
  probe(): SlideProbe
}

/** What the shell offers the lab: where we are and a way to go somewhere (as a fresh mount). */
export interface LabNav {
  current(): { deck: string; slide: string; step: string; stepIndex: number } | null
  navigate(deck: string, slide: string, step?: string, fresh?: boolean): number // returns the mount epoch; fresh (default) mounts from scratch
}

declare global {
  interface Window { __lab: LabApi }
}

const frames = (n: number) =>
  new Promise<void>((resolve) => {
    const tick = (left: number) => (left === 0 ? resolve() : requestAnimationFrame(() => tick(left - 1)))
    tick(n)
  })

const CSS_IMAGE_PROPS = ['background-image', 'mask-image', '-webkit-mask-image', 'border-image-source'] as const
const URL_IN_CSS = /url\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^)\s]*))\s*\)/g

/** Every image url a slide paints with CSS (backgrounds, masks, border images), as absolute urls. */
export function cssImageUrls(root: Element): string[] {
  const urls = new Set<string>()
  for (const el of [root, ...root.querySelectorAll('*')]) {
    for (const pseudo of [null, '::before', '::after']) {
      const cs = getComputedStyle(el, pseudo)
      for (const prop of CSS_IMAGE_PROPS) {
        for (const m of cs.getPropertyValue(prop).matchAll(URL_IN_CSS)) {
          const raw = (m[1] ?? m[2] ?? m[3] ?? '').replace(/\\(.)/g, '$1')
          if (raw && !raw.startsWith('#')) urls.add(new URL(raw, document.baseURI).href) // #id is an SVG reference, not a file
        }
      }
    }
  }
  return [...urls]
}

function loadAndDecode(url: string): Promise<void> {
  const img = new Image()
  img.src = url
  return img.decode()
}

/**
 * Everything the slide paints from a file must be loaded and decoded before it counts as ready:
 * <img> and SVG <image> elements, and CSS background / mask / border images.
 * A failing <img> is reported by probe(); a failing CSS or SVG image is registered as a failed asset here.
 */
async function waitImages(timeoutMs: number): Promise<void> {
  const root = document.querySelector('[data-lab-slide]')
  if (!root) return
  const imgs = [...root.querySelectorAll('img')].filter((i) => i.currentSrc || i.src)
  // decode() settles once the bitmap is ready to paint, also for an image that is already complete. A failure is probe()'s to report.
  const decoding = imgs.map((i) => i.decode().catch(() => undefined))
  for (const el of root.querySelectorAll('image')) {
    const href = el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
    if (href && !href.startsWith('#')) trackOnce(`svg image ${href}`, loadAndDecode(new URL(href, document.baseURI).href))
  }
  for (const url of cssImageUrls(root)) trackOnce(`css image ${url}`, loadAndDecode(url))
  const timeout = new Promise<never>((_, rej) =>
    setTimeout(() => rej(new Error(`ready() timed out waiting for images: ${imgs.map((i) => i.src).join(', ')}`)), timeoutMs),
  )
  await Promise.race([Promise.all(decoding), timeout])
}

export function installLab(nav: LabNav): void {
  const manual = clock.mode === 'manual'

  async function ready(timeoutMs = 15000): Promise<void> {
    await frames(2) // let effects run and the first layout happen
    await document.fonts.ready
    await waitImages(timeoutMs) // first: it registers the assets that waitAssets then waits for
    await waitAssets(timeoutMs)
    if (manual) {
      const cur = nav.current()
      clock.settle((cur && findSlide(cur.deck, cur.slide)?.poster) ?? 2000)
    }
    await frames(2) // React applies what the settle changed
    await document.fonts.ready
    clock.draw()
    await frames(2) // frames reach the screen
  }

  async function goto(slide: string, step?: string): Promise<void> {
    const cur = nav.current()
    const [deck, id] = slide.includes('/') ? (slide.split('/') as [string, string]) : [cur?.deck, slide]
    const target = deck ? findSlide(deck, id!) : undefined
    if (!deck || !target) throw new Error(`goto: no slide "${slide}"`)
    if (target.error) throw new Error(problemLine(target.file, target.error)) // never loaded: nothing to mount
    if (manual) {
      resetAssets()
      clock.reset()
    }
    const epoch = nav.navigate(deck, id!, step)
    const start = performance.now()
    while (document.querySelector('[data-lab-slide]')?.getAttribute('data-epoch') !== String(epoch)) {
      if (performance.now() - start > 10000) throw new Error(`goto: slide "${slide}" did not mount`)
      await frames(1)
    }
    shown(slide) // thrown while rendering: the panel is up instead of the slide
    try {
      if (manual) await ready()
    } catch (e) {
      shown(slide) // what a slide threw is the reason, not that the picture never became ready
      throw e
    }
    shown(slide) // thrown by an effect
  }

  /** A slide that threw while rendering is replaced by a panel that carries the file and the exception: pass it on as the error. */
  function shown(slide: string): void {
    const panel = document.querySelector('[data-lab-slide] [data-lab-error]')
    if (panel) throw new Error(panel.getAttribute('data-lab-error') ?? `goto: slide "${slide}" failed to render`)
  }

  async function seek(ms: number): Promise<void> {
    clock.seek(ms)
    await frames(2)
    clock.draw()
    await frames(2)
  }

  async function play(slide: string, step: string, fresh = false): Promise<void> {
    if (!manual) throw new Error('play() only works in manual mode (add ?mode=still)')
    const cur = nav.current()
    const [deck, id] = slide.includes('/') ? (slide.split('/') as [string, string]) : [cur?.deck, slide]
    const target = deck ? findSlide(deck, id!) : undefined
    if (!deck || !target) throw new Error(`play: no slide "${slide}"`)
    if (target.error) throw new Error(problemLine(target.file, target.error))
    if (fresh) {
      resetAssets()
      clock.reset()
    }
    nav.navigate(deck, id!, step, fresh)
    const start = performance.now()
    const here = () => {
      const el = document.querySelector('[data-lab-slide]')
      return el?.getAttribute('data-slide') === id && el.getAttribute('data-step') === step
    }
    while (!here()) {
      if (performance.now() - start > 10000) throw new Error(`play: slide "${slide}" did not mount`)
      await frames(1)
    }
    shown(slide)
    await frames(2)
    await document.fonts.ready
    await waitImages(15000)
    await waitAssets(15000)
    await frames(2)
    clock.draw()
    await frames(2)
    shown(slide)
  }

  async function frame(ms: number): Promise<{ at: number; ambient: boolean }> {
    clock.seek(ms)
    await frames(1)
    clock.draw()
    await frames(1)
    return clock.quiet()
  }

  function state(): LabState {
    const cur = nav.current()
    return {
      deck: cur?.deck ?? null,
      slide: cur?.slide ?? null,
      step: cur?.step ?? null,
      stepIndex: cur?.stepIndex ?? -1,
      time: clock.ms,
      mode: clock.mode,
      pending: pendingAssets(),
    }
  }

  window.__lab = { ready, goto, seek, play, frame, state, probe }
}
