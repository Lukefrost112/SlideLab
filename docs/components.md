# Components

Everything is imported from `slidelab`. Every component reads the deck's theme (see `themes.md`), so none takes a font or a brand colour. Pictures below are what the slide looks like once it has settled; in the PDF each slide is its last step, so anything that appears by step is shown.

Steps: a prop called `at` names the step where the thing appears; `until` names the step where it goes again. A prop that takes a record keyed by step (`lines`, `focus`, `domain`, `data`) is read as "from this step on"; a step you leave out keeps the value of the one before. Unknown names throw an error that lists the right ones.

Sample data in the examples is invented.

## Layout

### Slide, Frame
`Frame` is the usual slide: a title and content under it. `Slide` is the same without a title, for full-bleed or custom layouts.

Not for: stacking many elements on one slide. One idea per slide.

```tsx
<Frame title="Heat shortens battery life" kicker="Ageing">
  <Text>Capacity falls faster above 40 degrees.</Text>
</Frame>
```

| Prop | Meaning |
|---|---|
| `Frame.title` | The slide's one sentence (required) |
| `Frame.kicker` | Short label above the title; leave out when it adds nothing |
| `Frame.tone` | `light`, `dark` or `accent`: re-maps every colour role and paints the background |
| `Slide.tone, bleed, align, gap` | As Frame; `bleed` removes margins; `align` is `start/center/end/between` |

PDF: text stays selectable; the master's header and footer sit in the margins.

### Panel, Stack, Columns, Grid, Spacer
`Stack` is a column, `Columns` a row of cells (`cols` as a number, `"2:1"` or any CSS grid template), `Grid` a grid, `Panel` a coloured field with a tone. `grow` makes it take the remaining height, which is what lets a chart or picture fill the space.

```tsx
<Columns cols="1:1.6" gap={5} grow align="stretch">
  <Stat value={80} unit="%" label="capacity left" />
  <Plot>...</Plot>
</Columns>
```

| Prop | Meaning |
|---|---|
| `gap` | Number = step on the spacing scale (1..6) or a CSS length |
| `grow` | Fill the height left in the parent |
| `align` | Cross-axis alignment |
| `Panel.tone, pad, radius` | Colour field; `radius` follows the theme |

## Text

### Title, Subtitle, Kicker, Text, List
`Title` sizes: `display` (title and section slides), `title`, `heading`. `List` is the only list: bullets, or numbers with `ordered`; each item can appear by step (`steps`, or `{ text, at, note }` per item).

Not for: paragraphs. If a sentence runs past two lines, it belongs in the speaker's mouth.

```tsx
<List items={[
  { text: 'Charge to eighty percent', at: 'one' },
  { text: 'Check the tyres', at: 'two', note: 'once a month' },
]} />
```

| Prop | Meaning |
|---|---|
| `List.items` | Text, or `{ text, at, note }` |
| `List.steps` | Shorthand: one step name per item |
| `List.size` | `small`, `body`, `large` |
| `Text.size, muted, max` | Size, quieter colour, line length |

### Callout, Quote, Compare
`Callout` kinds `note`, `good`, `warning`, `danger`; the label word carries the meaning, not only the colour. `Quote` takes `cite`. `Compare` puts a before and an after side by side.

```tsx
<Callout kind="warning" title="Careful">Do not charge below zero degrees.</Callout>
```

### Stat
One big number with a label. It counts up when `at` is reached (the PDF shows the final value). Use it instead of a chart when there is one number.

```tsx
<Stat value={3.6} decimals={1} unit="MJ" label="in one kilowatt-hour" at="count" size="hero" />
```

| Prop | Meaning |
|---|---|
| `value, from, decimals, prefix, unit` | The number; the unit sits below it |
| `label, note` | Say what it is; source or condition |
| `size` | `hero`, `large`, `medium` or a number of pixels |
| `tone` | `card` puts it on a surface |

### Icon, Timeline, Process, Agenda, SectionBreak, Closing
`Icon` takes a Lucide component (`icon={Flame}`). `Timeline` (items `{ label, title, text, at }`) is for time, `Process` (steps `{ title, text, icon, at }`) is for order without time. `Agenda` marks the current item. `SectionBreak` and `Closing` are full-colour slides with display type; give them `master: false` in the slide definition when the header would fight them.

```tsx
<Process steps={[{ title: 'Charge', icon: Zap }, { title: 'Store' }, { title: 'Use', at: 'use' }]} />
```

## Maths and code

### Tex
KaTeX. One formula (`tex`) or aligned lines that appear by step (`lines`). Mark a part with `\term{id}{...}` to colour it, label it in a legend and light it at chosen steps.

```tsx
<Tex size={150} tex={String.raw`\term{E}{E} = \term{P}{P}\,\term{t}{t}`}
  terms={{ E: { color: 'accent', label: 'energy' }, P: { color: 'accent-2', label: 'power' }, t: { color: 'positive', label: 'time' } }}
  focus={{ first: ['E', 'P', 't'], second: ['E'] }} />
```

| Prop | Meaning |
|---|---|
| `tex` or `lines` | One formula, or `[{ tex, at }]` aligned on `&` |
| `terms` | `{ id: { color, label } }` |
| `focus` | Per step, the terms that stay lit; the others dim |
| `size` | `huge`, `large`, `body` or pixels |

PDF: the maths is selectable text in KaTeX fonts (embedded as TrueType).

### Code
Highlighted code (sugar-high), one line per row, with `lines` lighting chosen lines per step.

Not for: more than about twelve lines; read it aloud or cut it.

```tsx
<Code lang="ts" title="convert.ts" code={`const joules = kwh * 3.6e6`} lines={{ a: [1] }} />
```

