# Live models

A slide can hold a small model: inputs a presenter drags, and everything that follows from them by calculation. "What if the current doubles?" is answered on the slide with the real equation. Import everything from `slidelab`.

**What the picture is.** A step sets the inputs. Stills, `lab inspect` and the PDF show the step's values, whatever anybody dragged before. Dragging exists only while presenting (live clock) and lasts until the next step, which moves the inputs back to its own values, also when that step has the same values as the one before. Under a manual clock a drag does nothing.

Sample numbers in a deck are labelled as sample data on the slide.

## defineModel
What the numbers are, and the one place the physics sits. Checked when the file loads, at the defaults, the middle and every corner of the input ranges.

Not for: state that is not calculated from the inputs, or anything that depends on time of day or randomness.

```tsx
const pack = defineModel({
  inputs: { current: { label: 'Charging current', unit: 'A', min: 0, max: 250, step: 5, value: 100 } },
  outputs: ({ current }) => ({ heat: thermal.jouleHeat(current, 0.008) }),   // pure
  units: { heat: 'W' },
})
```

| Prop | Meaning |
|---|---|
| `inputs` | `{ name: { label, unit?, min, max, step, value } }`; values snap to `min + k step` |
| `outputs(inputs)` | Pure. Returns numbers, `null` ("does not happen": the limit is never reached) or curves `[x, y][]`. Not finite, or a name that changes between calls, throws an error naming the output and the inputs |
| `units` | Units of the scalar outputs, shown by `Readout` |
| `name` | For `onModelChange` and error messages. Default `model-1`, `model-2`... |

Use SI inside, convert for display (`Readout scale`). Curves for `Plot` are returned in display units (minutes), thinned with `thermal.thin(points, 180)`.

