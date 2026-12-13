# SlideLab: start here (for AI agents)

SlideLab is a web slide framework. Agents write slides as code; people present, point and comment.
There is no editing UI for people, on purpose.

## The loop

1. Read your task, and `npx lab comments`: what people asked for on the slides, with file and line. Answer each with `npx lab comments done <id> "what you did"`, or `reply` to ask.
2. Edit **one slide file**: `decks/<deck>/slides/NNN-name.tsx`.
3. `npx lab inspect <slide>` : look at the PNG **and** read `issues` in the JSON. Do every step of the slide.
4. Fix, repeat until `issues` has no `error` and the picture is good.
5. `npx lab export <deck>` when the slide is done; the PDF is the thing that gets submitted.

Never say a slide is done without having opened its inspect PNG.

## Rules that are not negotiable

- **Time comes from the lab clock only.** No `Date.now()`, `performance.now()`, `Math.random()`, `setTimeout`,
  `requestAnimationFrame` or `useFrame` delta accumulation in slides, components or effects. Export, inspect and
  video all *seek* the clock; code with its own idea of time exports half-finished. See `docs/ARCHITECTURE.md`.
- **Every step must settle.** After its transitions end, a step is a still picture that makes sense on paper.
- **Shared things are components.** Used on two slides = move it to `decks/<deck>/components/` (deck-specific)
  or `src/components/` (any deck). Do not copy markup between slides.
- **Colours, sizes and fonts come from theme tokens**, not literals.
- **One agent per slide file.** Run `npx lab claim <slide>` first when others are working.

- **Keep SlideLab general.** It will be open source. No names, IDs, course details or project text in this repo; those go in
  the project's own deck folder (see "Decks outside this repo" in `docs/ARCHITECTURE.md`).

## Docs

| Need | Read |
|---|---|
| How it works, file layout, contracts | `docs/ARCHITECTURE.md` |
| See every piece once, by topic, before building a new one | open the deck `decks/tour` |
| Building blocks, with examples | `docs/components.md` |
| Themes, colours, masters | `docs/themes.md` |
| Transitions, morphs, text and shader effects | `docs/effects.md` |
| Comments on slides, for people and agents | `docs/commenting.md` |
| Letting somebody far away watch and comment | `docs/review.md` |
| Heat pumps, turbines, nozzles, steam, battery heat | `docs/cycles.md` |
| 3D models and camera states | `docs/three.md` |
| Presenting and recording | `docs/presenting.md` |
| Sliders that drive a model, thermal formulas | `docs/live.md` |
| Helper scripts (memory limits, contact sheets, website) | `docs/tools.md` |
| What is built, what is next | `docs/ROADMAP.md` |