| Prop | Meaning |
|---|---|
| `code, lang, title` | Source, language, file name above |
| `lines` | `{ step: [lineNumbers] }`; other lines recede (muted, never transparent) |
| `numbers, size` | Line numbers; `body` or `small` |

## Tables, pictures, links, references

### Table, PeopleTable
Numbers align right with tabular figures; `highlight` lights rows, columns or cells from a step on. `PeopleTable` is for names and roles; use it for author or team slides, with names the deck owner supplies.

```tsx
<Table columns={[{ key: 'fuel', label: 'Fuel' }, { key: 'mj', label: 'MJ/kg', decimals: 1 }]}
  rows={[{ fuel: 'Petrol', mj: 46 }, { fuel: 'Cell', mj: 0.9 }]}
  highlight={[{ at: 'cell', rows: [1] }]} />
```

| Prop | Meaning |
|---|---|
| `columns` | `{ key, label, align, decimals, unit, format }` |
| `rows` | Objects keyed by column key |
| `highlight` | `{ at, until, rows, cols, cells }` |

### Figure, Video
`Figure` shows an image from the deck's `assets/` with caption and credit; `grow` makes it fill the height left. `alt` is required. Images are resolved with the deck's other assets, and a missing file shows up as an `asset-failed` error in `lab inspect`. `Video` takes `src`, `poster`, `loop`, `autoPlay`. Video is not demonstrated in the demo deck (no sample file) and has not been exercised in a browser.

```tsx
<Figure src="./assets/cell.svg" alt="A winding spiral" caption="Schematic" credit="Drawn for this demo" grow />
```

PDF: the image is in the picture layer; the caption is text.

### LinkCard
A real `<a>` plus a QR code (one vector path, generated locally) in a light box so it scans on any tone. Always shows the address as text.

```tsx
<LinkCard title="Project page" href="https://example.org/demo" description="Slides and data." />
```

### defineReferences, Cite, References
Call once in a file of the deck, export what it returns, use it on any slide.

```tsx
// references.ts
export const { Cite, References } = defineReferences([
  { id: 'a', authors: ['Example, A. B.'], year: 2021, title: 'Counting energy', venue: 'Journal of Samples' },
], { style: 'apa', slide: 'references' })
```
`<Cite id="a" />` writes `(Example, 2021)` (APA) or `[1]` (IEEE). `<References />` is the list (APA sorted by family name, IEEE in the order given). In the live view a citation clicks through to the list slide. Weak spot: in the PDF a citation is plain text, not an internal link.

## Charts

All charts are SVG, fill the space they are given (or take `width` and `height`), take their colours from the theme, and label lines directly instead of using a legend. Pass `title` as one sentence for screen readers.

PDF: chart text is drawn as vector text in the picture layer; it is not in the text layer (known issue, being fixed elsewhere).

### Plot and its children
`Plot` owns the axes; its children draw: `Line`, `Area`, `Bars`, `Points`, and the annotations `Rule`, `Band`, `Note`. Axis `scale` is `linear`, `log`, `time` (data as `Date`) or `band` (text categories, picked automatically for `Bars`). `domain` can be keyed by step and then moves smoothly (zoom).

Not for: two y-axes (use two charts), or pie charts.

```tsx
<Plot x={{ label: 'Cycles', domain: [0, 800] }} y={{ label: 'Capacity', unit: '%', domain: [0, 100] }} title="Capacity falls with cycles">
  <Line data={[[0, 100], [400, 90], [800, 80]]} label="Cool" />
  <Line data={[[0, 100], [400, 82], [800, 65]]} label="Warm" at="warm" />
  <Rule y={80} label="End of life" dashed at="eol" />
</Plot>
```

| Prop | Meaning |
|---|---|
| `x, y` | `{ domain, scale, label, unit, ticks, compact, format, grid }` |
| `Line.data` | `[x, y][]`, or a record keyed by step |
| `Line.label, dashed, color` | Direct label at the end, style, `series-N` or a theme role |
| `Bars.data, values, highlight` | Bars grow in; `values` writes the numbers; `highlight` names bars to keep lit |
| `Points.data, names` | `[x, y]` or `[x, y, size]` |
| `Rule.x/y, Rule.labelAt, Band.x/y, Note.x,y,dx,dy` | Reference line (its label at the `end`, or the `start`, of a horizontal one), shaded span, short text with a leader |
| any child: `at, until` | Appear and disappear by step (lines draw on) |

### Sankey
Flows between stages; ribbon thickness is the amount. Link `at` draws a ribbon at a step.

```tsx
<Sankey unit="MJ" nodes={[{ id: 'fuel', label: 'Fuel' }, { id: 'drive', label: 'Driving' }, { id: 'heat', label: 'Heat', color: 'muted' }]}
  links={[{ from: 'fuel', to: 'drive', value: 25 }, { from: 'fuel', to: 'heat', value: 75, at: 'loss' }]} />
```

### Diagram
Boxes on a grid joined by arrows that route around other boxes. Not for free-form drawings; the grid is the point.

```tsx
<Diagram nodes={[{ id: 'a', label: 'Cell', col: 0, row: 0 }, { id: 'b', label: 'Pack', col: 1, row: 0, tone: 'accent', at: 'b' }]}
  edges={[{ from: 'a', to: 'b', label: 'current' }]} />
```

| Prop | Meaning |
|---|---|
| `nodes` | `{ id, label, sub, col, row, colSpan, rowSpan, icon, tone, at }` |
| `edges` | `{ from, to, label, dashed, at }` |
| `gapX, gapY, cols, rows` | Spacing where arrows run; grid size |

## Master and themes
See `themes.md`. `ThemeScope` draws children in another theme and exists for specimen slides only.

## More components (track A2)

