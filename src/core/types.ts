import type { ComponentType, JSX } from 'react'
import type { SlideStills, StillLoader } from './stills.ts'

// ---- authoring: what deck and slide files export ----

export type StepDef = string | { id: string; notes?: string }
export interface Step { id: string; notes?: string }
export type PdfPages = 'last' | 'all' | string[] | false

/** How the presenter moves from the previous slide to this one. See docs/effects.md. */
export type TransitionName =
  | 'none' | 'fade' | 'push' | 'cover' | 'wipe' | 'iris' | 'zoom-through' | 'dissolve' | 'morph'
  | 'rise' | 'drop' | 'lift' | 'dive' | 'tower' | 'fold' | 'pixels' | 'ink'
  | `${'push' | 'cover' | 'wipe'}:${'up' | 'down'}`
  | `shader:${string}`
export type ThemeName = 'signal' | 'instrument' | 'poster'
export type Tone = 'light' | 'dark' | 'accent'

/** What a deck-wide master (header, footer, page number) receives for the slide on screen. */
export interface MasterProps {
  deck: string
  deckTitle: string
  title: string
  number: number // 1-based position of the slide in the deck
  total: number
  section?: string
  tone?: Tone // set when the slide has its own tone, so the master can follow it
}
/** A slide's say over the master: `false` hides it; an object changes what it shows. */
export type SlideMaster = false | { section?: string; tone?: Tone }

export interface DeckDef {
  title: string
  theme?: ThemeName // default 'signal'
  master?: ComponentType<MasterProps> // default: the theme's own master
  lang?: string
  hidden?: boolean // kept out of the deck list; still reachable by URL (used by test decks)
  defaults?: { poster?: number; transition?: TransitionName }
  /** `first`: slides whose pages open the PDF, whatever their place in the talk (a names page that must be page 1). */
  pdf?: { maxMB?: number; fileName?: string; first?: string[] }
}

export interface SlideDef {
  title: string
  steps?: StepDef[]
  notes?: string
  poster?: number
  pdf?: PdfPages
  transition?: TransitionName // into this slide; the later slide of a pair decides, and going back plays it in reverse
  master?: SlideMaster
  /** Not part of the talk: the arrow keys, the slide numbers, the PDF and the video skip it. Reached by its address or a link (backup slides, drafts). */
  hidden?: boolean
  component: () => JSX.Element
}

// ---- registry: the same data after normalising ----

export interface Slide {
  id: string
  deck: string
  file: string // display path: "decks/<deck>/slides/..." in the repo, "<root folder>/<deck>/..." elsewhere
  absFile: string
  /** Why the slide cannot be shown (syntax error, no default export, duplicate step id...). Such a slide has one step, "main", and draws an error panel. */
  error?: string
  title: string
  steps: Step[]
  notes?: string
  poster: number
  pdf: PdfPages
  transition?: TransitionName // undefined: morph when both slides share Morph ids, otherwise none
  master?: SlideMaster
  /** Still pictures of the 3D scene, by step id (`lab stills`). Shown in place of the model when the browser has no WebGL. */
  stills?: SlideStills
  hidden?: boolean
  component: () => JSX.Element
}

export interface Deck {
  id: string
  root: string // name of the deck root folder it lives in
  rootPath: string // absolute path of that folder
  file: string // display path of deck.ts
  absFile: string
  /** Why deck.ts (or theme.css) is unusable; the deck then has its folder name as title. Its slides still load on their own. */
  error?: string
  def: DeckDef
  slides: Slide[]
}

/**
 * What the virtual module (made by the Vite plugin) hands the registry. Nothing in it is imported statically: a file is
 * loaded through `load()` so that one that fails cannot take the others down. A file the plugin already knows to be
 * broken (syntax error, unresolvable import) has `error` instead of `load`.
 */
export interface FileSource {
  id: string
  file: string
  absFile: string
  error?: string
  load?: () => Promise<{ default?: unknown }>
}
export interface DeckSource extends FileSource {
  root: string
  rootPath: string
  themeError?: string // theme.css is not usable; the plugin left it out
  /** The still pictures that exist in the deck's `stills/` folder, by file name without `.webp`. Only slides that may be given away (see the plugin). */
  stills?: Record<string, StillLoader>
  slides: FileSource[]
}

// ---- inspect: what the page reports and what the CLI writes ----

