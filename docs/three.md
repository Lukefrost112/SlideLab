# 3D

A model here explains: named parts, named states, labels, a section, heat and flow. Everything is drawn by the lab clock, so the same step gives the same picture however you reached it.
Import everything from `slidelab`. The reference deck is `decks/demo-3d` (a battery pack built in code).

```tsx
<Scene frame={{ left: 0.3, right: 0.24 }}>
  <Rig rig={pack} object={() => buildBatteryPack()} state={{ assembled: 'assembled', exploded: 'exploded' }} />
  <PartLabel part="lid" at="exploded" side="right">Lid</PartLabel>
</Scene>
```

## Scene
Purpose: the canvas. Not for: a flat picture (use an image).

| Prop | Meaning |
|---|---|
| `frame` | `{ left, right, top, bottom }`: fractions of the stage kept free. The model is framed in what is left, so text and model never overlap. Labels may use the right strip, never the left. |
| `camera` | `{ position, fov }`, only for a scene without a `Rig`. |

In live use: drag turns the model, the wheel moves in and out, hover shows the part's name, Shift+click on a part keeps that part, ghosts the rest and moves in on it (Shift+click on it again or on nothing, `0`, or the next step lets it go; a plain click still steps the slide), `[` and `]` scrub the last move back and forth by 4 percent a key press (hold to run; `]` all the way ends exactly on the step), `0` returns to the step's shot. None of it exists in still mode or the PDF.

## Rig and defineRig
Purpose: a model with named parts and named states.

```ts
const pack = defineRig({
  parts: { lid: 'Lid', modules: { each: 'Module_*' } },        // friendly name -> node name(s); `each` also makes modules.1 ... modules.N
  cameras: { hero: { position: [1.2, 1.2, 1.9], target: [0, 0, 0], fov: 28 } },
  states: {
    assembled: { camera: { fit: 'all', from: 'hero' } },
    exploded:  { camera: { fit: 'all', from: 'hero' }, explode: { axis: 'y', gap: 0.1, stagger: 0.5 } },
    cut:       { cut: { normal: [0, 0, 1], at: 0, cap: 'solid' } },
    hot:       { focus: 'modules', heat: { field, range: [25, 55], ramp: 'thermal' } },
  },
})
```
A step maps to one state or a list that combines (later wins): `state={{ intro: 'assembled', inside: ['cut', 'hot'] }}`. Any state can follow any other; moving between them tweens every value and ends exactly on the target.

| State key | Effect |
|---|---|
| `camera` | A shot name, or `{ fit, from, yaw, pitch, margin, shift, box }`. `fit` is `'all'`, a part or a list; `box` is two corners to frame a region (close-up). The model is placed inside `Scene frame`. |
| `explode` | `{ axis, gap, stagger, radial, offsets, follow }`. Parts are stacked by their real size; side-by-side parts stay in one layer. `follow: { servicePlug: 'tray' }` moves a part with another. |
| `cut` | `{ normal, at, cap: 'solid' \| 'hatch' \| 'none' }`: section plane with caps (needs closed solids). Cap colour comes from the material. |
| `frame` | `{ left, right, top, bottom }` fractions of the stage this state leaves free for the model (text, labels, legend); merged over `<Scene frame>` and tweened with the camera. A state with no labels gives the model the whole area; the fit uses the region's own width and height. |
| `show` / `hide` / `ghost` / `focus` | Part names. `focus` keeps those parts (and their members) and ghosts the rest. |
| `heat` | `{ field, range, ramp }`: a number per part, or an axis gradient plus gaussian spots, as colour on the surface. |
| `params` | `{ melt: 0.6 }`: named numbers that tween with the state (a state that does not name one leaves it at 0). A material reads one with `paramUniform(globals, name)` from a `userData.rigShader(shader, globals)` hook (see the phase change layer). |
| `via` | How the camera gets INTO this state: `'lift'` (rises and settles, to go over something), `'dive'` (climbs and backs off, then drops onto the target), `'under'` (below the horizon, orbiting, looking up). Or `{ kind, amount, turn }`, degrees. Exact at both ends; the move takes 0.5 to 1.1 s longer. |
| `turn`, `move`, `scale`, `spin` | Per part. |

