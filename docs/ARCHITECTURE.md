# Architecture and contracts

Stack: Vite, React 19, TypeScript (strict), React Three Fiber, GSAP, KaTeX. Node >= 22.18 (runs the `lab` CLI's TypeScript directly).

## 1. The one idea

> A slide is a deterministic function of **(step, time)**.

Presenting *plays* that function. Inspect, PDF export and video *seek* it. Everything below follows from this.

## 2. Layout

```
decks/<deck>/
  deck.ts               defineDeck({...}); slide order is the file-name order
  theme.css             token values for this deck
  slides/NNN-name.tsx   one slide per file; id = file name without NNN- and .tsx
  components/           components only this deck uses
  assets/               images, models, video
  comments/<id>.json    one file per design comment (merge-safe)
src/core/               clock, steps, registry, probe, types. No visuals here.
src/components/         shared components
src/effects/            visual effects
src/three/              3D
src/shell/              stage, routes, overview, presenter, annotate UI
lab/                    CLI, dev-server plugin, browser driver, inspect, export (Node only)
.lab/                   generated output, git-ignored
```

### Decks outside this repo

`decks/` holds samples only. Real decks live in their own repo, so private content never enters SlideLab's history.
Extra deck folders come from `slidelab.local.json` (git-ignored) or the `SLIDELAB_DECKS` variable:

```json
{ "deckRoots": ["../my-decks"] }
```

Every deck, built-in or external, imports the framework as `slidelab`, so a deck can move between roots unchanged.
`npx lab build <deck>` makes a static site holding only that deck.

### Names, IDs and other private data

Put them in `<name>.private.json` in the deck's folder, add `*.private.json` to the deck repo's `.gitignore`, and read the file with
`import.meta.glob('../team.private.json', { eager: true, import: 'default' })`, which also works when the file is missing. The dev server, inspect,
export and video show the content. `lab present` does too (its copy stays on the laptop). `lab build` and `lab site` put `null` in its place, and
`lab review` leaves out every slide whose own file names a `.private.json`. Ignore `comments/` as well: a comment quotes the text it points at.

A page that must open the PDF, whatever its place in the talk: `pdf: { first: ['names'] }` in `deck.ts`.

### Slide numbers

Number slides in tens (010, 020) so that one can be inserted without renaming others.

## 3. Deck and slide

```ts
defineDeck({ title: string; lang?: string; hidden?: boolean; defaults?: { poster?: number }; pdf?: { maxMB?: number; fileName?: string; first?: string[] } })

export default defineSlide({
  title: string,
  steps?: StepDef[],          // default: one step, id "main"
  notes?: string,             // speaker notes for the whole slide
  poster?: number,            // ms of ambient time shown in stills, default 2000
  pdf?: 'last' | 'all' | string[] | false,  // which steps become PDF pages, default 'last'
  component: () => JSX.Element,
})
type StepDef = string | { id: string; notes?: string }
```

Step ids are names (`assembled`, `exploded`), never numbers: comments and PDF settings refer to them.

## 4. Clock (`src/core/clock.ts`)

One clock drives everything.

- `live`: advances with real time. `manual`: advances only through `clock.seek(ms)` / `clock.advance(ms)`.
- GSAP: its own ticker is detached and `gsap.updateRoot(clock.seconds)` is called by the clock.
- React Three Fiber: canvases use `frameloop="never"`; the clock calls `advance`.
- CSS/WAAPI animations: in manual mode the clock pauses `document.getAnimations()` and sets `currentTime`.
- `<video>`: in manual mode it is paused and `currentTime` set.
- `hidden: true` on a slide keeps it out of the talk: arrow keys, slide numbers, PDF and video skip it. It is reached by its address or a link, and the arrow keys then walk through the hidden slides only. For backup slides and drafts.
- `useClock()` gives ambient time; `random(seed)` is the only randomness allowed.

**Settling** step K of a slide: mount the slide at step K from a fixed time origin, jump past all finite
transitions, then place ambient time at `poster`. The same (slide, step) must give the same pixels every time.

## 5. Steps (`src/core/steps.ts`)

```ts
useStep(): { index: number; id: string; is(id): boolean; reached(id): boolean; direction: 1 | -1 }
useStepValue<T>(map: Record<stepId, T>, opts?: { duration?: number; ease?: string; delay?: number }): MotionRef<T>
<Reveal at="stepId" until?="stepId" from?={...}>   // shows content from a step on
```

`MotionRef<T>` is `{ current, subscribe(fn) }`. `useMotion(ref)` returns the value and re-renders when it changes. Values can be numbers, number
arrays, records of numbers (all tweened), or strings and booleans (switched when the move ends).

A step missing from a `useStepValue` map inherits the previous step's value. Going backwards works the same as forwards.

## 6. URLs

| URL | What |
|---|---|
| `/` | deck list |
| `/#/<deck>` | overview grid |
| `/#/<deck>/<slide>/<step>` | present |
| `?mode=still` added before `#` | manual clock, settled, no UI. Used by inspect and export |

## 7. Browser API: `window.__lab`

```ts
ready(): Promise<void>            // fonts, images, models, KaTeX loaded; step settled; frames drawn
goto(slide, step?): Promise<void> // resolves when settled (still mode) or started (live)
seek(ms): Promise<void>           // manual clock only; resolves when the frame is drawn
state(): { deck, slide, step, stepIndex, time, mode, pending: string[] }
probe(): SlideProbe               // everything inspect needs from the DOM
```

Async assets register through `trackAsset(name, promise)`. `ready()` waits for them, and names what it is still waiting for on timeout.

## 8. Source tags

In dev, a Vite transform adds `labsrc="path:line:col"` to **every** JSX element. On DOM elements it is an attribute.
On components it is a prop that nobody needs to read: the probe finds it by walking React fibers. So any pixel can be traced to
(a) the line that draws it and (b) the chain of component uses that led there. Not in production builds.

## 9. Inspect

`npx lab inspect <slide>[@step] [--all-steps] [--deck d] [--json]` or `GET /__lab/api/inspect?deck=&slide=&step=`.
Without `@step` it shows the last step. Exit code 1 when there is any `error`.
Writes `.lab/inspect/<deck>/<slide>@<step>.png` and `.json`, and prints a short summary.

```ts
interface SlideReport {
  deck: string; slide: string; step: string; stepIndex: number; steps: string[]
  file: string; absFile: string; image: string; notes?: string
  elements: ElementInfo[]    // visible, meaningful elements, in paint order
  scenes: SceneInfo[]        // 3D: camera, parts with state and on-screen box
  issues: Issue[]
  console: { type: string; text: string }[]
  timing: { readyMs: number }
}
interface ElementInfo {
  ref: string                // short stable handle, e.g. "e12"
  kind: 'text' | 'image' | 'shape' | 'canvas' | 'svg' | 'math' | 'video' | 'link'
  text?: string
  box: { x: number; y: number; w: number; h: number }   // in 1920x1080 stage pixels
  font?: { family: string; size: number; weight: number; lineHeight: number }
  color?: string; contrast?: number
  src: string                // "decks/ev/slides/010-title.tsx:14:7"
  via: string[]              // component chain, outermost first: ["KeyFigure@decks/.../010.tsx:22:5"]
}
interface Issue { level: 'error' | 'warn' | 'info'; rule: string; message: string; refs: string[]; fix?: string }
```

Rules: `off-stage`, `text-clipped`, `text-overlap`, `contrast` (measured against the real pixels behind the text),
`font-too-small` (< 24 px), `outside-safe-area` (64 px), `missing-alt`, `asset-failed`, `console-error`, `step-no-change`, `not-deterministic`.
An element opts out of one rule with `data-lab-allow="text-overlap"`; the report lists opt-outs as `info`.

## 10. PDF export

`npx lab export <deck> [--slides a,b] [--max-mb 10]` gives `exports/<deck>.pdf`.

Per page, two layers:

1. **Picture**: the settled slide at 2x with live text hidden, as JPEG. Any CSS, shader or 3D survives because it is a picture.
2. **Text**: real text from Chromium's PDF printer. Sharp at any zoom, selectable, links work.

Then export **checks itself**: each page is rasterised with `pdftoppm` and compared with the slide's screenshot. If a page differs
too much (text under an overlay, blend modes, gradient text), that page falls back to a full picture with the text *beneath* it,
so it stays selectable. JPEG quality is stepped down until the file fits `maxMB`.
`exports/<deck>.report.json` lists each page's mode, difference score and bytes. `data-pdf="picture"` bakes one element's text into the picture.

A PDF is not exported until its report says every page passed.

## 11. Comments

One JSON file per comment in `decks/<deck>/comments/`: id, author, createdAt, status (`open` | `done` | `wontfix`), slide, step, text, target
(`src`, `via`, `box`, `text`, or a 3D part), reply, screenshot crop. `npx lab comments`, `npx lab comments done <id> "what I did"`.

## 12. CLI

`npx lab help` lists every command. A running dev server of the same folder is reused; otherwise a temporary one is started and stopped.
`--gpu off` renders 3D in software, for computers without a usable GPU.

## 13. Demo website

`npm run site` (same as `node lab/cli.ts site [--decks a,b] [--out dir]`) makes one static folder, default `dist/site`:

```
index.html, site.css, site.js, img/, fonts/    the landing page (source: site/)
demo/                                          the decks, built like `lab build`
exports/<deck>.pdf                             only for built decks that have one in exports/
```

Default decks: `showcase` when it exists, `demo-components`, `demo-effects`. Every address is relative, so the folder works from any sub-path.
The landing page and `demo/index.html` carry `<meta name="robots" content="noindex">` (the site is unlisted). Fonts are copied from the installed `@fontsource` packages (`FONT_FILES` in `lab/site.ts`).

- **Live deck**: `HERO` in `lab/site.ts` names the deck and slide that run in an iframe in the page. Change it there and replace `site/img/hero.webp` (the picture shown until the deck is started). One iframe at a time; computers with a mouse start it by themselves, touch screens show a start button.
- **Stepping from outside**: a deck in a frame accepts `{ type: 'slidelab:step', dir: 1 | -1 }` from its parent and posts `{ type: 'slidelab:state', deck, slide, step, at, of }` to it after every change (`src/shell/embed.ts`). Nothing else can be asked of it. Tap or click on the slide still steps forward.
- **Pictures** in `site/img/` are real `lab inspect` pictures, resized to 1280 px wide (WebP). Redo them when the slides they show change.
- **Check**: `npm run test:site` builds the site, serves it from `/abc/` and drives it with a phone, tablet and desktop browser: no failed request or console error, the deck opens and steps, no sideways scrolling. `SITE_SHOTS=<dir>` also saves screenshots. Path and deck logic: `tests/unit/site.test.ts`, `tests/unit/embed.test.ts`.

## 14. Motion

`src/core/motion.ts` decides between full and reduced motion for transitions, effects, components and 3D. No other file asks the
`prefers-reduced-motion` media query. Full motion is the default while presenting, also when the system asks for less: many laptops have
system animations switched off to save power, and the same deck would then move differently on each of them. The `m` key or
`?motion=reduced` asks for less, `?motion=system` follows the system. When the system asks for less, the overview page says so and offers the switch.

Reduced means a short fade in place. It never means the same move played faster.
