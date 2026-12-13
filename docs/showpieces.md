# Showpieces

The moments people remember. Each one means something on a slide, is a function of (step, lab clock), settles into a still that makes sense on paper, can be
interrupted and reversed, and gets a short fade under reduced motion. The pointer may play, only live, and everything returns to rest by itself: nothing is listened to
in inspect, export or video, a click still steps the deck, a touch drag never steps it by itself. Demo deck: `decks/demo-showpieces/` (`npx lab inspect demo-showpieces/<slide> --all-steps`).

## Particles (version 2)

Up to 100 000 dots on the GPU, with depth, size and light. They gather into text, a drawn shape, a picture, a 3D model or a chart, and fly to the next shape on the step.
Use for: a word that turns into the thing it names; a number of things that become a chart. Not for: body text, or a picture that must stay exact (dots are a look, not data).

```tsx
import { Particles, sampleObject3D } from 'slidelab'
const cell = sampleObject3D(myThreeGroup, 100000)          // evenly spaced, seeded, with normals and material colours
<Particles
  count={100000}
  shapes={{
    dust: 'scatter',
    word: { text: 'CELL', size: 520 },
    cell: { ...cell, paint: 'model', height: 700, label: 'A battery cell' },
    end:  { text: 'Heat\nshortens\nlife.', size: 260, sharp: true },
  }}
/>
```

| Prop | |
|---|---|
| `shapes` | by step id, in step order; a step without an entry keeps the shape before |
| `count` | dots, 100..100 000. Default 24 000. About 5 000 are drawn without a GPU |
| `size`, `colors`, `duration` (2 s), `spread` (0..2), `depth` (0..2), `seed` | look and motion. `colors`: mostly the first |
| `play` | pointer pushes dots aside while presenting. Default true |

