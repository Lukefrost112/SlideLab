# Track B: effects and transitions

Owns: `src/effects/`, `src/shell/SlideSwitcher.tsx` (new), `decks/demo-effects/`, `docs/effects.md`.

Aim: the craft of award-winning sites, in a form an agent can use in one line. Fewer, excellent effects beat many ordinary ones.
Motion explains something: what came from where, what changed, what matters.

## Text
`SplitText` (chars, words, lines; masked rise, blur-in, scramble, weight change through static font steps), `CountUp`, `Highlight` (marker drawn behind words by step),
`TextPath`, `FitText` (headline sized to its box). Real text in the DOM, so it is selectable and reads in order.

## Layout motion
- `Morph id="x"`: an element with the same id on the next step **or the next slide** moves, scales and recolours from one place to the other (FLIP on the lab clock). The most valuable effect here.
- `Stagger`, `Path` (move along an SVG path), `Draw` (strokes draw on), `Mask` (wipe, circle, polygon, text-shaped), `Parallax` (layers at depth, driven by step).

## Surfaces (WebGL, one shared helper)
`ShaderFill` (own fragment shader; gets time, resolution, step-driven uniforms, theme colours) plus ready ones: `MeshGradient`, `Grain`, `Contours`
(topographic lines), `Flow field`, `Heat haze`, `Halftone`, `Dither`, `Caustics`, `Particles` (analytic position from seed and time; can form text or an SVG shape and
move between shapes by step). `ImageFx`: displacement, duotone, reveal, ripple between two images. Free GL contexts on unmount; at most 8 alive per page.

## Slide transitions
`transition` on a slide or as a deck default: `none, fade, push, cover, wipe, iris, zoom-through, dissolve, shader:<name>`, and `morph` (default when both slides share Morph ids).
Runs on the lab clock for 400 to 900 ms, is interrupted cleanly when the presenter presses next again, and reverses when going back.
`SlideSwitcher` holds the old and new slide during the change. In still mode it shows only the target slide. `[data-lab-slide]` is always the target.

## Budget
60 fps at 1920x1080 on a mid-range laptop GPU for any one effect. Measure in the demo deck and write the number in the docs.
