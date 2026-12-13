# Track F: showpieces

The moments people remember: the level of award-winning websites, in slides. Owns `src/effects/show/`, `decks/demo-showpieces/`, its own file `docs/showpieces.md`, and improvements to `Particles`.

Each one must **mean something** on a slide (a word becomes the thing it names, a solid melts, air flows round a body) and obey the house rules:
a picture is a function of step and time (seeded, seekable, no simulation that depends on earlier frames), settled stills make sense on paper, the words exist as real text
for the PDF and for screen readers, reduced motion gets a fade, weak machines get fewer dots or a still.
**The pointer may play** (push dots, bend light) but only live, only as an addition that returns to rest by itself and is absent in inspect, export and video. Playing never steps the deck; a plain click still does. It works by touch.

## In this order
1. **`Particles`, second version.** Up to 100 000 dots on the GPU with depth, size and light. New shapes: a picture (dots take its colours), a 3D model (`{ points }`, with a helper that samples any
   three.js object evenly and with a seed), several lines of text, a chart (bars, line). Word to model to word. The pointer pushes dots aside, they come back. Crisp: a word made of dots is readable from the back row; the final shape can resolve into the real sharp text or the real model.
2. **`Melt`**: text or a shape goes from solid to liquid and back, with a front that moves by step value. Surface tension look (metaballs), drops, a level that settles. Good for anything about phase change.
3. **`Dissolve`**: text or a picture turns to dust along a front (noise edge, glow on the edge, dust carried by a wind direction) and back again.
4. **`FlowField`**: thousands of streaks following a flow: built-in flows (past a cylinder, through a channel, jet, rising warm air, vortex pair) computed from closed formulas, or your own function. Coloured by speed or temperature; obstacles drawn. It explains, so the formula is named in the doc.
5. **`TypeWindow`**: giant letters as a window on a picture, video, surface or 3D scene; by step the camera goes **through a letter** into what is behind it. Also as a slide transition `through`.
6. **`Retro` filters** over any picture or surface: halftone, ASCII, dither, with the cell size as a step value, so a picture can come into focus out of its own dots.
7. **`Lens`**: glass that refracts and enlarges what is under it, travels by step, follows the pointer live.
8. **Kinetic type**: `WaveType` (weight and width run through the letters), `RollNumber` (digits roll like a counter), `StackType` (a line repeated and shifted, for one-word slides).
9. **Slide transitions**: `pixels`, `liquid`, `ink`, `fold`, as new names next to the existing ones.
10. **`Board`**: several slides' worth of content on one huge surface; each step flies to a place on it, with an overview at the end.

Reference ideas, not code: the Awwwards collection "Filters and effects", and Codrops articles on GPGPU particles, "Gommage" text dissolve (MSDF text to dust), interactive text destruction, 3D typing effects. Look at how they time and light things. Do not copy code, shaders, pictures or fonts; write our own. 

Quality bar: each piece gets one demo slide that could open a talk. Four stunning ones beat ten gimmicks. Measure on the GPU (60 fps) and without one (must stay usable).

## Amendment (owner's clarification)

Not only dots: any impressive animation. The owners do not know what things are called, so they choose by looking.

**A. New order.** Particles v2, Melt, then the gallery (B) with whatever exists, then alternate between the list above and the list below, so the set is varied early (never four dot or shader effects in a row):

- `Stack3D`: pictures or cards in a deep 3D stack or ring; a step brings one to the front, the rest fall back in depth.
- `Parallax`: a picture cut into depth layers that drift apart as the camera moves; also a diagram whose layers lift off the slide.
- `Spotlight`: the slide goes dark except for a soft light that travels to what matters; follows the pointer live.
- `Beam`: light pulses that run along the lines of a diagram, showing where energy or data goes; speed and amount as step values. Should also work on the existing Diagram and Sankey if possible without changing them.
- `ShapeShift`: one solid shape that becomes the next (car to battery to drop to number), smooth outlines, no dots.
- `Assemble`: a layout whose pieces fly in from depth and lock together into the finished slide, and break apart when leaving.
- `Ticker`: large moving bands of words or pictures that a step brings to rest on one of them.
- `Curtain`: the slide itself is cut into strips or tiles that turn over to show the next picture.

**B. Gallery.** The first slides of `decks/demo-showpieces` are a numbered menu: a grid of large live tiles (6 per slide), each showing its effect playing in a loop from the lab clock, with its number and a plain-words caption of what one sees ("Word melts", "Fly through a letter"), not the technical name. Clicking a tile opens that effect's own slide. It must be light enough for a weak laptop (only the hovered or current tile plays at full rate if needed; the still shows every tile at its most telling moment) and work by touch on a phone. The owner will say "I like 3 and 8".

Each effect still has to explain or present something; the quality bar is unchanged. First report after Particles v2, Melt and the gallery.

## Amendment 2 (new order, deadline 04:00 local time for the showcase)

1. Melt.
2. Vertical and depth motion ("all slides move sideways"): slide transitions `rise` (next slide comes up from below while the old one sinks back in depth), `drop`, `lift` (the old slide is lifted off like a sheet), `dive` (the camera goes into the slide), `tower` (slides stacked in one vertical shaft, the camera travels down); a `direction` option where it makes sense on existing ones; vertical variants for Stagger and SplitText if missing. One demo slide pair per transition.
3. `Parallax` with real depth: layers at different distances, camera drift by step, pointer and phone touch add a little live.
4. Effects tied to a 3D model (an Object3D or points; `src/three` is not edited): a title whose dots become the model, light or pulses running along the model's parts, text that passes behind and in front of the model.
5. The numbered gallery; then the rest of the list.

Commit after every piece. After 04:00 only fixes.