export interface Box { x: number; y: number; w: number; h: number }

export interface ElementInfo {
  ref: string
  kind: 'text' | 'image' | 'shape' | 'canvas' | 'svg' | 'math' | 'video' | 'link'
  text?: string
  box: Box
  font?: { family: string; size: number; weight: number; lineHeight: number }
  color?: string
  contrast?: number
  src: string
  via: string[]
  href?: string
}

/** What the page measures. The extra fields feed the rules and are not kept in reports. */
export interface ProbeElement extends ElementInfo {
  parent: string | null // ref of the nearest enclosing probe element
  rects: Box[] // one per line of text (text, link and math only)
  ink?: Box[] // the same lines, cut down to where glyphs can be (ascender to descender), for overlap tests
  frame?: Box // the element's own box, when it paints a background or border: the card the text sits in
  stack?: string[] // the whole font-family list, unquoted
  leaf?: boolean // no child elements: Chromium's font report for it is about its own text only
  stroked?: boolean // text drawn with an outline (-webkit-text-stroke or SVG stroke)
  masked?: boolean // a mask on the element or an ancestor: it may show nothing at this step
  rotated?: boolean // the text (or an ancestor) is rotated or skewed, so its rects are bounding boxes
  distorted?: number // images: how much the aspect ratio is off (0.3 = 30% too wide or tall)
  order?: number[] // paint-order key (see probe)
  hidden?: { lines: number; of: number } // set by inspect: lines of text with no visible ink at all (covered, or invisible)
  fonts?: { family: string; custom: boolean; glyphs: number }[] // set by inspect: what Chromium really used
  allow: string[] // rules opted out with data-lab-allow, own or inherited
  alpha: number // text colour alpha times ancestors' opacity
  gradientText: boolean // text is painted through background-clip, colour not measurable
  clipped?: number // px of text cut off by an ancestor's overflow
  missingAlt?: boolean
}

export interface SceneInfo {
  ref: string
  src: string
  box: Box
  camera: { position: number[]; fov: number }
  /** Named parts. For a rig these are its friendly parts; the optional fields describe their state in the picture. */
  parts: {
    name: string
    visible: boolean
    position: number[]
    box: Box | null
    show?: number // 0 hidden .. 1 shown
    ghost?: number // 0 solid .. 1 see-through
    heat?: number | null
    offset?: number[] // how far explode and moves have taken it
    onScreen?: number // share of its box that is inside the picture, 0..1
  }[]
  /** Set for a scene with a rig. */
  rig?: { states: string[]; state: string[]; partNames: string[] }
  /** Part labels (DOM text) with the part they name. `known` is false when the part does not exist in the rig. */
  labels?: { part: string; text: string; box: Box | null; known: boolean }[]
  /**
   * The name of the part under a point of the stage (1920 x 1080 stage pixels), or null. Browser side only (a function does not survive
   * the JSON of a report); only scenes with a rig have it. The part is the one a person sees there: hidden and see-through parts are not hit.
   */
  pick?: (x: number, y: number) => string | null
}

export interface SlideProbe {
  elements: ProbeElement[]
  scenes: SceneInfo[]
  failedAssets: { name: string; error?: string }[]
}

export interface Issue {
  level: 'error' | 'warn' | 'info'
  rule: string
  message: string
  refs: string[]
  fix?: string
}

export interface SlideReport {
  deck: string
  slide: string
  step: string
  stepIndex: number
  steps: string[]
  file: string
  absFile: string
  image: string
  notes?: string
  elements: ElementInfo[]
  scenes: SceneInfo[]
  issues: Issue[]
  console: { type: string; text: string }[]
  timing: { readyMs: number }
}

// ---- registry listing served by /__lab/api/decks ----

export interface SlideListing {
  id: string
  title: string
  file: string
  absFile: string
  notes?: string
  steps: string[]
  poster: number
  pdf: PdfPages
  hidden?: boolean
  error?: string // see Slide.error
}
export interface DeckListing {
  id: string
  title: string
  file?: string // deck.ts
  error?: string // see Deck.error
  hidden: boolean
  /** `first`: slides whose pages open the PDF, whatever their place in the talk (a names page that must be page 1). */
  pdf?: { maxMB?: number; fileName?: string; first?: string[] }
  root: string // deck root folder name
  rootPath: string
  slides: SlideListing[]
}
