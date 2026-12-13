import { createContext, useContext } from 'react'

// Still pictures of 3D scenes: what a person sees in place of the model when the browser has no WebGL (or loses it).
// `npx lab stills <deck>` makes them (decks/<deck>/stills/<slide>.<step>.webp), the Vite plugin lists the ones that exist,
// and <Scene> shows the right one. Slide files know nothing about it. See docs/three.md.

/** What the virtual module hands over for one picture: a dynamic import of the file's address (`import(url)`). */
export type StillLoader = () => Promise<{ default?: unknown }>

/** The pictures of one slide, by step id: each gives the picture's address, or null when it cannot be had. */
export type SlideStills = Record<string, () => Promise<string | null>>

/** The file name (without `.webp`) of the picture of a slide at a step. Step ids have no spaces, `/` or `@`, but may have dots, so a name is only ever looked up, never taken apart. */
export const stillName = (slide: string, step: string): string => `${slide}.${step}`

/** The pictures of one slide out of a deck's list, found by exact name for each of the slide's steps. */
export function stillsForSlide(deck: Record<string, StillLoader> | undefined, slide: string, steps: string[]): SlideStills {
  const out: SlideStills = {}
  if (!deck) return out
  for (const step of steps) {
    const load = deck[stillName(slide, step)]
    if (!load) continue
    out[step] = () => load().then((m) => (typeof m.default === 'string' ? m.default : null), () => null)
  }
  return out
}

/** The pictures of the slide on show; null outside a slide. */
export const StillsContext = createContext<SlideStills | null>(null)
export const useStills = (): SlideStills | null => useContext(StillsContext)

/** Which stand-in a file belongs to. A file that is not `<slide>.<step>.webp` of a known slide has no owner (and is never shipped). Longest slide id wins, so `a.b` beats `a`. */
export function stillOwner(file: string, slideIds: string[]): string | null {
  if (!file.endsWith('.webp')) return null
  const base = file.slice(0, -'.webp'.length)
  let owner: string | null = null
  for (const id of slideIds) if (base.startsWith(`${id}.`) && base.length > id.length + 1 && (owner === null || id.length > owner.length)) owner = id
  return owner
}

/** What the 3D area of a slide shows. `manual` is the lab's own clock (inspect, export, video, stills): never a stand-in, a missing WebGL must fail there. */
export interface SceneView {
  /** Make the canvas (the live model). */
  canvas: boolean
  /** Show the still picture of this step. */
  picture: boolean
  /** Part labels, which are placed with the live camera. */
  labels: boolean
}
export function sceneView(o: { manual: boolean; webgl: boolean; failed: boolean; lost: boolean }): SceneView {
  if (o.manual) return { canvas: true, picture: false, labels: true } // the real thing or an error, never a picture
  if (!o.webgl || o.failed) return { canvas: false, picture: true, labels: false }
  if (o.lost) return { canvas: true, picture: true, labels: false } // the canvas is kept (the browser may give the context back), but it shows nothing now
  return { canvas: true, picture: false, labels: true }
}
