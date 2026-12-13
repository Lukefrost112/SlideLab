# Effects and transitions

All of it is imported from `slidelab`. Every effect is a function of (step, lab clock): it settles, seeks, reverses and can be
interrupted. Demo deck with every feature: `decks/demo-effects/` (`npx lab inspect demo-effects/<slide> --all-steps`).

Common props: `at="stepId"` (play from that step on; leave out to play when the slide appears), `until="stepId"` (hide again),
`duration`, `delay` (seconds). A wrong prop value throws an error naming the allowed values. Reduced motion turns moves into 150 ms fades: ask `prefersReducedMotion()` from `src/core/motion.ts`, never the media query itself (section 14 of ARCHITECTURE.md says why).
A slide that arrives with a transition delays its intro animations until it has mostly arrived.

## Slide transitions

```ts
export default defineSlide({ title: 'Results', transition: 'iris', component })   // the way INTO this slide
defineDeck({ title: 'Talk', defaults: { transition: 'fade' } })                    // deck default
```

`none` (default), `fade`, `push`, `cover`, `wipe`, `iris`, `zoom-through`, `dissolve`, `morph`, `shader:halftone`, `shader:blinds`, and the vertical and depth ones `rise`, `drop`, `lift`, `dive`, `tower`, `fold`, `pixels`, `ink`, `push:up`, `push:down`, `cover:up`, `cover:down`, `wipe:up`, `wipe:down` (see `docs/showpieces.md`).
Without a `transition`, two slides that share a `<Morph id>` morph; otherwise there is no transition (`morph` with nothing shared falls back to `fade`).
The later slide of a pair decides, and going back plays it in reverse. 0.5 to 0.9 s on the lab clock.
Pressing next again, or back, half way continues from where the pictures are: no jump, no leftover slide.
Use `iris`/`wipe` sparingly (one or two per deck); `push` for sequences; `none` between slides of the same kind.
`shader:*` are procedural masks (a DOM slide cannot be a GL texture), not fragment shaders.
Still mode, inspect and export mount only the target slide. `[data-lab-slide]` is always the target.
To make frame strips: `?mode=still&transitions`, change the URL hash, call `__lab.seek(ms)`. `node tests/effects.e2e.ts` checks that interrupted transitions end in the still picture.

## Morph

For things that stay "the same thing" while moving: title to heading, card to panel, a row of chips to a column.

```tsx
<Morph id="card" style={{ position: 'absolute', left: 96, top: 250, width: 420, height: 300, borderRadius: 36, background: 'var(--color-accent)' }}>Fade</Morph>
```

Give an element the same `id` on the next step or on the next slide (or change its own position, size, colour or radius between
steps): the new one starts at the old place, size, colour and corner radius and moves in. Measured in layout pixels (stage scale does not matter).
If the aspect ratios differ much, the contents cross-fade instead of stretching.

| Prop | |
|---|---|
| `id` | required |
| `as` | tag, default `div`. Morph renders the element itself, so there is no wrapper |
| `duration`, `ease` | default 0.7 s, `power3.inOut` (cross-slide morphs follow the slide transition) |

Do not put `transform` on a Morph. Keep the same id once per slide. PDF: just the final picture.

## Text

`SplitText`: real text, cut into spans, one `aria-label`. `by`: `words` (default), `chars`, `lines`. `effect`: `rise` (masked), `fade`, `blur`, `scramble`, `weight`
(steps through the static font weights up to `weight`, default 800). `stagger`, `duration`, `delay`, `as`, `style`. Children must be a string.

```tsx
<SplitText as="h1" at="intro" by="words" effect="rise">Motion that explains.</SplitText>
```

Not for long paragraphs (use `by="lines"` or no effect). PDF: plain selectable text.

`CountUp`: `<CountUp to={1280} separator="," suffix=" fps" at="stats" />`. `from`, `decimals`, `prefix`. Tabular figures.

`Highlight`: marker or underline drawn behind words, inline. `<Highlight at="mark">the point</Highlight>`; `kind="underline"`, `color`.
Choose a colour the text still reads on (contrast is checked against it). PDF: the marker shows.

## Layout

`Stagger`: direct children arrive one after another, untouched at the end. `effect`: `rise`, `fade`, `scale`, `slide`, `clip`. `from`: `start|end|center|edges`. `stagger`, `distance`.
Style children with classes, not inline `opacity`/`transform` (they are cleared once settled).

`Draw`: an `<svg>`; every stroked shape inside draws on in order. `<Draw viewBox="0 0 100 50" fill="none" stroke="var(--color-accent)" strokeWidth={4} at="plot"><path d="..." /></Draw>`; `order="together"`.

`Mask`: reveal through a shape. `shape`: `wipe` (+ `from`), `circle` (+ `origin=[x%, y%]`), `polygon` (`points`, `fromPoints`, same count). `<Mask shape="circle" at="photo"><img .../></Mask>`.

## Surfaces (WebGL)

One shared WebGL 2 context draws every surface onto its own canvas, at layout size times stage scale times device pixel ratio. The context is freed with
the last surface. Surfaces fill their parent: put them first in a positioned container. `seed` fixes the pattern, `scale` (0.25 to 1) lowers resolution for heavy ones.
Without WebGL 2 they draw nothing. In overview thumbnails they are a plain tile. PDF: the picture layer.

`MeshGradient` (`colors` up to 5, `speed`, `warp`, `grain`), `Grain` (`amount`, `size`, `animated`), `Contours` (`lines`, `zoom`, `color`, `majorColor`, `background`),
`HeatHaze` (`color`, `intensity`, `from`).

`ShaderFill`: your own fragment shader. Define `vec4 shade(vec2 uv, vec2 px)` (straight RGBA). Given: `uTime` (s), `uRes`, `uSeed`, theme colours `uBg uSurface uFg uMuted uAccent uAccent2`,
`hash12 hash22 noise fbm rot mixLin`. Extra uniforms come from `uniforms` and are declared for you; step values work:

```tsx
const amount = useStepValue({ a: 0, b: 1 })
<ShaderFill uniforms={{ uAmount: amount, uTint: 'var(--color-accent)' }} shader={`
  vec4 shade(vec2 uv, vec2 px) { return vec4(mixLin(uBg, uTint, uv.x * uAmount), 1.0); }`} />
```

`Particles`: dots that gather into shapes and fly to the next on the step. `shapes={{ intro: 'scatter', title: { text: 'Hello', size: 400 }, mark: { path: 'M..', viewBox: [0,0,100,100] }, end: 'ring' }}` (list in step order).
Also `grid`, `wave`. `count` (9000), `size`, `colors`, `duration`, `spread`. Positions are seeded; an interrupted flight continues from where the dots are.

`ImageFx`: `<ImageFx src={a} to={b} effect="displace" at="swap" />`. `effect`: `reveal`, `ripple` and `displace` (need `to`), `duotone` (`colors`), `haze`. Images are decoded before the slide counts as ready.

## Budget

Measured live at 1920x1080 (presenting, not still) on an RTX 4070 Laptop GPU (WSL, D3D12): 60 fps locked, worst frame 17 ms, for the title slide
(MeshGradient + Grain), the surfaces slide (5 surfaces), 16 000 Particles and three ImageFx. Main-thread cost is under 1 ms a frame.
In SwiftShader (no GPU) a full-screen MeshGradient runs at about 9 fps and 5 surfaces at about 15 fps; lower `scale` there. Mid-range integrated GPUs were not measured.