**Exploding is a rule of the resolver, not of the model.** Along the explode axis the order of neighbouring layers never changes and the gap between two neighbours never gets smaller than the smaller of its start and end value, at any progress, in both directions and after an interruption half way (`separate` in `rig/tween.ts`, tested on random stacks in `tests/unit/explode.test.ts`). The layer that travels farthest (the top) leaves first and comes home last. Layers that move up are lifted by the ones below them, layers that move down are pushed down by the ones above.

**The camera keeps the model clear of the text.** Between two states that both show the whole model, the move keeps the model's box (rest bounds with the layers spread out) inside what both states leave free, while the new text is visible (about 20 to 70 percent of the move): the camera pulls back and aside only as far as needed (`keepClear`). It does nothing for close-ups.

Part names are checked: an unknown part or state names the allowed ones in the error.
`Rig` props: `rig`, `src` (a GLB, decoders are local) or `object`, `state`, `lighting` (`studio`, `workshop`, `dark-rim`, `blueprint`), `floor`, `shadows`, `names` (hover text).
PDF look: the picture of the step, labels as real text.

## PartLabel
Real DOM text with a leader line to a part. Placed beside the outline of the model at its own height, hidden when its part is hidden. The leader ends on a spot of the part that is really visible (found by drawing the step off screen), so it never points at the lid for a part under it.

| Prop | Meaning |
|---|---|
| `part` | Part name. |
| `at`, `until` | Steps it shows in. |
| `side` | `'left'` or `'right'`; default: the side the part is on, balanced. |
| `point` | A preferred spot (model coordinates, at rest). Used when visible, else the middle of the part's visible area. |

## Dimension
A measurement on the model, as on an engineering drawing: a line with an arrowhead and a stroke at each end between two points, and the length written on it (real DOM text, in the PDF). The length is worked out from the two points, so the number cannot disagree with the model. It comes in with the camera like a label and goes first on leaving.

| Prop | Meaning |
|---|---|
| `from`, `to` | The two ends in the model's coordinates at rest (metres). |
| `part` | The part they belong to: the ends follow it when it moves (an exploded part takes its measurement along) and the measurement fades with it. Without it the ends are fixed in the model. |
| `children` | The words, if the default is not wanted. |
| `unit`, `digits` | `'mm'` (default), `'cm'` or `'m'`, and the digits after the point (0, 1, 2 by unit). `dimensionText(from, to, unit, digits)` is exported. |
| `at`, `until` | Steps it shows in. |

The line is drawn over the picture, so keep the ends clear of the model (the cell slides put the line 8 mm outside the case) and give the camera room: the framing does not know about measurements, so a fit with a margin of about 1.3 to 1.5 leaves space. A line shorter than its words puts the words beside it. Reference: the `whole` step of `020-cell`, `021-prismatic`, `022-pouch`.

## HeatLegend
A colour bar with numbers (DOM text). `range`, `ramp`, `unit`, `label`, `ticks`, `height`, `at`, `until`. The ticks are always round numbers inside the range (steps of 1, 2, 2.5, 5 or 10 times a power of ten; `ticks` is only how many you would like, default 5), placed at their true height on the bar, so a range of 25 to 60 reads 30, 40, 50, 60. `niceTicks(a, b, count)` is exported from `HeatLegend.tsx` if you need the same numbers elsewhere. Give it the same `range` and `ramp` as the state's `heat`. Two legends in one place: put each in a div in one grid cell, a hidden one still takes room.

## FlowPath
Particles and a ribbon along a route, coloured by a value along it. Position is a formula of the clock and a seed.

| Prop | Meaning |
|---|---|
| `path` | Corner points; corners are rounded by `bend`. |
| `follow` | A part: the flow moves with it and hides with it. |
| `range`, `ramp`, `value` | Colour by `value(u)` (u from 0 to 1 along the route); default the position. |
| `radius`, `flat` | Size; `flat` squashes it up and down (a flat band in a wide, shallow channel). |
| `count`, `rate`, `speed`, `seed`, `kind` | Particles, metres per second, speed by position, randomness, `'both' \| 'ribbon' \| 'particles'`. |

## Ramps
One temperature ramp for heat and flow: deep blue, pale, amber, red (`thermal`, same as `coolant`). `ramp` takes a name (`thermal`, `coolant`, `viridis`, `diverging`) or your own list of colours cold to hot: hex or CSS variables, e.g. `['var(--heat-0)', 'var(--heat-3)', 'var(--heat-6)']`.

