# 3D (track C)

Draft. The full reference (one entry per feature) is written when part 1 is done. Spec: `docs/specs/three.md`.

## Where things are

- `src/three/rig/` pure state resolution (`resolve.ts`), tweening (`tween.ts`), live runtime (`runtime.ts`). Unit tests: `tests/unit/rig.test.ts`.
- `src/three/look/` materials, lighting (code-made environment), studio (key light, contact shadow), section caps (stencil), ramps, rig shader patch.
- `src/three/blocks.ts` building blocks (closed, bevelled solids); `tests/unit/blocks.test.ts` checks they are watertight.
- `src/three/models/battery-pack.ts` the demo model. `decks/demo-3d/` the demo deck.
- `Rig`, `PartLabel`, `FlowPath`, `HeatLegend`, `Overlay` (labels), `describe.ts` (probe), `Scene.tsx` (runtime, stencil, overlay).

## Open work (update this list at every commit)

Done: rig core, explode (layers, follow), cameras (fit), show/hide/ghost/focus, cut with caps, heat field, FlowPath, labels, legend, battery pack at pack and module level.
In progress (part 1): see the list below.

1. Ramp: one temperature ramp (deep blue, pale, amber, red) for heat and flow; ramps accept hex or CSS variables. (code in, check legend/flow use it)
2. Labels must anchor on a visible point of their own part (ID-buffer pass at state change).
3. Scene `frame={{ left }}` option: keep the model inside the free part of the stage; `labelsFrom` keeps labels clear of the title.
4. Pack: cell = can shell + winding with centre hole; cold plate with real channels; `coolantLanes` helper shared by plate and FlowPath.
5. Cutaway: calm cap colours, close camera. Exploded: more spacing, lower camera. Temperatures: check cells are coloured.
6. Live: orbit, hover (not written yet).
7. Unit test for the pack: parts present, contacts touch, nothing intersects.
8. Part 2: cell level + dive, phase-change filler, Dimension, click focus and `[` `]` scrub, `lab model info|name|shot`, inspect rules (`part-off-screen`, `label-overlap`, `unknown-part`), docs.