## Model, useModel, Live
`<Model of={pack} steps={{ slow: { current: 100 }, fast: { current: 200 } }}>` holds the inputs. A step that does not name an input keeps what the step before said (the model's own `value` before the first). `duration` (s, default 0.6) is how long a step change takes. Unknown step or input names and values outside the range throw errors that list the right names.

`useModel(pack)` gives `{ inputs, outputs }`, typed from the model, to any component inside; it re-renders when any input moves. `<Live of={pack}>{({ inputs, outputs }) => ...}</Live>` is the same as a render function. Inside a 3D `Scene` (React context does not cross the canvas) `useModel` finds the model of that name that is on show.

```tsx
function Curve() {
  const { outputs } = useModel(pack)
  return <Plot x={{ domain: [0, 60] }} y={{ domain: [20, 100] }}><Line data={outputs.curve} /></Plot>
}
<Model of={pack} steps={{ slow: { current: 100 }, fast: { current: 200 } }}><Slider input="current" /><Curve /></Model>
```

Give `Plot` fixed `domain`s: an automatic axis follows the data and then moves with its own 0.9 s ease while somebody drags.

## Slider
A handle for one input. Large handle (never under 44 screen pixels, also when the stage is scaled down to a phone), value and unit always on show, ticks, optional marks with words, a dashed ring where the step's own value is while the handle is elsewhere.

Keyboard and mouse: dragging or clicking never steps the deck. The mouse leaves no focus behind, so the next arrow key still steps. `Tab` focuses the handle; then the arrow keys, `PageUp`/`PageDown` (ten steps), `Home` and `End` belong to the slider and not to the deck; `Escape` lets go and returns them. Other keys (`Space`, `Enter`) still step the deck. Double click takes the handle back to the step's value. Touch works (`touch-action: none`).

```tsx
<Slider input="current" marks={[{ value: 30, label: 'home charger' }]} danger={[150, 250]} />
```

| Prop | Meaning |
|---|---|
| `input` | Name of the input |
| `of` | The model, when more than one `<Model>` is around. Default: the innermost |
| `label, unit` | Default: the input's |
| `marks` | `[{ value, label }]`: words at values |
| `ticks` | About how many numbered ticks, `false` for none (default 6) |
| `ghost` | Ring at the step's value (default true) |
| `danger` | `[from, to]`: the track turns red there and the fill turns red once the handle is inside |

PDF: the handle at the step's value, no ring.

## Readout
One big number that follows the model. The box is as wide as the widest value the output can take, so nothing around it moves. Rounded to 3 significant figures, never dropping integer digits (1234 stays 1234), tabular figures.

```tsx
<Readout output="heat" size="hero" label="Heat in the module" vs="double" />
```

| Prop | Meaning |
|---|---|
| `output` | Name of a scalar output |
| `label, unit` | `unit` defaults to the model's `units` |
| `scale` | Multiply before showing: seconds into minutes is `1 / 60` |
| `size` | `hero`, `large` (default), `medium` |
| `sig, decimals` | Significant figures (default 3), or a fixed number of decimals |
| `vs` | `true`: times the step's own value (appears once somebody drags). A step id: `vs="base"` gives "x4.0 vs base" |
| `none` | Text for `null` (default a dash) |
| `alert` | `(shown) => boolean`: the number turns red while true (a crossed limit) |

## HeatCells
A row of cells coloured by temperature with the theme's sequential ramp (`--seq-1..7`). The colour only ever means temperature, on a fixed scale (`domain`, default 20 to 60 degC), so a colour is the same temperature all through the talk. Numbers sit under the cells, not on them. Cells at or over `limit` get a red frame and red number.

```tsx
<HeatCells values={outputs.cells.map(([, T]) => T)} domain={[25, 65]} limit={45} />
```

`rampColor(f)` gives the colour for a fraction 0 to 1 if you draw your own.

## solve
`solve(f, { y0, t, dt })`: fixed-step RK4 for things that develop in time. `f(t, y)` gives the derivative of a number, or of a list of numbers. Returns `{ t: number[], y }`. Results are remembered per function (24 each, oldest out), so define `f` once; a new closure per call is not remembered (the model's outputs are, per input value). Error falls as `dt^4`. Heat that jumps in time is only first-order accurate across the jump.

## thermal (`thermal.*`)
SI units: W, J, degC, s, kg, J/K for heat capacity, W/K for conductance. Each says in its comment what it leaves out.

| Function | What |
|---|---|
| `jouleHeat(I, R)` | Q = I^2 R. Leaves out: resistance changing with temperature |
| `lumpedTemperature(body, Q, t)`, `lumpedTimeToReach`, `steadyTemperature`, `timeConstant` | m c dT/dt = Q - G (T - ambient), closed form for constant Q. `null` when the limit is never reached. Leaves out: temperature differences inside the body (Biot below 0.1) |
| `lumpedCurve(body, Q or Q(t), {t, dt})` | The same, by RK4 (heat may change in time) |
| `coolantRise(Q, mdot, c)` | dT = Q / (mdot c) |
| `coolingConductance(UA, mdot, c)` | G = mdot c (1 - e^-NTU): grows with flow and saturates at UA. Leaves out: UA rising with flow |
| `coolantRow({ cells, ... })` | Steady temperature of cells along one channel: the coolant warms evenly. Leaves out: conduction between cells |
| `simulateMelting(body, Q, {t, dt})` | Enthalpy method: a plateau at the melting point comes out by itself. Returns temperature, liquid fraction and where the heat went: `energy: { in, sensible, latent, lost }`, which add up. Leaves out: temperature differences inside, melting range, supercooling, convection in the melt |
| `crossingTime(t, y, limit)` | First time a curve rises through a limit, by interpolation (never snapped to the grid); `null` if never |
| `thin(points, n)` | At most about n points, ends kept. For drawing |

Melting only completes when Q is above G (T_melt - T_ambient); below that the plateau never ends within any time.

## onModelChange, driveModel
`onModelChange(({ model, inputs, source }) => ...)` is called on every change of every model on show (`source`: `drag`, `step`, `external`). `driveModel(name, { current: 150 })` sets inputs from outside, as if dragged. A presenter window can mirror and drive the audience window with these.

## Checks
`node tests/live.e2e.ts` (events, scaled stage, phone, stills equal after drags), `node tests/live.perf.ts` (response time), unit tests in `tests/unit/live-*.test.ts`. `demo-live` is the sample deck.