## Materials, light, blocks
`makeMaterial('metal' | 'brushed' | 'painted' | 'plastic' | 'rubber' | 'glass' | 'copper' | 'ceramic' | 'emissive', { color, roughness, cap })`; `cap` is the colour of a section through it (calm, not white). Light is made in code (no downloaded files); a soft contact shadow sits under the model.
Blocks (bevelled so edges catch light, closed so a section can be capped): `roundedBox, extrude, lathe, cylinder, tube, sleeve, bolt, boltCircle, boltRect, instances, merge`.

## Battery pack
`buildBatteryPack(params?)`, `batteryPackParts`, `packLayout(params)`, `coolantLanes(layout)`. All positions come from relations (a layer sits on the one below), unit-tested for touching and not intersecting. About 2300 cells, instanced. `params.pcm` adds a layer of phase change material to each module (see below), and `pcmParts` names it.

## Cells
`buildCell({ kind: 'cylindrical' | 'prismatic' | 'pouch', ...sizes })` and `cellParts(kind)`: one function, three shapes, neutral and without brands. Every shape has its case, the electrode layers in order (anode, separator, cathode, separator, with the copper and aluminium foils inside the electrodes), the tabs to the terminals, and (cylindrical and prismatic) the vent; the parts that are the same in every shape have the same rig names (`anode`, `separator`, `cathode`, `electrodes`, `positiveTerminal`, `negativeTerminal`). Layers are thicker than real ones so that a section shows them. Every part is a closed solid (tested), so a section is capped. A round cell is cut down its axis; a flat cell is cut across its layers, close up. The cut face of a section follows a heat field (`heat` with `cut`), so the heat along the radius shows where it is hottest: in the core. The reference slides are `020-cell`, `021-prismatic` and `022-pouch` (`decks/demo-3d`).

## Journey from the pack to one cell
`buildJourney()`, `journeyParts()`, `journeyCell()`: the battery pack with one cell of one module taken out of the module's instanced cells and replaced, in the same place and the same size and with the same sleeve, by a fully detailed cell (`buildCell`). The module really contains that cell (tested: position, size, and that exactly that one instance is switched off). One rig runs through pack, section, module and cell; the camera dives with `log` distance in equal ratios, so the flight is even over a change of scale of more than ten times; levels of detail are the ones the pack already has (far cells are cheap stand-ins, the one cell is always detailed, so nothing is swapped in front of the viewer). The move takes more time the further it dives (up to 4.4 s). Reference: `030-journey`.

## Phase change material
`buildBatteryPack({ pcm: {} })` adds a slab of wax with a hole for each cell (`Pcm_N`). Its look is one number, the liquid fraction `melt` (0 solid, 1 liquid), set per state with `params: { melt: 0.65 }`. The picture matches the number: `melt` 0.65 draws a top face on which 65 % of the visible wax area (holes left out) is liquid. The shader's own front radius is not that fraction (fronts a third of the way out have melted far less than a third of the area), so `pcmCurve` measures the share on a grid, with the same lattice maths as the shader, and the shader looks `melt` up in that table; a unit test checks 0, 0.1, 0.3, 0.5, 0.65, 0.9 and 1 within 3 points. The share is for the top face; the side wall shows the same front. The shader (`models/pcm.ts`, `meltHook`) works out the distance to the nearest cell from the cell lattice itself, so no geometry changes: wax next to a cell melts first and the front travels out to meet the next cell's front, the cells in the middle of a module start earlier, the liquid is amber and glossy, the solid is cream and matt, the front glows while it moves. Reference: `040-pcm` (a module with room between the cells so the wax is wide enough to see).

## Camera paths
`via` on a state (see the table): reference `050-moves` (orbit from below, lift over to a view from above, dive onto the section). `viaCamera` in `rig/tween.ts` adds the rise, the swing and the orbit to the plain blend; at progress 0 and 1 it adds nothing.

## Stage point to part
`SceneInfo.pick(x, y)` (browser side, on the description of a scene with a rig; stage pixels, 1920 wide) returns the friendly name of the part a person sees under that point, or null: hidden and see-through parts are not hit. For the comment tool.

## Without WebGL: still pictures
A weak laptop or a locked-down browser may not be able to draw the model (three needs WebGL 2). A slide then never fails for that: everything but the 3D area shows (title, text, legends), and in place of the model the **still picture of that slide and step**, if there is one. Without a picture the area is empty, quietly: no panel, no error text. Slide files need no change.