Same rules as above: `at` shows a part at a step, a step-keyed record is read as "from this step on", a wrong value throws an error that names the allowed ones, and the last step is what the PDF shows. Sample data in the demo deck `demo-components-2` is invented.

### LayerStack
A cross-section: layers top to bottom with name, thickness and a short note, and optionally a curve through them (temperature against depth, for example). It always says whether it is drawn to scale. Names stand beside the layers and are pushed apart so they never touch; thin layers get a leader line.

Not for: more than about eight layers, or layers that are not stacked (use `Diagram`).

```tsx
<LayerStack unit="mm" toScale
  layers={[{ name: 'Plaster', thickness: 15 }, { name: 'Brick', thickness: 215, color: 'series-4' }, { name: 'Wool', thickness: 100, color: 'accent', at: 'wool' }]}
  curve={{ label: 'Temperature', unit: '°C', values: [20, 19.8, 17.3, -4.8], at: 'curve' }}
  focus={{ start: [0, 1, 2], wool: 2 }} />
```

| Prop | Meaning |
|---|---|
| `layers` | `{ name, thickness, color, note, at }`; thickness above 0, colour is a theme role, `series-N` or CSS (default: quiet greys) |
| `unit` | Written after each thickness |
| `toScale` | `true`: heights in the ratio of the thicknesses, with a scale bar. `false` (default): thin layers are drawn thicker, "Not to scale" is written under the stack |
| `curve` | `{ label, unit, values, at, decimals }`; `values` has one entry per boundary: layers + 1 (top, between each pair, bottom). Straight between boundaries |
| `labels` | `left` or `right`: the side of the names. Default `left` with a curve, `right` without |
| `curveWidth` | Width of the curve panel as a share of the box, 0.2 to 0.7. Default: what is left after the names and the stack |
| `focus` | Per step, the layer index (or list) that stays lit; the others recede |

Errors: a layer thickness that is 0, negative or not a number, no layers, or a curve with the wrong number of values.
PDF: names, thicknesses and the curve values are text; layers and curve are in the picture.

### Annotate
Callouts on any picture or child. Place them as fractions of the picture (x from the left, y from the top). Labels stand in columns beside the picture, never touch each other, and the leader lines are straightened out so none cross. `numbers` puts numbered markers on the picture and a key at the side instead, for long labels.

Not for: more than about seven callouts, or text that needs a sentence (say it aloud).

```tsx
<Annotate ratio={0.8} solo callouts={[
  { x: 0.5, y: 0.06, title: 'Cap', text: 'Where current leaves', side: 'right', at: 'cap' },
  { x: 0.4, y: 0.55, title: 'Roll', text: 'Two wound sheets', side: 'left', at: 'roll' },
]}><MyPicture /></Annotate>
```

| Prop | Meaning |
|---|---|
| `callouts` | `{ x, y, text, title, at, side }`; `x` and `y` between 0 and 1; `side` `left` or `right` (default: the nearer side) |
| `style` | `words` (default) or `numbers` |
| `ratio` | Width divided by height of the picture. Give it for an image or drawing with a fixed shape, so the fractions land on the picture; left out, the picture fills the space between the labels |
| `solo` | Only the newest callout is full strength; earlier ones go grey (they stay, so the PDF shows all) |

The child must fill its box (an `img` with `object-fit`, or an `svg` with a `viewBox` of the same ratio). Numbered markers closer than their own size are pushed apart.
Errors: a position outside 0 to 1, a `side` or `style` that is not one of the allowed words, no callouts.
PDF: labels are text; the leaders and markers are in the picture.

### Cycle
Stages in a loop, clockwise from the top, joined by arcs that stop at the boxes. A marker travels along the arcs from step to step and fills the stage it is on. An arc can carry a value: energy in (`+`, accent colour) or out (`−`, second colour); the sign is written, so colour is never the only signal.

Not for: a process that does not return to its start (use `Process`), or more than 8 stages.

```tsx
<Cycle
  stages={[{ label: 'Cold vapour', sub: 'low pressure' }, { label: 'Hot vapour' }, { label: 'Warm liquid' }, { label: 'Cold mix' }]}
  flows={[{ label: 'Compressor', value: 60, unit: 'kJ', kind: 'in', at: 'compress' }, { label: 'Condenser', value: 260, unit: 'kJ', kind: 'out', at: 'condense' }, null, { label: 'Evaporator', value: 200, unit: 'kJ', kind: 'in', at: 'evaporate' }]}
  marker={{ start: 0, compress: 1, condense: 2, evaporate: 0 }}
  center={<Stat value={3.3} decimals={1} label="heat moved per unit of work" at="evaporate" />} />
```

| Prop | Meaning |
|---|---|
| `stages` | `{ label, sub, at }`, 2 to 8 |
| `flows` | One entry per arc (arc i runs from stage i to stage i + 1; the last closes the loop), `null` for a plain arc: `{ label, value, unit, kind: 'in' or 'out', at }` |
| `marker` | `{ step: stageNumber }`. It only ever moves forward round the loop (3 to 0 goes on round, not back) and rides the visible arc, so it can be seen the whole way; at rest it waits where the arc leaves the filled stage. Steps you leave out keep the last stage; the marker is not drawn before the first |
| `center` | Anything, drawn inside the loop |
| `nodeWidth` | Width of a stage box, default 340 |

Errors: a flows list of the wrong length, a stage number outside the loop, an unknown step, `kind` not `in` or `out`, too many stages for the space (the message says how to fix it).
Still: the marker's last position; arcs and values of all reached steps. PDF: labels and values are text, loop and marker are in the picture.

