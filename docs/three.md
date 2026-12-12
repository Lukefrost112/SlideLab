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

In live use: drag turns the model, the wheel moves in and out, hover shows the part's name, `0` returns to the step's shot. None of it exists in still mode or the PDF.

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
| `show` / `hide` / `ghost` / `focus` | Part names. `focus` keeps those parts (and their members) and ghosts the rest. |
| `heat` | `{ field, range, ramp }`: a number per part, or an axis gradient plus gaussian spots, as colour on the surface. |
| `turn`, `move`, `scale`, `spin` | Per part. |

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

## HeatLegend
A colour bar with numbers (DOM text). `range`, `ramp`, `unit`, `label`, `ticks`, `height`, `at`, `until`. Give it the same `range` and `ramp` as the state's `heat`. Two legends in one place: put each in a div in one grid cell, a hidden one still takes room.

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
`buildBatteryPack(params?)`, `batteryPackParts`, `packLayout(params)`, `coolantLanes(layout)`. All positions come from relations (a layer sits on the one below), unit-tested for touching and not intersecting. About 2300 cells, instanced.

## Offline and speed
Draco and Meshopt decoders ship with the code.

## Performance (live use only)
Inspect, export and every manual-clock path (`?mode=still`) always draw at level `high` and never adapt, so pictures do not depend on the machine. Everything below is the live clock only; no timing ever enters a slide.

- **Draw only when something changed.** A resting model costs no GPU draw (and no id picture): a frame is drawn only while a move, a flow, orbit, hover, a resize or a late asset needs it. `?always=1` draws every frame, for comparing.
- **Levels** `high`, `medium`, `low`, `still` (`src/three/quality.ts`, the table `SETTINGS`): pixel ratio, shadow map size, how often the soft floor shadow is redrawn while parts move, simple standard materials, cheaper stand-in geometry for things that are few pixels wide (`userData.lod = { far, far2, size }`, used by the battery pack's cells, holders and strips), and whether label anchors come from the off-screen id picture. `still` draws one settled picture per step and cross-fades to the next instead of flying.
- **`auto`** (default): a first guess from the renderer name and the device (software renderer: `low`, phones and small integrated GPUs: `medium`, else `high`), then the median time between frames over 12 frames of a move; too slow steps down one level, never back up within the page. Forced with `?quality=high|medium|low|still` in the address (kept while navigating). `?debug=3d` shows level, frame time, split (update, draw, labels, id), calls and triangles; `&gpu=1` waits for the card each frame so the split is the true cost; `window.__lab3d` has `stats` and `trace`.
- **Moves** take 2.2 to 3.2 s (`moveSeconds`), camera first, parts after it, heat, ghost and section in the last 40 percent, labels last; leaving labels go first and quickly. Live moves advance with a capped time step of 40 ms per frame, so a slow frame never jumps. Reduced motion (`src/core/motion.ts`, the `m` key or `?motion=reduced`) and level `still` do not fly: the old picture stays on top and fades away over the new state.
- **Build the model once.** `<Rig object={() => ...}>` calls the function once per mount; an inline function used to rebuild the whole model on every step and cut the move short.

## Open work

Done in part 1: rig core, explode, cameras with `fit`/`box`/`frame`, show/hide/ghost/focus, section with caps, heat field, FlowPath, PartLabel with visible anchors, HeatLegend, ramps, battery pack at pack and module level, live orbit/hover/reset, demo deck of six steps.

Next (part 2), in this order:
1. Cell level and the dive (pack to module to cell in consecutive steps), phase-change filler (air, cold plate, PCM) and its melting state.
2. `Dimension`.
3. Live: click focuses a part, `[` and `]` scrub between the previous and the current state.
4. `lab/model.ts` (`lab model info | name | shot`) and its one registration in `lab/cli.ts`.
5. Inspect rules in `lab/rules.ts`: `part-off-screen`, `label-overlap`, `unknown-part`; probe field for the visible share of each part (`RigRuntime.visibleShare` exists).
6. `bladeRing`, `joint`, optional bloom and ambient occlusion.
7. Check a leftover case: leader lines of hidden labels once stayed on screen after a drag plus step change in live mode (not reproduced since the click after a drag is swallowed).