```
npx lab stills <deck> [--slides a,b] [--quality 82]     writes decks/<deck>/stills/<slide>.<step>.webp
```
- For every slide with a `Scene` and every step it takes the 3D canvas only (the same box as on the stage, transparent where there is no model, 1920 px wide, about 100 to 250 KB each) from the manual clock, so a step looks as it does in the PDF. The deck may be outside this folder. Run it again after the model or the steps change: it replaces the pictures of the slides it did and removes the ones whose step is gone. `--slides` only does those slides. It needs WebGL itself (`--gpu off` draws in software). Slides that read a `*.private.json` file get no pictures.
- The deck registry (`lab/vite-plugin.ts`) lists the pictures that exist, by file name; a page asks for one only when it needs it. A new picture is found by pages opened after it was written. `lab build`, `lab site`, `lab present` and `lab review` carry the pictures of the slides they carry; **never** those of a slide that reads a private file, in any build, and never a file that belongs to no slide.
- `Scene` shows the picture of the current step and changes it when the step changes (the old picture stays until the new one can be painted: no empty frame, and no fade on a timer). A step without a picture shows an empty area. Only the first `Scene` of a slide has pictures (the file name has no room for a second).
- **Part labels, dimensions and leader lines are not shown** with a picture: they are placed with the live camera, and the picture is only the canvas. Text that is outside the `Scene` (titles, `HeatLegend`) is unchanged. Titles do not wait for a camera that is not flying.
- When it happens: no WebGL 2 at all (decided once per page); three cannot make its renderer although there is WebGL (too many contexts, a blocked card); or the browser takes the graphics context away (`webglcontextlost`): the picture then covers the empty canvas and labels are hidden until the context comes back, when the model and labels return. `?webgl=off` pretends there is no WebGL, to see what a viewer sees.
- **Not in the lab's own clock.** `inspect`, `export`, `video` and `stills` (`?mode=still`) never use a picture: without WebGL they fail at once ("This slide has a 3D scene and this browser has no WebGL"). A PDF made from a picture of a picture would be wrong, silently.
- Other errors in a `Scene` (an unknown part, a broken model) are not WebGL errors and still show the slide's error panel.
- The shared WebGL of the effects (`src/effects/gl.ts`: shaders, particles, melt) already tolerated its absence: a surface without it draws nothing.

- A slide that plays a film over a scene (marks, a title that waits for the camera) can ask `webglAvailable()` when it mounts and go straight to its end, so that nothing moves over a picture that stands still. Live only: the lab's clock always has the real scene.

Tests: `tests/unit/stills.test.ts` (names, which view a scene gets, what a build may hold, the stand-in), `tests/three.e2e.ts` section 10 (a 3D slide with WebGL switched off, with and without a picture, the lab clock failing loudly, a lost context).

## Offline and speed
Draco and Meshopt decoders ship with the code.

## Performance (live use only)
Inspect, export and every manual-clock path (`?mode=still`) always draw at level `high` and never adapt, so pictures do not depend on the machine. Everything below is the live clock only; no timing ever enters a slide.

