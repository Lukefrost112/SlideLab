import { clock } from './clock.ts'
import { pendingAssets, resetAssets, waitAssets } from './assets.ts'
import { probe } from './probe.ts'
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
  state(): LabState
  probe(): SlideProbe
}

/** What the shell offers the lab: where we are and a way to go somewhere (as a fresh mount). */
export interface LabNav {
  current(): { deck: string; slide: string; step: string; stepIndex: number } | null
  navigate(deck: string, slide: string, step?: string): number // returns the mount epoch
}

declare global {
  interface Window { __lab: LabApi }
}

const frames = (n: number) =>
  new Promise<void>((resolve) => {
    const tick = (left: number) => (left === 0 ? resolve() : requestAnimationFrame(() => tick(left - 1)))
    tick(n)
  })

async function waitImages(timeoutMs: number): Promise<void> {
  const root = document.querySelector('[data-lab-slide]')
  const loading = [...(root?.querySelectorAll('img') ?? [])].filter((i) => !i.complete)
  if (loading.length === 0) return
  const done = Promise.all(loading.map((i) => new Promise((r) => (i.onload = i.onerror = r))))
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error(`ready() timed out waiting for images: ${loading.map((i) => i.src).join(', ')}`)), timeoutMs))
  await Promise.race([done, timeout])
}

export function installLab(nav: LabNav): void {
  const manual = clock.mode === 'manual'

  async function ready(timeoutMs = 15000): Promise<void> {
    await frames(2) // let effects run and the first layout happen
    await document.fonts.ready
    await Promise.all([waitAssets(timeoutMs), waitImages(timeoutMs)])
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
    if (!deck || !findSlide(deck, id!)) throw new Error(`goto: no slide "${slide}"`)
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
    if (manual) await ready()
  }

  async function seek(ms: number): Promise<void> {
    clock.seek(ms)
    await frames(2)
    clock.draw()
    await frames(2)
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

  window.__lab = { ready, goto, seek, state, probe }
}