### BeforeAfter
Two children under one divider, with a labelled corner on each side. The steps decide where the divider is, and so what the still and the PDF show. While presenting, the divider can also be dragged (mouse or touch, from the handle or the strip around the line) or moved with the keyboard; that is live only, it never steps the deck, and the next step puts the divider where it says.

Not for: more than two things (use `Filmstrip`), or things that are not the same size and place (the cut line means "the same picture, changed").

```tsx
<BeforeAfter labels={['Air only', 'With cold plate']} split={{ start: 0.5, left: 0.92 }}
  before={<PackTemperatures cooled={false} />} after={<PackTemperatures cooled />} />
```

| Prop | Meaning |
|---|---|
| `before`, `after` | Anything. Each fills the whole box and is cut, not squeezed, so the two line up |
| `labels` | Corner words, default Before / After; one fades out when the divider comes near it |
| `captions` | `[left, right]`: anything, drawn above the picture so the divider never cuts through it (the pictures are cut). Each fades out when the divider comes near; put numbers and sentences here, not inside `before` / `after` |
| `split` | 0 to 1, the share that shows `before`; a number, or per step. Default 0.5 |

Dragging and keys: press on the handle or the strip around the line and drag. A click elsewhere still steps the deck. Tab puts the focus on the handle (a slider): the arrows move it by 5, Page Up and Page Down by 20, Home and End to the ends. While the handle has focus the arrows belong to it; Escape (or a drag, or Tab) hands them back to the deck. Works under the scaled stage because it uses the pointer's share of the box, not pixels.
Errors: a position outside 0 to 1, naming the step.
PDF: the divider is at the position of the last step; captions and corner words that are in view are text. Touch: a drag that starts on the divider does not swipe the deck.

### Scatter
Dots on two axes with the same axes, colours and direct labels as `Plot`. Each group is named above itself (no legend), colours follow the theme's fixed order, and an optional dashed least-squares line goes through a group. A third number per point makes the dot's area follow it.

Not for: more than four groups (the error says so: fold the small ones into "Other" or draw one chart per group), or a trend on a log axis (refused). There is no second y axis, on purpose: two measures of different size belong in two charts, because a shared plot invites reading a crossing that means nothing.

```tsx
<Scatter x={{ label: 'Cost', unit: '$ per kWh' }} y={{ label: 'Energy', unit: 'Wh per kg' }}
  series={[{ label: 'Family A', data: [[70, 130], [78, 147], [86, 142]], trend: true }, { label: 'Family B', data: [[140, 220], [147, 211]], at: 'b' }]} />
```

| Prop | Meaning |
|---|---|
| `series` | `{ label, data: [x, y] or [x, y, size], color, trend, at, names }`, 1 to 4 |
| `x`, `y` | As `Plot`: `{ domain, scale, label, unit, ticks, compact, format }` |
| `size` | Dot radius in pixels, default 13 |

Errors: no groups or more than four, a group with no points, a value that is not a finite number, more names than points, a trend with fewer than 2 points or all the same x.
PDF: chart text is in the picture, as for `Plot`.

### Heatmap
A grid of rows and columns coloured by value, with the number in every cell that is big enough, a legend strip, and a ring for cells you want looked at. Sequential (one hue, low to high) by default, or diverging (two hues round a middle value, which gets the middle colour). The ink on each cell is chosen from the colours the theme really gives, so every number reads, in all three themes and all three tones.

Not for: more than about 10 rows or 12 columns at 1920 wide (the error says what does not fit), or values that need exact comparison (use `Table`).

```tsx
<Heatmap rows={['10 °C', '25 °C']} cols={['100', '200', '300']} values={[[5.5, 7.8, 9.5], [4.0, 5.7, null]]}
  unit="% capacity lost" colTitle="Charge cycles" rowAt={['cool', 'warm']} highlight={{ warm: [[1, 1]] }} />
```