- **Draw only when something changed.** A resting model costs no GPU draw (and no id picture): a frame is drawn only while a move, a flow, orbit, hover, a resize or a late asset needs it. `?always=1` draws every frame, for comparing.
- **Levels** `high`, `medium`, `low`, `still` (`src/three/quality.ts`, the table `SETTINGS`): pixel ratio, shadow map size, how often the soft floor shadow is redrawn while parts move, simple standard materials, cheaper stand-in geometry for things that are few pixels wide (`userData.lod = { far, far2, size }`, used by the battery pack's cells, holders and strips), and whether label anchors come from the off-screen id picture. `still` draws one settled picture per step and cross-fades to the next instead of flying.
- **`auto`** (default): a first guess from the renderer name and the device (software renderer: `still` at once; phones: `low`; tablets and small integrated GPUs: `medium`; else `high`), then the median time between frames over 12 frames of a move; too slow steps down one level, never back up within the page. Two frames in a row over 250 ms, anywhere, go straight to `still`. Forced with `?quality=high|medium|low|still` in the address (kept while navigating). `?debug=3d` shows level, frame time, split (update, draw, labels, id), calls and triangles; `&gpu=1` waits for the card each frame so the split is the true cost; `window.__lab3d` has `stats` and `trace`.
- **Moves** take 2.2 to 3.2 s (`moveSeconds`), camera first, parts after it, heat, ghost and section in the last 40 percent, labels last; leaving labels go first and quickly. Live moves advance with a capped time step of 40 ms per frame, so a slow frame never jumps. Reduced motion (`src/core/motion.ts`, the `m` key or `?motion=reduced`) and level `still` do not fly: the old picture stays on top and fades away over the new state.
- **`still` draws in slices** (`src/three/progressive.ts`). One picture on a software renderer takes seconds and freezes the whole page with it (the browser's compositor shares the graphics process). So a step change answers at once with the text and a 300 ms fade of the old picture to dark; the canvas is hidden; the scene is posed once and drawn in slices of the draw list (opaque first, then transparent, each by `renderOrder`, so nothing changes in the result); a slice is sent only after the card reported the last one finished (`fenceSync`), and its size follows the measured time (aim 90 ms), so the browser gets turns in between; when the last slice is done the picture fades in over 450 ms. Measured on SwiftShader: text answers in 10 to 160 ms, no frame gap over 100 ms while drawing, whole picture 0.2 to 3.2 s (the heaviest, the close-up section). Flow does not animate in `still` (on or off). Titles and labels do not wait for a flight in `still` and reduced motion (`titleDelay()` for text outside the scene).
- **Touch.** One finger that starts ON the model turns it; one finger that starts anywhere else belongs to the deck, so a sideways swipe (48 px, clearly more sideways than up) steps the slide, the same as the arrow keys; two fingers are left to the browser (pinch zooms the page); a tap steps like a click. The mouse keeps drag-anywhere to turn the model and the wheel to zoom. Phones start at level `low`, tablets at `medium`; `?quality=medium` on a phone overrides.
- **Ready before the first picture and the first move** (`RigRuntime.warm`, `Rig.tsx`). When the model is built, each state is posed for an instant, the card is told to compile what that pose uses (`compileAsync`: the driver's own threads do the work, the page keeps running) and the scene goes straight back; the label-picture programs are included. The first picture waits for the current state's programs (the slide text and the keys work meanwhile, the model fades in when it is drawn). Then, while nothing moves, the label anchors and outlines of the other states are prepared one state at a time (`prefetch`), so the first move does not pay for the off-screen picture. `?nowarm=1` switches this off, for comparing.
- **Build the model once.** `<Rig object={() => ...}>` calls the function once per mount; an inline function used to rebuild the whole model on every step and cut the move short.

## Machines: nozzle and turbine
Both lie along x (inlet at 0), in metres, every part a closed solid; reference deck `decks/demo-machines`.

`buildNozzle(params?)`, `nozzleParts()`, `nozzleRig({ temperatures, range, frame })`, `nozzleStreamlines()`, `gasSliceTemperatures(gas)`: a converging-diverging nozzle (Wall, InletFlange, OutletFlange, Bolts, Taps, and the gas as slices `Gas_1` ... `Gas_64`, so that each slice can take its own temperature through `heat.parts`). The shape comes from `models/isentropic.ts` (pure, tested against table values for gamma 1.4: M = 2 gives A/A* = 1.6875, T/T0 = 0.5556, p/p0 = 0.1278): the area at every x is the A/A* of the Mach number the gas has there, so the curves on a slide (`nozzleStations`) and the picture cannot disagree. States: `whole`, `cut`, `flow` (give the `nozzleStreamlines()` to `FlowPath`, with `speed` from the stations), `field` (gas coloured by temperature; the wall is ghosted because a section cap does not follow per-part heat, so the gas is not cut).

`buildTurbine()`, `turbineParts()`, `turbineRig({ turns })`, `turbineStreamlines(gas)`, `stageTemperatures(gas)`, `turbineLayout()`: an axial turbine of three stages: Shaft, `Rotor_k` (Disc and instanced Blades), `Stator_k` (Diaphragm and instanced Vanes), CasingIn, `Casing_k` (each stage a little wider than the one before), CasingOut, Bearings, Base and an Arrow that shows the way it turns (only in `running`). Blade angles come from the velocity triangles (`models/blade.ts`: free-vortex twist, so the hub turns the gas more than the tip; every radius does the same work, tested); the direction of rotation is +phi (+y toward +z), stators push the gas toward it, rotors take the swirl out against it. States: `whole`, `apart` (casings lifted and spread, the inside spread along the shaft), `cut` (casing and stator rings halved; shaft, rotors and bearings stay whole), `running` (`turn` on the shaft and rotors by whole turns, so they come to rest where they started; streamlines coloured by temperature).

`buildCompressor()`, `compressorParts()`, `compressorRig({ turns })`, `compressorStreamlines(gas)`, `compressedState(gas)`: a centrifugal compressor along x (gas comes in at -x). Parts: Shaft, Impeller (Hub, Blades, Splitters, backswept, instanced), Shroud (the front casing with the inlet), BackPlate, DiffuserVanes (instanced), Volute (a slotted spiral section that grows round the axis, ending in a tangent pipe), Base, Arrow. States `whole`, `apart`, `cut`, `running` as for the turbine. `loftSolid(P, [nu, nv, nw])` makes a closed solid from a map of the unit cube (any thin curved plate).

`buildCar()`, `carParts()`, `carRig()`, `CAR_LAYOUT`, `COOLANT_PATH`: a generic electric car (front +x, ground y = 0, metres: 4.6 long, 2.9 wheelbase, 1.85 wide, 1.45 high, wheels 0.68). The painted body, the glass house and the dark skirts come from signed distance functions (`models/carbody.ts`: a rounded section swept along the length with the side profile and the width changing, wheel arches cut with a smooth subtraction) meshed by `surfaceNets` (`models/surfacenets.ts`, smooth normals from the gradient); the painted roof and the skirts are patches cut exactly along planes (`models/clip.ts`) and thickened into closed shells. Inside, as named parts: Pack (tray, lid, modules, instanced cells, cold plate), DriveUnit (motor, windings, gearbox, inverter, half shafts), FrontEnd (radiator, fan, shroud, heat pump), Cabin (seats, dashboard, steering), Chassis, Pipes (`Pipe_1` to `Pipe_7`, one per stage of the coolant loop), four wheels and a plinth. States: `whole`, `xray` (body, glass, lamps ghosted), `cooling` (everything coloured by temperature; give `COOLANT_PATH` to `FlowPath`), `pack` (the camera dives to the pack, the lid and the body go), `lift` (body, glass, roof, lamps and cabin rise 1.5 m, the skateboard stays). `buildCar({ body: false })` gives the skateboard alone.

`stagePoints(rig, root, state, points, { frame })` gives where model points land on the 1920 x 1080 stage with the rig's own camera maths: use it to line a chart up with a model (the nozzle slide does).

## Open work

Done in part 1: rig core, explode, cameras with `fit`/`box`/`frame`, show/hide/ghost/focus, section with caps, heat field, FlowPath, PartLabel with visible anchors, HeatLegend, ramps, battery pack at pack and module level, live orbit/hover/reset, demo deck of six steps.

Done in part 2 so far: cells (`buildCell`), the journey from pack to one cell, the phase change layer with its melt, camera paths (lift, dive, under), `pick(x, y)`, `Dimension`, live Shift+click focus and `[` `]` scrub.

Software rendering (SwiftShader, `?quality=still`), the part 2 slides, every step reached by the arrow key: the new text answers in 15 to 57 ms, the whole picture is shown after 0.4 to 8.5 s (the slow ones are the cut and heat steps, which draw the caps and the heat field), no page errors; the longest main-thread task seen was 318 ms (`moves`, dive step).

Known weak spots: a close-up move that starts or ends at a close-up (section to detail, module to cell) can pass over the text, because `keepClear` only works between states that both show the whole model; the cut face of a section through the wax is one colour (the melt is visible from above, not in the section); the flat cells' section needs a close-up camera to show the layers; the module state in the journey has no ghost of its neighbours (they are hidden, a ghost of the whole pack under the title failed the contrast check).

Next (part 2), in this order:
4. `lab/model.ts` (`lab model info | name | shot`) and its one registration in `lab/cli.ts`.
5. Inspect rules in `lab/rules.ts`: `part-off-screen`, `label-overlap`, `unknown-part`; probe field for the visible share of each part (`RigRuntime.visibleShare` exists).
6. `bladeRing`, `joint`, optional bloom and ambient occlusion.
7. Check a leftover case: leader lines of hidden labels once stayed on screen after a drag plus step change in live mode (not reproduced since the click after a drag is swallowed).