Shapes: `'scatter'` (a soft cloud of dust), `'grid'`, `'ring'`, `'wave'`, `'sphere'`; `{ text, size, weight, family, lineHeight, at: [x, y], align, color, sharp }` (several lines with `\n`);
`{ path, viewBox, stroke, height }`; `{ image: url | canvas, width, gamma, invert, at }` (dots take the picture's colours, bright parts get more); `{ points, normals?, colors?, paint: 'theme' | 'model', height, width, pitch, yaw, sway, turn, at }`
for a model; `{ chart: 'bars' | 'line', values, labels, size, at }`. `label` on any non-text shape is what a screen reader hears.

**Sharp text.** `sharp: true` on a text shape: near the end of the move the dots hand over to the real text (selectable, in the PDF). Every text shape is also real text in the DOM
(hidden while it is dots), so the word exists for screen readers and the PDF text layer. For a model, `sampleObject3D` takes any three.js object and needs no import of three.

Models turn with a gentle sway (`sway`, rad) or a steady `turn` (rad/s) about the vertical axis, on the lab clock. Back faces are not drawn, so a closed model looks solid.
`sampleTriangles({ pos }, n, seed)` does the same from raw triangles. Same seed, same dots; the first N dots of a longer run are themselves an even sample.

**Pointer.** Dots near the pointer are pushed aside and toward the viewer and light up; they return in about 1.5 s. Touch works the same way (a drag). Playing never steps the deck.

**Moving.** Dots leave in a wave (left to right going forward, right to left going back) in a spiral, with depth, and land softly. An interrupted flight continues from where the dots are.
Reduced motion: the new shape fades in place.

Still and PDF: the settled shape of the step. A `sharp` last step is real text in the PDF.
Speed: 100 000 dots at 1920x1080 run at 60 fps on a discrete GPU. Without one, 5 000 dots at half resolution.

## Melt

Text goes from solid to liquid and back by a step value. The top lets go first, in ragged streaks that stretch into drips and fall into a puddle that rises and settles; the heat runs along the front.
Use for: phase change, anything that loses its shape. Not for: body text (it is a display word), or long phrases (the puddle gets wide).

```tsx
<Melt text="ICE" size={560} at={[0.5, 0.4]} values={{ solid: 0, melting: 0.5, liquid: 1 }} />
```

| Prop | |
|---|---|
| `text` | one or several words (`\n` for lines) |
| `values` | melt amount by step id, 0 solid to 1 settled puddle; a step you leave out keeps the one before. Going back freezes again |
| `size`, `weight`, `family`, `lineHeight`, `at` | the word, as in Particles text. Default `size` 420, `at` [0.5, 0.36] |
| `floor` | where the puddle sits, share of the height. Default 0.88 |
| `duration` | seconds a full melt takes. Default 4.5 |
| `blobs`, `drop` | number (6000, about 1500 without a GPU) and size of the drops. More blobs: smoother |
| `colors` | `{ solid, liquid, heat }` as CSS colours. Default fg, accent 2, accent |
| `play` | the pointer makes ripples in the puddle while presenting. Default true |

How: the solid word and the puddle are a density field, the pieces that have let go are soft blobs added to it, and the surface is where the field crosses a threshold, so blobs that come close join (surface tension).
Everything is a function of the melt amount and the clock: nothing is simulated, so it seeks, reverses and can be interrupted. The puddle keeps the volume of what has landed (flattened by `keep`, 0.8).
The word exists as real text (transparent) for screen readers and the PDF text layer; at amount 0 the picture is the crisp word. Reduced motion: the amount jumps and the picture fades in place.
PDF: the picture of the step; put the solid step last if the word must be readable on paper.

## Vertical and depth transitions

Most transitions move sideways. These move up, down and into the depth. Set them like any other: `transition: 'rise'` on the slide you arrive at.

| Name | What happens (going forward; back plays it in reverse) |
|---|---|
| `rise` | the next slide comes up from below, leaning back as it rises; the old one sinks away into the depth and darkens |
| `drop` | the next slide falls in from above and lands on the old one, which is pressed back |
| `lift` | the old slide is peeled off like a sheet: it swings up towards the viewer around its bottom edge and leaves through the top; the new one is waiting underneath |
| `dive` | the camera plunges into the old slide towards its lower edge and comes out in the next, which rises from beneath |
| `tower` | slides stacked one above the other in a vertical shaft; the camera backs off, travels down and comes in again |
| `push:up` `push:down` `cover:up` `cover:down` `wipe:up` `wipe:down` | the existing push, cover and wipe along the vertical axis: `up` is the new slide arriving from below |

Use them for a story that goes up or down (levels, depth, scale: `tower` for floors, `dive` to go inside, `rise` to come out). One or two per deck: they are strong.
Interrupting and going back work as for every transition (they are functions of one number). Reduced motion: a short fade. Still, inspect and PDF: only the arrived slide.
Demo: `decks/demo-showpieces/slides/200-level-*.tsx` (a chain of five levels from vehicle down to material and back up).

Text and layout in the same direction: `<SplitText effect="drop">` lets each word fall in through a mask from above (the opposite of `rise`);
`<Stagger effect="drop">` lets children fall from above, `<Stagger effect="deep">` brings them forward out of the depth.

Small edits outside `src/effects/show/`: `src/core/types.ts` and `src/core/define.ts` (the new names), `src/shell/SlideSwitcher.tsx` (a layer may set its own paint order: one line, needed by `lift`), `transitions.ts`, `SplitText.tsx`, `Stagger.tsx`.

## Parallax (real depth)

`<Parallax camera={{ step: { x, y, z, rx, ry } }}>` holds flat `<ParallaxLayer z={...}>` layers in a real 3D scene (CSS perspective, so text stays text and prints).
`z` is the distance behind the slide plane in px; a layer keeps its designed size wherever it is, so you lay out the slide as usual and then pull layers apart.
`z`, `x`, `y` and `opacity` of a layer can be a number or a record by step id (they move with the lab clock, interruptible).
The camera by step: `x`,`y` sideways and up, `z` dolly towards the scene, `rx`,`ry` tilt in degrees. Near layers move more than far ones: that is the depth.
`pivot` (px behind the plane) is the point the camera turns around; `perspective` is the eye distance (default 2200, smaller is stronger).
`drift` (px) is a slow ambient sway on the lab clock so a still moment is never dead; `play` (degrees, default 3) lets the pointer or a finger tilt the camera while presenting.
The tilt eases back to rest when the pointer stops for 2.5 s or leaves, never steps the deck and is not present in inspect, export or video (manual clock).
Reduced motion: camera moves become 0.15 s, no drift.
Demo: `decks/demo-showpieces/slides/120-parallax.tsx` (a cell, five layers: stack, apart, fly in, together). Measured on the RTX 4070 laptop GPU at 1080p: 60 fps.
Weak spot: layers are DOM, so a very large number of layers (over about 30) or large blurs would be slow on a weak laptop; keep it to a handful.

## Effects tied to a 3D model

All of these take the model the same way Particles does: `{ points, normals, colors }` from `sampleObject3D(object3d)` (a three.js object, read structurally, `src/three` is not touched) or any Float32Array of x y z.

- **Title becomes the model**: the `Particles` shapes `{ text }` then `{ ...model }` (see the first demo slide): the same dots fly from the letters onto the surface of the model, with light and depth.
- **Light running along the model**: `pulse: { axis: 'x' | 'y' | 'z' | 'radial', speed, width, strength, color }` on a model shape. A bright front sweeps along the model (or outwards from its middle) and
  the dots under it light up and swell; a long tail follows it. The position along the axis is in the model's own frame, so it keeps its place as the model turns. Time comes from the lab clock; a still
  shows the front where the clock is. Good for current through cells (`x`), heat spreading (`radial`), data along a train (`x`).
- **Text passing behind and in front of the model**: `<ModelStage {...particlesProps}>{any element}</ModelStage>`. Two copies of the same cloud are drawn, the dots nearer than the plane (`plane`, depth in px, default 0) above
  the children and the rest below them. As the model sways, its parts pass in front of and behind the text. The text is real DOM text (it prints, it reads, it can be anything: a picture, a chart).
  Cost: twice the vertex work. Measured: 100 000 dots in two copies at 1080p, 60 fps on the RTX 4070 laptop GPU. Weak spot: the plane is a single depth, not a surface; and the pointer pushes only the front copy.
- Demo: `decks/demo-showpieces/slides/130-model-light.tsx` (a word, a car with the word behind it, light spreading from its middle, a pack with a light running through its cells).

## The numbered gallery

The first slides of `decks/demo-showpieces` (`010-gallery.tsx` to `040-gallery-4.tsx`) are a menu: six large live tiles per slide, each with a number and a caption in plain words ("A word melts").
Say a number to pick one; click or tap a tile to open that effect's own slide (for transitions, the slide before the move: open it and press next).
Each tile loops its effect on its own from the lab clock. In stills (inspect, export, video) and under reduced motion it holds the most telling moment of the effect instead.
Without a GPU only the tile under the pointer (or focused, or touched) plays, so a weak laptop stays light; on a GPU all six play (measured 60 fps at 1080p with six tiles on the RTX 4070 laptop GPU).
Tiles are links (`<a href="#/...">`): they work with the keyboard (tab, enter) and by touch, and a click on one never steps the deck.

The numbers (each slide carries its number in the top corner):
1 dots turn into a thing, 2 a word melts, 3 layers pull apart (depth), 4 light runs through a model, 5 dive, 6 rise, 7 tower, 8 lift, 9 drop (transitions: open the slide and press next), 10 spotlight, 11 beam, 12 stack of cards,
13 type that moves, 14 parts fly together, 15 curtains, 16 fly through a letter, 17 flow round a cylinder, 18 old tape (retro looks), 19 glass lens, 20 page turn, 21 squares, 22 ink (20 to 22 are transitions: open the slide and press next).

Building blocks, reusable for any gallery:

- `<StepLoop steps={[...]} hold={[...]} still="id" offset={s} playing>`: runs any step-driven effect (Particles, Melt, Parallax, Stagger, SplitText, ...) by itself, round and round, by giving its children a private step list moved by the lab clock.
  In a still it holds `still`. Exported from the library; `loopIndex(holds, t)` is the pure part and is unit tested.
- Deck components `Tile`, `Grid` (the layout and the link), `TransitionTile` (a small stage that plays the real `layerStyle` of a transition), `MiniLayers` (a depth picture). New effects get a tile by adding one `<Tile>`.

## Spotlight

`<Spotlight targets={{ step: { x, y, r | w, h, dim } }}>children</Spotlight>`: the children are lit by a soft light that moves from step to step (centre in slide px, circle `r` or ellipse `w`/`h`, `dim` how dark the rest is, 0 is lights on); the rest of the slide goes dark.
The darkness is a layer over the content (it never changes the content), so text stays real. Live, the pointer or a finger carries the light and it drifts back to the step's target 2 s after the pointer rests; never in inspect, export or video.
Demo `140-spotlight.tsx` (four causes of ageing; the light visits each, then the lights come on).

## Beam

`<Beam paths={[...]} flow={{ step: { amount, speed } }} />`: pulses of light running along lines (energy, data, heat). `amount` is the number of pulses per line (0 is off), `speed` laps per second, both by step; position comes from the lab clock.
`selector=".sl-edge"` runs along the existing path elements found in the parent (for example the edges of a `Diagram`) without changing them, following their own position and scale.
Weak spot: the filled bands of a `Sankey` are shapes, not lines; use `paths` with your own centre lines there. Demo `150-beam.tsx` (charge, drive, hot).

## Stack3D

`<Stack3D front={{ step: index }} layout="stack|ring">cards</Stack3D>`: any elements as cards in a deep 3D stack (the others fall back, fanned up and to the side) or on a ring. A step brings card `index` to the front; the one before swings up and out.
Fractional values place the stack between two cards. Cards are real elements. Demo `160-stack3d.tsx` (five cell chemistries). Pure pose functions `stackPose` and `ringPose` are unit tested.

## Kinetic type: WaveType, RollNumber, StackType, Ticker

- `<WaveType text amount={{ step: 0..1 }} amplitude speed phase />`: letters ride a travelling sine (in em, on the lab clock); `amount` by step calms or stirs it. Reduced motion: still.
- `<RollNumber value={{ step: n }} digits decimals />`: an odometer. Each digit is a reel; the units reel turns smoothly and each other reel waits on its digit until the one below rolls over.
  Only the digits that can be seen exist as text, so a still and a PDF read as the plain number.
- `<StackType lines={[...]} width at />`: a poster of lines, each sized to exactly `width`, arriving one after another from below out of a mask.
- `<Ticker items speed={{ step: laps/s }} />`: a band of text that scrolls round and round (position is the integral of the speed on the lab clock; a still has one copy of the text).
Maths in `kinetic.ts` (`waveOffset`, `reelOffsets`, `tickerOffset`, `fitSize`) is unit tested. Demo `170-kinetic.tsx`.

## Assemble and Curtain

- `<Assemble assembled={{ step: 0|1 }} spread stagger seed>children</Assemble>`: an exploded view that comes together. Each child starts scattered in space (seeded: always the same), turned and blurred, and flies to its place, one after another; going back scatters it again.
  Children keep their own layout and stay real elements. Demo `180-assemble.tsx` (the five parts of a cell).
- `<Curtain open={{ step: 0..1 }} kind="sides|rise">content</Curtain>`: two curtains (or one that lifts) with drawn folds part to show the content and close again. Demo `190-curtain.tsx`.

## FlowField

`<FlowField flow="cylinder" | { step: name } count speed trail width ramp solids />`: thousands of short bright streaks that follow a flow. It explains, so each flow is a closed formula (`src/effects/show/flow.ts`), steady and incompressible, in flow units (the box is 2 high, x to the right):

| flow | what it is |
|---|---|
| `cylinder` | Potential flow past a circle of radius 0.3, with a small circulation: u = U(1 - a^2 (x^2 - y^2) / r^4), v = -U a^2 2xy / r^4. The streaks bunch and speed up over the top, nearly stop at the front. |
| `channel` | A parabolic profile in a duct that narrows in the middle. From a stream function psi = Q (3e - e^3) / 4 with e = y / h(x), so the flow speeds up where h gets small. Walls drawn. |
| `jet` | A planar jet from the left (Bickley), psi = x^(1/3) tanh(y / x^(2/3)), widening and drawing in air from the sides. |
| `plume` | Warm air rising (the jet turned upright, spreading faster). |
| `vortices` | Two counter-rotating Lamb-Oseen vortices side by side, with a weak drift. |

How it works: streamlines are traced once (second order Runge-Kutta, with the time each point takes). Every streak is then a pure function of the lab clock: its place on its line at time `t`, with a short tail drawn behind it, brightest in the middle of its trip so the jump back to the start is never seen. Colour is by local speed along `ramp` (slow to fast). Giving `flow` as a record by step id fades one flow out as the next fades in. Without a GPU the streak count halves and the canvas renders at half size. Reduced motion holds the streaks still.
Own flows: not in this first version (the formulas are the point); add a name and a function to `flow.ts`.

## TypeWindow

`<TypeWindow text="CELL" size through={{ outside: 0, inside: 1 }}>scene</TypeWindow>`: giant letters are a window onto the scene given as children (any elements: a picture, a gradient, a 3D canvas). The scene is cut by a mask made from the real font; the step flies the camera through the thickest stroke of the letters (found with a distance transform, `windowMath.ts`) until the scene fills the screen. The scene itself is counter-scaled so it never grows, only the window does.
For slide changes use the existing `zoom-through` transition; `TypeWindow` is the in-slide version. The text stays real and selectable (a transparent copy above the mask) and is in the PDF. Demo: `175-type-window.tsx`.

## Retro

`<Retro kind="crt|vhs|duotone|print" amount={{ step: 0..1 }} duo={[dark, light]}>content</Retro>`: the content seen through an old screen (`crt`: scanlines, vignette, a touch of colour fringe), a tape (`vhs`: red and blue pulled apart with a wobble, a bright tracking band creeping down, from the lab clock), two colours (`duotone`: luminance mapped from `duo[0]` to `duo[1]`, default the theme's background and accent) or a halftone print (`print`: the same with a dot screen). It is SVG filters and overlays on top of the real content, so the words stay real text (and sharp in the PDF); `amount` fades the look in and out by step. Looks can be nested (the demo steps through all four). Demo `177-retro.tsx`.

## Lens

`<Lens targets={{ step: { x, y, r, show } }}>content</Lens>`: a disc of liquid glass. What is behind the disc is bent as by a thick lens and magnified (an SVG displacement map as `backdrop-filter`, so the content is not copied and stays one set of real text), with a bright rim and a soft highlight. A step moves it (or hides it with `show: 0`); presenting live, a finger or the pointer carries it and it floats back to the step's place when the pointer rests. In a browser that cannot bend the backdrop it is plain frosted glass. Maths of the pull in `lensMath.ts`. Demo `178-lens.tsx`.

## Fold

Transition `fold`: the old slide turns like a page of a book, hinged on its left edge (perspective, shaded as it turns away, gone when edge-on), and the next one is already under it, a little smaller and dark, brightening as it is uncovered. It runs backwards when going back. Demo pair `260-fold-a.tsx` and `270-fold-b.tsx` (tile 20).

## Pointer and touch play

Parallax, Spotlight and Lens react to the pointer or a finger while presenting live (never in inspect, export or video: no listener exists on the manual clock), and return to the step's own picture when the pointer rests. They never step the deck by moving. A click still steps it.
On a touch screen a sideways swipe normally steps the deck; on these three it plays instead (the shell skips swipes that start on an element with `data-lab-play`, a one-line change in `src/shell/TouchNav.tsx`), and the on-screen buttons step. Particles and Melt are canvases, which the shell already leaves alone.

## Pixels and ink (transitions)

- `pixels`: the next slide comes in square by square (32 by 18) in a fixed shuffled order, the same on every machine; going back takes the squares away in reverse. A mask drawn as one SVG path, so it costs almost nothing. Demo `280-pixels-a.tsx` / `290-pixels-b.tsx` (tile 21).
- `ink`: the next slide spreads like ink in water from blots that run together: fractal noise cut at a level that falls with progress, drawn as a small (480 by 270) SVG picture scaled up, so the edge is soft and the cost stays low even on a weak machine. Demo `300-ink-a.tsx` / `310-ink-b.tsx` (tile 22).
- Not built: `liquid` (it needs a shader on the live frame; `ink` is the nearest thing that works with plain CSS and so also in the PDF and video paths).

## Measured (RTX 4070 laptop GPU over D3D12, 1920 by 1080, headless Chromium)

60 fps (worst frame 17 ms) on: Particles with 100k dots, Melt, Parallax, the model with light (two copies of 100k dots), the gallery with six live tiles, FlowField (2000 streaks), Lens, Retro, TypeWindow, kinetic type.
Without a GPU (SwiftShader): a key press shows the next step within 100 ms on every showpiece slide (41 to 101 ms until two frames are painted); frame rate there is 60 on the light ones and 26 to 31 on Melt and the gallery, which is why the gallery only lets the tile under the pointer play without a GPU.
