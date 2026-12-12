# Track A2: more components

Owns: new files in `src/components/`, `decks/demo-components-2/`, its part of `docs/components.md`. Existing components change only to fix a defect.

Same contract as track A (`components.md`): few props in plain words, good defaults, works in all three themes, every part can appear by step (`at`), a settled
still, real text in the PDF, errors that name the allowed values. Build what explains something. No decoration-only widgets, no card grids with an icon on top.

## Show how something is built
- `LayerStack`: cross-section of layers (name, thickness, colour, note), to scale or not (it says which), with an optional curve through the layers (for example temperature against depth).
- `Annotate`: numbered or worded callouts with lines on any picture or child, placed in fractions of the picture; never overlapping; one at a time or all.
- `Zoom`: a picture or child with a lens or inset that enlarges one area, the frame travels from place to place by step.
- `Tree`: parts of a whole, or decisions, laid out automatically.

## Show how something works
- `Cycle`: stages in a loop with a marker that travels along it; arcs can carry values (energy in, energy out).
- `Network`: nodes and elements in series and parallel (resistance symbols, sources, grounds) with computed totals; fits heat paths and simple circuits.
- `PhasePlot`: a path through a plane of two quantities with named states, areas under a process shaded by step. Built on `Plot`.
- `Gauge`: one value on an arc or a bar with zones and a target; a needle that settles, no overshoot.

## Show how much
- `Scatter`, `Heatmap`, `StackedBars` with the same axes, colours and direct labels as `Plot`; `Plot` gets an optional second y axis only if it stays readable, otherwise refuse and say why in the doc.
- `Units`: a quantity as countable things (36 of 100 squares, 5 of 8 batteries), filling by step.
- `Scale`: things of very different size on one line, linear or logarithmic, marked as such.

## Compare and decide
- `BeforeAfter`: two children under one draggable divider; steps place it, dragging is live only.
- `Matrix`: options against criteria with words or marks, the winner of each row stands out; `Quadrant`: items on two axes.

## Guide the audience
- `Question`: a question that stays alone for a moment, options, then the answer by step. `KeyIdea`: one sentence at full size with the words that matter set apart.
- `Filmstrip`: pictures in a row, one large, moving on by step. `Screen`: a screenshot or video in a plain laptop or phone frame.
- `Progress`: where we are in the talk, as a thin chapter line that a master can use.

Order: LayerStack, Annotate, Cycle, BeforeAfter, Scatter, Heatmap, StackedBars, Network, Gauge, Question, KeyIdea, then the rest. Six excellent ones beat twenty ordinary ones: stop adding when quality drops.
