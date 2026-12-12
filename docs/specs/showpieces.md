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