| Prop | Meaning |
|---|---|
| `rows`, `cols`, `values` | `values[row][col]`; `null` is "no data" (dashed cell, listed in the legend) |
| `scale` | `sequential` (default) or `diverging` |
| `domain`, `mid` | Range the colours cover (default: the data's); a diverging scale is made symmetric about `mid` (default 0) |
| `unit`, `decimals` | Written after the legend; decimals default to 0 for whole numbers, else 1 |
| `numbers` | Force numbers in cells on or off; default: on when cells are at least 96 x 50 |
| `rowTitle`, `colTitle` | Small headings |
| `rowAt` | Step at which each row appears |
| `highlight` | `{ step: [[row, col], ...] }`; the ring stays until a step says otherwise (`[]` clears it) |

Errors: wrong number of values per row, every value null, a value that is not finite, a domain that is not low to high, a column name wider than a cell, too many rows for the height.
PDF: names, numbers and legend are text in the picture layer, as for `Plot`.

### StackedBars
Columns made of parts that add up to a whole: where the energy goes, what a cost is made of. Parts stack from the bottom up, each grows in at its own step, names stand at the end of the last column (no legend box), and a number sits inside every part tall and wide enough to hold it, with ink chosen by the fill so it reads in all themes. Two pixels of surface between parts. With `percent` every column is scaled to 100 and shows shares.

Not for: values that go below zero (use `Plot` with `Bars`), more than 6 parts (fold the small ones into "Other"), or a second axis: there is none, on purpose; two measures with different units are two charts.

```tsx
<StackedBars categories={['0.5 C', '1 C', '2 C']} y={{ label: 'Heat made', unit: 'Wh' }}
  series={[{ label: 'Cells', values: [2, 3, 6], at: 'cells' }, { label: 'Wiring', values: [1, 2, 4], at: 'wiring' }]} />
```

| Prop | Meaning |
|---|---|
| `categories`, `series` | `series[i].values[c]`; `label`, `color` (role, `series-N` or CSS; default next series colour), `at` (step it grows in) |
| `percent` | Every column to 100; part labels show the share |
| `y` | `{ label, unit, compact, ticks, decimals }` |
| `numbers`, `totals` | Values inside parts, totals above columns (not in percent mode); both default on |

Errors: a negative or non-finite value (names the part and column), a series of the wrong length, a column that sums to 0 in percent mode, more than 6 parts.
PDF: all text is in the picture layer, as for `Plot`.

### Network
Elements in series and in parallel, drawn as a circuit (box for a resistance, a source, a ground at each end) and **solved from the same tree**: the totals, the equivalent of a group, and the flow and difference at every element are computed, never typed. Works for electrical circuits (Ω, A, V) and for heat paths (K/W, W, K). The tree is unit-tested against hand calculations (series add; parallel add as 1/R; 2 + (3 || 6) = 4; Kirchhoff sums at every node).

Not for: networks that are not series/parallel (a bridge, a mesh): they cannot be written as this tree, and are refused rather than drawn wrong.

```tsx
<Network unit="K/W" drive={{ through: 18, throughUnit: 'W', acrossUnit: 'K' }} totalAt="total" solveAt="flows"
  network={{ series: [
    { name: 'Cell', value: 0.5, at: 'inside' },
    { name: 'Two ways out', equiv: 'equiv', parallel: [
      { name: 'Air gap', value: 6, at: 'ways' },
      { series: [{ name: 'Pad', value: 1, at: 'ways' }, { name: 'Cold plate', value: 2, at: 'ways' }] },
    ] },
  ] }} />
```

| Prop | Meaning |
|---|---|
| `network` | An element `{ name, value, at }`, or `{ series: [...] }` / `{ parallel: [...] }` of 2 or more, nested as deep as you like. A group may have `name` and `equiv: step` (draws a dashed box with its equivalent value) |
| `unit` | Unit of the values: `Ω`, `K/W` |
| `drive` | Exactly one of `through` (a flow: A, W) or `across` (a difference: V, K), with `throughUnit` / `acrossUnit`; draws the source at the left |
| `solveAt` | Step at which "flow · difference" appears under every element (needs `drive`) |
| `totalAt`, `totalLabel` | Step at which the total of the whole network is written below it |
| `staircase` | `{ at, base, unit }` (needs `drive`): under the network, the profile of the temperature (or voltage) along the main line, one ramp per member, in proportion: each ramp is the solved difference across that member and they add up to the whole. `base` is the level at the far end (the coolant, 25), `unit` is written on the two end levels (`°C`). Ramps grow left to right during the step |

Errors (each says where in the tree): a value of 0 (a wire; it would short a parallel group), negative or non-finite, a group with fewer than 2 members, a group that is both series and parallel, a drive with both or neither of `through` / `across`, too many elements for the width (each needs 150 px) or the height.
PDF: all text is in the picture layer.

### PhasePlot
A path through a plane of two quantities, with named states, and the area under each process shaded by step. With volume across and pressure up it is a gas cycle: the area under a process is its work, and the area a closed loop encloses is the net work. Every process is **checked and computed exactly**, not just drawn: the end states must really be joinable by that kind of process, and the areas come from the closed formulas (unit-tested against hand calculations, and against numerical integration of the drawn curve).

Not for: log or time axes (the area under a curve only means something on linear axes; refused), or a path that is not a chain of processes.

```tsx
<PhasePlot states={{ A: [1, 300], B: [3, 300], C: [6, 150] }}
  processes={[{ from: 'A', to: 'B', kind: 'isobaric', at: 'ab', shade: 'ab' }, { from: 'B', to: 'C', kind: 'isothermal', at: 'bc', shade: 'bc' }]}
  x={{ label: 'Volume', unit: 'L' }} y={{ label: 'Pressure', unit: 'kPa' }} area={{ name: 'Work', unit: 'J' }} />
```

| Prop | Meaning |
|---|---|
| `states` | `{ name: [x, y] }` |
| `processes` | In path order; each starts where the one before ended. `kind`: `line`, `isobaric` (y fixed), `isochoric` (x fixed), `isothermal` (x * y fixed), `adiabatic` (x^gamma * y fixed, `gamma` per process or on the plot, default 1.4). `at` draws it, `shade` shades the area under it and writes its value, `label` replaces the word on the curve (`''` for none) |
| `area` | `{ name, unit, factor }`: what the area means; value = area x factor (kPa x L = J, so factor 1) |
| `net` | Step at which the loop's enclosed area is shaded with the net value (the pieces under the curves step aside). The path must close |
| `x`, `y` | Axes as in `Plot` (linear only) |

Errors (they name the states and the numbers): an unknown state, processes out of order, an isobaric process whose pressures differ, an isochoric one whose volumes differ, an isothermal one whose x * y differ by more than 0.5 %, an adiabatic one without gamma above 1 or whose end states do not satisfy y * x^gamma, a power-law process at 0 or below, a process that goes nowhere, `net` on an open path.
PDF: curves, areas and words are in the picture layer.

### Zones
One axis cut into named ranges (too cold / ideal / too hot / dangerous), with a marker that travels by step. Each range has a name in the bar, a note, and a picture slot above it (any element: an `svg`, an image, a `Reveal`). The range the marker is in lifts and goes bold. The marker moves with an ease and no overshoot.

Not for: ranges that overlap or leave gaps (refused: every value must belong to one range), or more than 6 ranges.

```tsx
<Zones unit="°C" marker={{ rest: 25, warm: 48 }} zones={[
  { from: -10, to: 15, label: 'Too cold', note: 'Slow', picture: <ColdCell /> },
  { from: 15, to: 35, label: 'Ideal' },
  { from: 35, to: 60, label: 'Too hot' },
]} />
```

| Prop | Meaning |
|---|---|
| `zones` | 2 to 6 of `{ from, to, label, note?, picture?, color? }`, low to high, each starting where the one before ended. Colours default to the theme's diverging scale, cool to warm |
| `unit` | Written after every number |
| `marker` | `{ step: value }`; stays at the last value between steps; hidden before the first step that names it |
| `even` | Equal width for every range (the marker moves inside its own range), for a thin range that must stay readable |

Errors: a gap or an overlap between ranges (names both), a range that does not go up, fewer than 2 or more than 6 ranges, a marker value outside all ranges.
PDF: all text is in the picture layer; the marker is drawn at the last step's value.

### Stages
A timeline where the position along the line is a value (a temperature, a time): stages with their start values, an event picture and a note under each, and a curve above that grows by step. For things that escalate: each stage is darker than the last (the theme's sequential ramp), and the curve is drawn only up to the value the step has reached.

Not for: stages that are not ordered by one value (use `Cycle` or a list), more than 7 stages.

```tsx
<Stages unit="°C" end={220} stages={[{ from: 60, label: 'Film breaks', note: 'Protective layer lets go', picture: <A />, at: 'onset' }, { from: 100, label: 'Venting', at: 'venting' }]}
  curve={{ points: [[60, 0.2], [100, 1.1], [220, 128]], label: 'Heat released', unit: 'kW', reveal: { onset: 100, venting: 220 } }} />
```

| Prop | Meaning |
|---|---|
| `stages` | 2 to 7 of `{ from, label, note?, picture?, at?, color? }`; a stage lasts until the next one starts |
| `end` | Where the last stage ends |
| `unit` | Written after the axis numbers |
| `curve` | `{ points: [x, y][], label, unit?, reveal: { step: x } }`: drawn up to `x` of the latest step that names one (the end is interpolated on its segment), with a dot, its value and a dotted line down to the bar |
| `axisNote` | A line under the axis numbers for what the reader must know about them (`Temperatures are invented for this example`); it takes 38 px of the height |
| `even` | Equal width for every stage |

Errors: stages not going up, `end` not above the last start, a curve with fewer than 2 points, x not going up or outside the axis, a `reveal` outside the axis, a curve that would be shorter than 150 px (make the picture taller or drop the notes).
PDF: all text is in the picture layer.

### Balance
Two curves against one axis (heat made against heat taken away, supply against demand). The crossings are **found exactly** (where the two straight pieces meet, not read off a picture), marked with a ring and their value, and the stretches between crossings are shaded in the colour of the curve that is on top, with a word in each stretch that is deep and wide enough. Built on `Plot`: same axes, colours and direct labels at the line ends.

Not for: more than two curves (use `Plot`), curves that do not share an x range (refused).

```tsx
<Balance x={{ label: 'Temperature', unit: '°C' }} y={{ label: 'Heat', unit: 'kW' }}
  a={{ label: 'Made', points: made, color: 'accent', at: 'made' }} b={{ label: 'Taken away', points: taken, color: 'accent-2', at: 'taken' }}
  shade="shade" winLabels={['Heat builds up', 'Cooling wins']} mark="mark" />
```

| Prop | Meaning |
|---|---|
| `a`, `b` | `{ label, points: [x, y][], color?, at? }`; straight between points; the two may have different points |
| `shade` | Step at which the stretches between crossings are shaded |
| `winLabels` | `[where a is on top, where b is on top]` |
| `mark`, `crossLabel` | Step at which crossings are marked; `crossLabel({ x, y })` returns the text (default: x with the axis unit) |
| `x`, `y` | Axes as in `Plot` |

Also exported: `crossings(a, b)` and `regions(a, b)` (the stretches with who is on top and the exact area between), for numbers on the slide that must agree with the picture (see the demo: the "safe point" figure is the first crossing).
Errors: a curve with fewer than 2 points, a non-finite value, x not going up, no shared x range.
PDF: all text is in the picture layer.

### Matrix
Options against criteria, with words in the cells, and the winner of each row standing out (filled with the accent colour, bold). Who wins is decided by a `score` you give, not by the words: the highest score, or the lowest when `better: 'lower'` (cost, weight). Ties are won by every tied option. A last row can count the rows each option wins and mark the option with the most.

Not for: numbers to compare exactly (use `Table`), more than 5 options or 8 criteria (refused).

```tsx
<Matrix options={['Air', 'Cold plate']} tallyAt="tally" criteria={[
  { label: 'Heat removed', values: [{ text: '2 kW', score: 2 }, { text: '6 kW', score: 6 }], at: 'heat' },
  { label: 'Cost', better: 'lower', values: [{ text: 'Low', score: 1 }, { text: 'Medium', score: 2 }], at: 'cost' },
]} />
```

| Prop | Meaning |
|---|---|
| `options` | 2 to 5 column names |
| `criteria` | 1 to 8 rows: `{ label, values: [{ text, score }], better?, at?, winAt? }`; `at` shows the row, `winAt` (default `at`) makes its winner stand out later |
| `tallyAt`, `tallyLabel` | Step at which the "Wins" row appears (count per option, the best filled) |

Errors: a row with the wrong number of values (names the row), a score that is not finite (names the option), `better` other than `higher` / `lower`, text wider than a column, rows that would be under 60 px tall.
PDF: all text is in the picture layer.

### Hierarchy
One thing made of many of the one before: cells in a module, modules in a pack. Everything is drawn as nested boxes (the smallest thing is a tall cell), and the view zooms out by step: the box of the level in focus fills the frame, the rest outside it fades. The header names the level and gives the counts, which are **multiplied from your counts**, never typed: 24 cells in a module, 12 modules in a pack, 288 cells in all.

Not for: more than 640 of the smallest thing in the whole (refused), things that are not made of whole numbers of the level below.

```tsx
<Hierarchy levels={[{ name: 'Cell' }, { name: 'Module', count: 24 }, { name: 'Pack', count: 12 }]}
  focus={{ cell: 'Cell', module: 'Module', pack: 'Pack' }} />
```

| Prop | Meaning |
|---|---|
| `levels` | 2 to 5, smallest first: `{ name, plural?, count? }`; `count` is how many of the level below make one of this level (not given for the first) |
| `focus` | `{ step: level name }`; the view zooms there with an ease and stays until a step says otherwise |

Errors: a first level with a count, a count below 2 or not a whole number, repeated names, more than 5 levels or too many of the smallest thing, a focus naming a level that does not exist.
PDF: the boxes and the header are in the picture layer; the view is the one of the last step.

### WorkedExample
A formula whose symbols get their numbers one after the other, then the result with its unit. Built on `Tex`: each quantity is a coloured term, labelled under the formula; until its step it shows as its symbol, from its step on as its number with its unit. The result is **computed from the values** by a function you pass, never typed, so the slide cannot disagree with its own numbers (unit-tested: 0.045 kg x 900 J/(kg K) x 30 K = 1215 J).

Not for: derivations with several lines of algebra (use `Tex` with `lines`).

```tsx
<WorkedExample size="huge" formula={String.raw`Q &= {{m}} \cdot {{c}} \cdot {{dT}}`}
  quantities={{
    m: { symbol: 'm', value: 0.045, unit: String.raw`\text{kg}`, at: 'mass', label: 'mass of the cell' },
    c: { symbol: 'c', value: 900, unit: String.raw`\text{J/(kg·K)}`, at: 'heat' },
    dT: { symbol: String.raw`\Delta T`, value: 30, unit: String.raw`\text{K}`, at: 'rise' },
  }}
  result={{ compute: (v) => v.m! * v.c! * v.dT!, unit: String.raw`\text{J}`, at: 'result', label: 'heat taken up' }} />
```

| Prop | Meaning |
|---|---|
| `formula` | One aligned line (`Q &= ...`) with `{{id}}` where each quantity goes |
| `quantities` | `{ id: { symbol, value, unit?, at, label?, color? } }`; symbol and unit are TeX; colours default to the series colours |
| `result` | `{ compute(values), unit?, at, label? }`: written on a second line (`&= 1215 J`) at its step |
| `size` | As `Tex` (`huge`, `large`, `body` or a number) |

Numbers are written to 3 significant digits, and as `a x 10^b` when very large or small.
Errors: a `{{id}}` with no quantity (lists the quantities), a quantity that is not in the formula, a value that is not finite, a result that is not finite (a division by zero).
PDF: as `Tex`.

### KeyIdea
One sentence at the biggest size that fits, with the words that matter set apart (accent colour and an underline that draws in). For the one thing the audience must leave with.

Not for: more than 190 characters (refused; split it), a sentence with no key phrase (use `Title`).

```tsx
<KeyIdea text="A pack stays safe only if heat is *carried away* faster than it is *made*." keyAt="key" />
```

| Prop | Meaning |
|---|---|
| `text` | The sentence; key phrases go between stars |
| `keyAt` | Step at which the key phrases are set apart; before it the sentence is plain. Default: from the start |
| `align` | `left` (default) or `center` |

Size comes from the length of the sentence and the room it is given (176 px down to 76 px); the picture is checked by `lab inspect` like any text.
Errors: an odd number of stars, an empty key phrase, no key phrase, more than 190 characters, a box too small for the sentence.
PDF: text in the picture layer.

### Question
A question alone at full size; then it moves up and the options appear; then the right one fills and the others go quiet, with a line of explanation. For a pause in a talk where the room is asked to think first.

Not for: free-text questions (use `KeyIdea` or `Title`), more than 5 options (refused).

```tsx
<Question question="Which part of the heat path costs the most degrees?"
  options={['The jelly roll', 'The can', 'The thermal pad', 'The cold plate']} answer={2}
  optionsAt="options" answerAt="answer" explain="The pad: 15 K of the 40 K." />
```

| Prop | Meaning |
|---|---|
| `question` | The question; its size is chosen to fill the slide while it stands alone |
| `options` | 2 to 5 answers, lettered A to E; two columns from 4 options on |
| `answer` | Index of the right option |
| `optionsAt`, `answerAt` | Steps at which the options appear and the answer is shown |
| `explain` | Text under the options, shown with the answer |

Errors: fewer than 2 or more than 5 options, an answer index outside the options, an empty question, a question too long for the slide.
PDF: the last step (answer shown).

### Gauge
A dial that sweeps 240 degrees, with coloured bands along its rim, a dashed target line, and a needle that swings to a new value at each step. The big number counts with the needle and settles on the exact value; under it stand the name of the band the needle is in and the target. The swing eases out (`power2.out`) and never overshoots.

Not for: a value that goes off the dial (refused: a needle must not point past the end), more than 6 bands, a history over time (use `Plot`).

```tsx
<Gauge unit="°C" target={25} targetLabel="aim"
  bands={[{ from: 0, to: 15, label: 'Cold' }, { from: 15, to: 35, label: 'Ideal', color: 'series-3' },
          { from: 35, to: 60, label: 'Hot' }, { from: 60, to: 80, label: 'Dangerous' }]}
  value={{ idle: 24, drive: 31, fast: 46, fault: 71 }} />
```

| Prop | Meaning |
|---|---|
| `value` | `{ step: number }`; the needle rests at the low end until the first step named, and stays between steps that do not name it |
| `bands` | 1 to 6 touching ranges `{ from, to, label, color? }`; they set the range of the dial. Default colours run cool to warm along the theme's diverging colours (never the neutral middle). The band the needle is in stays strong, the others fade |
| `min`, `max` | The range when there are no bands |
| `target`, `targetLabel` | A dashed line across the rim, named under the number |
| `unit`, `decimals` | Written after the number; digits after the point (default 0) |

Errors: no values, a value or target off the dial, a range that does not go up, bands with a gap or an overlap, a band name too long for the room its band has.
PDF: the needle of the last step.

### Scale
Things of very different size on one line, with the scale named at the top of the picture (`Logarithmic scale: each mark is 10 times the one before`, or `Linear scale: even steps from zero`), so the line cannot be misread. Values are written with SI prefixes (5 µm, 70 mm, 2.2 m). Names go in lanes above and below the line, placed so that no two overlap and no leader line crosses another name. An optional `ratio` picks out the stretch between two things and writes how many times bigger one is.

Not for: values that depend on each other over time (use `Plot`), more than 12 things.

```tsx
<Scale unit="m" ratio={{ from: 'Particle', to: 'Pack', at: 'ratio' }}
  things={[{ name: 'Particle', value: 5e-6, at: 'inside' }, { name: 'Cell height', value: 0.07, at: 'cell' },
           { name: 'Pack', value: 2.2, at: 'pack' }]} />
```

| Prop | Meaning |
|---|---|
| `things` | 2 to 12 `{ name, value, at? }`; values in the base unit (metres, not millimetres); the newest one is drawn in the accent colour |
| `mode` | `log` (default) or `linear` |
| `unit`, `prefix` | Base unit; SI prefixes on by default, off for `K`, `°C` |
| `ratio` | `{ from, to, at? }`: the stretch between them in the accent colour and `to ÷ from = N×` (3 significant digits) |

Errors: a value of zero or below on a log scale, a negative value on a linear one, repeated names, a span of more than 14 powers of ten, a ratio naming something that is not there, too many things crowded in one place for 4 lanes, a picture under about 400 px tall.
PDF: the line as drawn at the last step.

### Units
A quantity as countable things: 36 of 100 squares, 24 of 96 battery cells. The things fill one after another in reading order, the number beside them counts up with them, and a fractional count fills one thing part-way (36.5 fills the 37th half). The grid shape is chosen to make the things as large as the room allows, and a grid with no empty place is preferred (100 makes 10 by 10).

Not for: quantities that are not counts or shares (use `Gauge` or `Plot`), more than 400 things.

```tsx
<Units total={96} shape="cell" things="cells" filled={{ start: 0, warm: 7, hot: 24, fixed: 3 }} />
```

| Prop | Meaning |
|---|---|
| `total` | Number of things drawn, a whole number 1 to 400 |
| `filled` | `{ step: count }`; the count may go down as well as up |
| `shape` | `square` (default), `dot` or `cell` (a battery cell, upright) |
| `things` | The plural name, written under the number |
| `percent` | Also write the percent (default true) |

Errors: a total that is not a whole number from 1 to 400, a count outside 0 to total, no count.
PDF: the grid of the last step.

### Zoom
A picture with a frame on it and an enlarged inset of what is inside the frame, joined by two dashed lines. The frame travels from place to place by step (and changes size, so the magnification changes); the inset shows the same picture, so nothing in it is a copy that can drift. The magnification is written on the inset (`x6.1`) and is computed from the sizes on the slide.

Not for: a picture that is already large and simple (just show it), moving the whole picture (that is a camera, see the 3D scenes).

```tsx
<Zoom pictureSize={{ width: 1600, height: 1000 }}
  frame={{ pack: { x: 0.15, y: 0.03, w: 0.7 }, group: { x: 0.34, y: 0.3, w: 0.36 }, sensor: { x: 0.44, y: 0.5, w: 0.12 } }}>
  <PackDetail />
</Zoom>
```

| Prop | Meaning |
|---|---|
| `children` | The picture, laid out at `pictureSize` and shown scaled; it is rendered twice (picture and inset), so keep it pure |
| `pictureSize` | Natural size in pixels; its shape sets the shape of the picture on the slide |
| `frame` | `{ step: { x, y, w } }` in fractions of the picture (left, top, width); the height follows from the inset's shape (6:5) so a frame is never distorted. Before the first step named, only the picture shows |
| `showMagnification` | Write the magnification (default true) |

Text in the picture is checked at its size in the main view; the inset is a deliberate window, so it opts out of the `off-stage` and `text-clipped` rules (`lab inspect` lists the opt-out as info).
Errors: a frame reaching outside the picture (says how far it may go), a width of 0 or above 1, a picture size of 0.
PDF: picture, frame and inset of the last step.

### Growing, text size and the dark check (polish round)
- `Network` and `Scale` use the height they are given: they are laid out at a smaller size and shown enlarged (up to 1.5 times) so that text grows with the drawing; at the real size they still refuse when the picture does not fit. The helper is `Grow` in `src/components/extra/Grow.tsx` (`pickGrow` is unit-tested).
- Everything the audience must read in these components is at least 28 px on the 1920 stage (`--text-small` and up); chart ticks, values and axis titles of `Plot` and the charts built on it are 30 px. `node tests/components2-text.e2e.ts` runs `lab inspect --all-steps` on every demo slide and fails for any text under 26 px.
- The same slides are inspected on dark: deck `demo-components-2-dark` re-exports every slide of `demo-components-2` with the `instrument` theme (`npx lab inspect demo-components-2-dark/<slide> --all-steps`); the text test covers both decks.
- `Stat`: the unit stands beside the number on its baseline and wraps below only when the row does not fit.
