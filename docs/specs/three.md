# Track C: 3D

Owns: `src/three/`, `lab/model.ts` (and its registration in `lab/cli.ts`), `decks/demo-3d/`, `docs/three.md`. May extend `SceneInfo` in `src/core/types.ts` and what the probe returns for scenes.

3D here **explains** things. A model is a set of named parts with named states, not an object that spins.

## Rig: named parts, named states
```tsx
const pack = defineRig({
  parts: { lid: 'Lid', modules: ['Module_*'] },        // friendly name -> node name(s), wildcards allowed
  cameras: { hero: { position, target, fov }, side: {...} },
  states: {
    assembled: { camera: 'hero' },
    exploded:  { explode: { axis: 'y', gap: 0.4 }, camera: 'side' },
    cutaway:   { cut: { normal: [0,0,1], at: 0, except: ['modules'] } },
    hot:       { heat: { field: ..., range: [20, 60], ramp: 'thermal' } },
  },
})
<Scene><Rig rig={pack} src={url} state={{ intro: 'assembled', parts: 'exploded', inside: ['cutaway', 'hot'] }} /></Scene>
```
A step maps to one state or a list that combines (later wins). Resolving states to per-part values is a pure, unit-tested function; moving between any two states
tweens those values, so any state can follow any other. `src` is a GLB (Draco and Meshopt decoders local) or `object` builds one in code.

What a state can set, per part or for all:
- **explode**: `axis` (parts ordered along it, spaced by their real size so they never overlap), `radial`, or explicit `offsets`. Nested groups explode at their own level.
  `order` + `stagger` makes parts leave in assembly order. Optional thin guide lines back to where each part came from.
- **cut**: section plane with **solid caps** (stencil), cap colour or hatching, sweeping smoothly; `except` keeps parts whole.
- **show / hide / ghost** (see-through with a clean edge line) and **focus** (one part stays, the rest ghost, camera frames it by itself).
- **heat**: a number per part, or a field along an axis or from points, drawn with a perceptual colour ramp. `HeatLegend` (DOM) shares the same scale.
- **turn, move, scale**; **spin**: steady rotation as ambient motion; **joint**: moving parts by one number (valve opening, piston stroke).
- **camera**: named shot or `fit: 'part'`, travels on an arc, never through the model.

## Around the rig
- `PartLabel part="lid"`: real DOM text with a leader line to the part, placed by itself so labels do not overlap each other or the model, hidden when the part is hidden. Text goes into the PDF as text.
- `Dimension`: measured line between two points or across a part.
- `FlowPath`: moving particles, dashes or ribbons along curves, coloured by a value along the way, speed as a function of position. Position is a formula of time and seed.
- `Instances`: thousands of molecules or cells from a formula; state-driven (solid, melting, liquid).
- Materials: `metal, brushed, painted, plastic, rubber, glass, copper, ceramic, emissive` by name. Lighting presets `studio, workshop, dark-rim, blueprint` made in code (no downloaded HDR). Soft contact shadow. Bloom and ambient occlusion where they help.
- Building blocks for models made in code: `lathe`, `bladeRing`, `tube`, `boltCircle`, `extrude`, `roundedBox`, bevelled by default so that edges catch light.

## Live use
While presenting: drag to orbit, hover shows a part's name, click focuses it, `[` and `]` scrub between the previous and current state by hand, `0` returns to the step's shot.
The next step always starts from wherever the presenter left it and ends exactly at the step's state. None of this exists in still mode.

## For agents
- `lab model info <file.glb>`: part tree, names, sizes, triangles, materials, unnamed parts. `lab model name <in> <out> <map.json>` names parts. `lab model shot <file.glb>` renders six sides with part names so an agent can see what is what.
- The probe lists for each part: state values, on-screen box, share of the part that is visible. New inspect rules: `part-off-screen`, `label-overlap`, `unknown-part`.

## Demo model
An electric car battery pack built in code from the building blocks, reusable by any deck (`src/three/models/battery-pack.ts`), at three nested levels:
1. **Pack**: lid, tray with side rails and cross members, modules, high-voltage busbars, control electronics, coolant plate with inlet and outlet, service plug, seals, bolts.
2. **Module**: cell rows, cell holders, side plates, busbar links, coolant channel between cells, and a swappable filler (air, cold plate, phase change material around the cells).
3. **Cell**: cylindrical, with can, cap, vent, gasket, wound layers visible in the cutaway, terminals.

Each level explodes on its own, and the camera can dive from pack to module to cell in consecutive steps.
Parts must touch where they touch in a real pack, nothing may intersect wrongly, and it must look good in a close-up. Dimensions are parameters with
realistic defaults (cylindrical cell 21 x 70 mm or 46 x 80 mm). Cells use instancing: a pack has thousands.
Demo states: exploded, section cut through a module, cell temperatures, coolant flow changing colour as it warms, filler melting.
