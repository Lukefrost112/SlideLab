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
